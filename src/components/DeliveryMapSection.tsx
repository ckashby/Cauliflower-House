/// <reference types="google.maps" />
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { LocateFixed, MapPin, Navigation, Store, Truck } from 'lucide-react';
import { STORE_LOCATION, haversineMiles } from '../data/menu';
import type { FulfillmentType, SavedLocation } from '../types';

interface SuggestionItem {
  id: string;
  label: string;
  placePrediction: google.maps.places.PlacePrediction;
}

interface DeliveryMapSectionProps {
  location: SavedLocation | null;
  onLocationChange: (loc: SavedLocation) => void;
  onFulfillmentModeChange: (mode: FulfillmentType) => void;
  registerVoiceAddressResolver: (
    resolver: (queryText: string) => Promise<SavedLocation | null>
  ) => void;
}

function DeliveryZoneOverlay({
  customerLocation,
}: {
  customerLocation: SavedLocation | null;
}) {
  const map = useMap();
  const circleRef = useRef<google.maps.Circle | null>(null);

  useEffect(() => {
    if (!map) return;

    if (!circleRef.current) {
      circleRef.current = new google.maps.Circle({
        map,
        center: { lat: STORE_LOCATION.lat, lng: STORE_LOCATION.lng },
        radius: STORE_LOCATION.deliveryRadiusMiles * 1609.34,
        strokeColor: '#245C3B',
        strokeOpacity: 0.55,
        strokeWeight: 1.5,
        fillColor: '#245C3B',
        fillOpacity: 0.08,
        clickable: false,
      });
    }

    return () => {
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
    };
  }, [map]);

  useEffect(() => {
    if (!map || !customerLocation) return;
    const bounds = new google.maps.LatLngBounds();
    bounds.extend({ lat: STORE_LOCATION.lat, lng: STORE_LOCATION.lng });
    bounds.extend({ lat: customerLocation.lat, lng: customerLocation.lng });
    map.fitBounds(bounds, 64);
  }, [map, customerLocation?.lat, customerLocation?.lng]);

  return null;
}

function checkQuotaError(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('429')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return true;
  }
  return false;
}

export function DeliveryMapSection({
  location,
  onLocationChange,
  onFulfillmentModeChange,
  registerVoiceAddressResolver,
}: DeliveryMapSectionProps) {
  const placesLibrary = useMapsLibrary('places');
  const [queryText, setQueryText] = useState(location?.formattedAddress ?? '');
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [showStoreInfo, setShowStoreInfo] = useState(false);
  const [storeMarkerRef, storeMarker] = useAdvancedMarkerRef();
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedQueryRef = useRef<string>('');
  const onLocationChangeRef = useRef(onLocationChange);
  onLocationChangeRef.current = onLocationChange;

  useEffect(() => {
    if (location?.formattedAddress) {
      setQueryText(location.formattedAddress);
    }
  }, [location?.formattedAddress]);

  const buildSavedLocation = useCallback(
    (formattedAddress: string, lat: number, lng: number): SavedLocation => {
      const distanceMiles = haversineMiles(STORE_LOCATION.lat, STORE_LOCATION.lng, lat, lng);
      const deliveryEligible = distanceMiles <= STORE_LOCATION.deliveryRadiusMiles;
      const estimatedMinutes = deliveryEligible
        ? Math.max(20, Math.round(18 + distanceMiles * 2.5))
        : STORE_LOCATION.pickupPrepMinutes;
      return {
        formattedAddress,
        lat,
        lng,
        distanceMiles,
        deliveryEligible,
        estimatedMinutes,
        fulfillmentType: deliveryEligible ? 'delivery' : 'pickup',
      };
    },
    []
  );

  // Register voice-triggered Place.searchByText address resolver
  useEffect(() => {
    const resolver = async (spokenAddress: string): Promise<SavedLocation | null> => {
      if (!placesLibrary || !spokenAddress.trim()) return null;
      try {
        const { places } = await placesLibrary.Place.searchByText({
          textQuery: spokenAddress.trim(),
          fields: ['displayName', 'formattedAddress', 'location'],
          locationBias: {
            center: { lat: STORE_LOCATION.lat, lng: STORE_LOCATION.lng },
            radius: 30000,
          },
          maxResultCount: 1,
        });
        const first = places?.[0];
        if (!first?.location) return null;
        const resolved = buildSavedLocation(
          first.formattedAddress || first.displayName || spokenAddress,
          first.location.lat(),
          first.location.lng()
        );
        onLocationChangeRef.current(resolved);
        return resolved;
      } catch (err) {
        checkQuotaError(err);
        return null;
      }
    };
    registerVoiceAddressResolver(resolver);
  }, [placesLibrary, buildSavedLocation, registerVoiceAddressResolver]);

  // Debounced Places API (New) AutocompleteSuggestion
  useEffect(() => {
    const trimmed = queryText.trim();
    if (!placesLibrary || trimmed.length < 3 || trimmed === location?.formattedAddress) {
      setSuggestions([]);
      return;
    }
    if (trimmed === lastFetchedQueryRef.current) return;

    const timer = window.setTimeout(async () => {
      lastFetchedQueryRef.current = trimmed;
      setIsSearching(true);
      setLookupError(null);
      try {
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLibrary.AutocompleteSessionToken();
        }
        const { suggestions: raw } =
          await placesLibrary.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: trimmed,
            sessionToken: sessionTokenRef.current,
            locationBias: {
              center: { lat: STORE_LOCATION.lat, lng: STORE_LOCATION.lng },
              radius: 25000,
            },
          });

        const items: SuggestionItem[] = [];
        for (const s of raw ?? []) {
          if (s.placePrediction) {
            items.push({
              id: s.placePrediction.placeId,
              label: s.placePrediction.text.toString(),
              placePrediction: s.placePrediction,
            });
          }
        }
        setSuggestions(items.slice(0, 5));
      } catch (err) {
        if (!checkQuotaError(err)) {
          setLookupError('Address suggestions unavailable right now. You can still select Pickup.');
        }
        setSuggestions([]);
      } finally {
        setIsSearching(false);
      }
    }, 320);

    return () => window.clearTimeout(timer);
  }, [queryText, placesLibrary, location?.formattedAddress]);

  const handleSelectPrediction = async (item: SuggestionItem) => {
    setSuggestions([]);
    setLookupError(null);
    try {
      const place = item.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location'],
      });
      if (placesLibrary) {
        sessionTokenRef.current = new placesLibrary.AutocompleteSessionToken();
      }
      if (!place.location) {
        setLookupError('Selected address did not include coordinates. Please try a street address.');
        return;
      }
      const formatted = place.formattedAddress || item.label;
      const saved = buildSavedLocation(formatted, place.location.lat(), place.location.lng());
      setQueryText(formatted);
      onLocationChange(saved);
    } catch (err) {
      if (!checkQuotaError(err)) {
        setLookupError('Unable to fetch place coordinates. Please try again.');
      }
    }
  };

  const handleUseBrowserLocation = () => {
    if (!navigator.geolocation) {
      setLookupError('Browser location is not supported on this device.');
      return;
    }
    setLookupError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const saved = buildSavedLocation(
          `Current GPS Location (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`,
          pos.coords.latitude,
          pos.coords.longitude
        );
        setQueryText(saved.formattedAddress);
        onLocationChange(saved);
      },
      () => {
        setLookupError('Location permission denied. Enter your street address above instead.');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const activeFulfillment: FulfillmentType = location?.fulfillmentType ?? 'pickup';

  return (
    <section id="delivery-map" className="max-w-6xl mx-auto px-6 py-16 border-t border-[#DDD9CE]">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        {/* Left Controls */}
        <div className="lg:col-span-5 flex flex-col justify-between bg-white border border-[#DDD9CE] rounded-xl p-6 sm:p-8">
          <div>
            <p className="text-xs font-mono text-[#556059] mb-2">
              Location &amp; Fulfillment Check
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1B211D] text-balance">
              Delivery Zone or Kitchen Pickup
            </h2>
            <p className="text-sm text-[#556059] mt-2 leading-relaxed">
              We deliver hot keto &amp; gluten-free pies within{' '}
              <span className="font-mono tabular-nums text-[#1B211D]">
                {STORE_LOCATION.deliveryRadiusMiles} miles
              </span>{' '}
              of our San Francisco kitchen ({STORE_LOCATION.address}).
            </p>

            {/* Address Search */}
            <div className="mt-6 relative">
              <label htmlFor="delivery-address-input" className="block text-xs font-medium text-[#556059] mb-1.5">
                Your Street Address or Neighborhood
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <MapPin className="w-4 h-4 text-[#556059] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="delivery-address-input"
                    type="text"
                    value={queryText}
                    onChange={(e) => {
                      lastFetchedQueryRef.current = '';
                      setQueryText(e.target.value);
                    }}
                    placeholder="Enter street address..."
                    className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-[#DDD9CE] rounded-lg text-[#1B211D] focus:outline-none focus:border-[#245C3B]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleUseBrowserLocation}
                  title="Use my current location"
                  aria-label="Use my current location"
                  className="px-3 py-2.5 bg-[#ECEAE3] text-[#1B211D] rounded-lg hover:bg-[#DDD9CE] transition-colors shrink-0 cursor-pointer"
                >
                  <LocateFixed className="w-4 h-4" />
                </button>
              </div>

              {isSearching && (
                <p className="text-xs text-[#556059] mt-1.5">Checking nearby addresses...</p>
              )}

              {suggestions.length > 0 && (
                <ul className="absolute z-20 left-0 right-0 mt-1.5 bg-white border border-[#DDD9CE] rounded-lg shadow-md divide-y divide-[#ECEAE3] overflow-hidden">
                  {suggestions.map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => void handleSelectPrediction(s)}
                        className="w-full text-left px-3.5 py-2.5 text-sm text-[#1B211D] hover:bg-[#F6F5F1] transition-colors cursor-pointer"
                      >
                        {s.label}
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {lookupError && <p className="text-xs text-amber-800 mt-2">{lookupError}</p>}
            </div>

            {/* Fulfillment Selector */}
            <div className="mt-6">
              <p className="text-xs font-medium text-[#556059] mb-2">
                Select Order Fulfillment
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={location ? !location.deliveryEligible : false}
                  onClick={() => onFulfillmentModeChange('delivery')}
                  className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    activeFulfillment === 'delivery'
                      ? 'border-[#245C3B] bg-[#E6EFE9]/60'
                      : 'border-[#DDD9CE] bg-white hover:bg-[#F6F5F1]'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#1B211D]">
                    <Truck className="w-4 h-4 text-[#245C3B]" />
                    Delivery
                  </div>
                  <p className="text-xs font-mono tabular-nums text-[#556059] mt-1">
                    {location
                      ? location.deliveryEligible
                        ? `${location.estimatedMinutes} min · $${STORE_LOCATION.deliveryFee.toFixed(2)}`
                        : 'Outside 8 mi zone'
                      : 'Enter address'}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onFulfillmentModeChange('pickup')}
                  className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    activeFulfillment === 'pickup'
                      ? 'border-[#245C3B] bg-[#E6EFE9]/60'
                      : 'border-[#DDD9CE] bg-white hover:bg-[#F6F5F1]'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#1B211D]">
                    <Store className="w-4 h-4 text-[#245C3B]" />
                    Pickup
                  </div>
                  <p className="text-xs font-mono tabular-nums text-[#556059] mt-1">
                    {STORE_LOCATION.pickupPrepMinutes} min · Free
                  </p>
                </button>
              </div>
            </div>
          </div>

          {/* Eligibility Summary */}
          <div className="mt-6 pt-5 border-t border-[#ECEAE3]">
            {location ? (
              <div className="space-y-1">
                <p className="text-xs font-medium text-[#1B211D] flex items-center gap-1.5">
                  <Navigation className="w-3.5 h-3.5 text-[#245C3B]" />
                  {location.deliveryEligible
                    ? `Eligible for delivery (${location.distanceMiles} mi from kitchen)`
                    : `Outside 8 mi delivery zone (${location.distanceMiles} mi) — Store Pickup ready in ${STORE_LOCATION.pickupPrepMinutes} min`}
                </p>
                <p className="text-xs text-[#556059] truncate">{location.formattedAddress}</p>
              </div>
            ) : (
              <p className="text-xs text-[#556059]">
                Free delivery on orders over ${STORE_LOCATION.freeDeliveryThreshold}. Or say your street address to the voice host.
              </p>
            )}
          </div>
        </div>

        {/* Right Interactive Google Map */}
        <div className="lg:col-span-7 bg-[#ECEAE3] border border-[#DDD9CE] rounded-xl overflow-hidden min-h-[380px] relative">
          <GoogleMap
            defaultCenter={{ lat: STORE_LOCATION.lat, lng: STORE_LOCATION.lng }}
            defaultZoom={12}
            mapId="DEMO_MAP_ID"
            gestureHandling="greedy"
            disableDefaultUI={true}
            zoomControl={true}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            className="w-full h-full min-h-[380px]"
          >
            <DeliveryZoneOverlay customerLocation={location} />

            <AdvancedMarker
              ref={storeMarkerRef}
              position={{ lat: STORE_LOCATION.lat, lng: STORE_LOCATION.lng }}
              title={STORE_LOCATION.name}
              onClick={() => setShowStoreInfo((s) => !s)}
            >
              <Pin background="#245C3B" borderColor="#1B462D" glyphColor="#FFFFFF" />
            </AdvancedMarker>

            {showStoreInfo && storeMarker && (
              <InfoWindow anchor={storeMarker} onCloseClick={() => setShowStoreInfo(false)}>
                <div className="p-1 text-[#1B211D]">
                  <p className="text-xs font-semibold">{STORE_LOCATION.name}</p>
                  <p className="text-xs text-[#556059]">{STORE_LOCATION.address}</p>
                </div>
              </InfoWindow>
            )}

            {location && (
              <AdvancedMarker
                position={{ lat: location.lat, lng: location.lng }}
                title={location.formattedAddress}
              >
                <Pin background="#1B211D" borderColor="#1B211D" glyphColor="#FFFFFF" />
              </AdvancedMarker>
            )}
          </GoogleMap>
        </div>
      </div>
    </section>
  );
}
