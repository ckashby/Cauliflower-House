import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { MapPin, Phone, RotateCcw, ShoppingBag, UserCheck } from 'lucide-react';
import { CartDrawer } from './components/CartDrawer';
import { DeliveryMapSection } from './components/DeliveryMapSection';
import { MenuSection } from './components/MenuSection';
import { PizzaCustomizerModal } from './components/PizzaCustomizerModal';
import { ProfileAndOrdersSection } from './components/ProfileAndOrdersSection';
import { VoiceOrderStudio, type VoiceToolCallbacks } from './components/VoiceOrderStudio';
import {
  HERO_SPREAD_IMAGE,
  MENU_PIZZAS,
  STORE_LOCATION,
  calculateConfiguredPizza,
} from './data/menu';
import {
  auth,
  createCustomerOrder,
  fetchCustomerOrders,
  fetchCustomerProfile,
  formatPhoneDisplay,
  isValidPhoneNumber,
  normalizePhoneNumber,
  saveCustomerProfile,
  signInWithGooglePopup,
  signOutAccount,
  toggleOrderFavorite,
} from './lib/firebase';
import type {
  CartItem,
  CheeseId,
  CrustId,
  CustomerProfile,
  FulfillmentType,
  OrderRecord,
  PizzaItem,
  PizzaSizeId,
  SavedLocation,
} from './types';

const DEFAULT_PROFILE: CustomerProfile = {
  displayName: 'Guest',
  phoneNumber: '',
  dietaryPreferences: {
    ketoStrict: true,
    maxNetCarbsPerSlice: 6,
    glutenFreeRequired: true,
    dairyFree: false,
    nutFree: false,
    extraCrispy: false,
    defaultCrustId: 'cauliflower',
    excludedIngredients: [],
  },
  savedLocation: null,
};

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncingProfile, setSyncingProfile] = useState(false);

  const [profile, setProfile] = useState<CustomerProfile>(DEFAULT_PROFILE);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [fulfillmentType, setFulfillmentType] = useState<FulfillmentType>('pickup');
  const [customizingPizza, setCustomizingPizza] = useState<PizzaItem | null>(null);
  const [highlightedPizzaIds, setHighlightedPizzaIds] = useState<string[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [lastConfirmedOrder, setLastConfirmedOrder] = useState<OrderRecord | null>(null);
  const [heroImageFailed, setHeroImageFailed] = useState(false);
  const [welcomeBannerNote, setWelcomeBannerNote] = useState<string | null>(null);

  const voiceAddressResolverRef = useRef<
    ((queryText: string) => Promise<SavedLocation | null>) | null
  >(null);

  // Listen for Maps Demo Quota Exhaustion events
  useEffect(() => {
    const handler = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  // Auth & Firestore Cloud Sync
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser) {
        try {
          const [remoteProfile, remoteOrders] = await Promise.all([
            fetchCustomerProfile(nextUser.uid),
            fetchCustomerOrders(nextUser.uid),
          ]);
          if (remoteProfile) {
            setProfile(remoteProfile);
            if (remoteProfile.savedLocation) {
              setFulfillmentType(remoteProfile.savedLocation.fulfillmentType);
            }
          } else {
            setProfile((prev) => ({
              ...prev,
              uid: nextUser.uid,
              displayName:
                prev.displayName === 'Guest' && nextUser.displayName
                  ? nextUser.displayName
                  : prev.displayName,
            }));
          }
          setOrders(remoteOrders);
        } catch (err) {
          console.error('Failed to sync cloud customer profile:', err);
        }
      }
    });
    return unsubscribe;
  }, []);

  const handleSignIn = useCallback(async () => {
    await signInWithGooglePopup();
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutAccount();
    setOrders([]);
    setProfile(DEFAULT_PROFILE);
  }, []);

  const handleSaveProfile = useCallback(
    async (updated: CustomerProfile) => {
      const cleaned: CustomerProfile = {
        ...updated,
        uid: user?.uid,
        phoneNumber: normalizePhoneNumber(updated.phoneNumber),
      };
      setProfile(cleaned);
      if (user) {
        setSyncingProfile(true);
        try {
          await saveCustomerProfile(user.uid, cleaned);
        } finally {
          setSyncingProfile(false);
        }
      }
    },
    [user]
  );

  const handleLocationChange = useCallback(
    (loc: SavedLocation) => {
      setFulfillmentType(loc.fulfillmentType);
      setProfile((prev) => {
        const next: CustomerProfile = {
          ...prev,
          savedLocation: loc,
        };
        if (user && isValidPhoneNumber(next.phoneNumber)) {
          void saveCustomerProfile(user.uid, next).catch((err) => console.error(err));
        }
        return next;
      });
    },
    [user]
  );

  const handleFulfillmentModeChange = useCallback((mode: FulfillmentType) => {
    setFulfillmentType(mode);
    setProfile((prev) => ({
      ...prev,
      savedLocation: prev.savedLocation
        ? { ...prev.savedLocation, fulfillmentType: mode }
        : null,
    }));
  }, []);

  const handleQuickAdd = useCallback(
    (pizza: PizzaItem) => {
      const crustId: CrustId =
        profile.dietaryPreferences.nutFree && pizza.defaultCrustId === 'almond-keto'
          ? 'cauliflower'
          : profile.dietaryPreferences.defaultCrustId || pizza.defaultCrustId;
      const cheeseId: CheeseId = profile.dietaryPreferences.dairyFree
        ? 'vegan-cashew'
        : pizza.defaultCheeseId;
      const calc = calculateConfiguredPizza(pizza, crustId, 'personal', cheeseId);

      setCart((prev) => {
        const existingIdx = prev.findIndex(
          (i) =>
            i.pizzaId === pizza.id &&
            i.crustId === crustId &&
            i.size === 'personal' &&
            i.cheeseId === cheeseId
        );
        if (existingIdx >= 0) {
          const next = [...prev];
          next[existingIdx] = {
            ...next[existingIdx],
            quantity: Math.min(10, next[existingIdx].quantity + 1),
          };
          return next;
        }
        return [
          ...prev,
          {
            cartItemId: `${pizza.id}-${crustId}-personal-${cheeseId}-${Date.now()}`,
            pizzaId: pizza.id,
            pizzaName: pizza.name,
            crustId,
            crustName: calc.crust.shortName,
            size: 'personal',
            cheeseId,
            cheeseName: calc.cheese.name,
            quantity: 1,
            unitPrice: calc.unitPrice,
            netCarbsPerSlice: calc.netCarbsPerSlice,
            slices: calc.slices,
            specialInstructions: profile.dietaryPreferences.extraCrispy
              ? 'Extra crispy bake'
              : undefined,
          },
        ];
      });
    },
    [profile.dietaryPreferences]
  );

  const handleAddConfiguredCartItem = useCallback((item: CartItem) => {
    setCart((prev) => [...prev, item]);
    setCartOpen(true);
  }, []);

  const handleUpdateQuantity = useCallback((cartItemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.cartItemId === cartItemId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  }, []);

  const handleRemoveCartItem = useCallback((cartItemId: string) => {
    setCart((prev) => prev.filter((item) => item.cartItemId !== cartItemId));
  }, []);

  const handleReorder = useCallback((order: OrderRecord) => {
    setCart(
      order.items.map((item, idx) => ({
        ...item,
        cartItemId: `${item.pizzaId}-reorder-${Date.now()}-${idx}`,
      }))
    );
    setFulfillmentType(order.fulfillmentType);
    setCartOpen(true);
  }, []);

  const handleToggleFavorite = useCallback(
    async (orderId: string, nextValue: boolean) => {
      setOrders((prev) =>
        prev.map((o) => (o.orderId === orderId ? { ...o, isFavorite: nextValue } : o))
      );
      if (user) {
        await toggleOrderFavorite(user.uid, orderId, nextValue);
      }
    },
    [user]
  );

  const placeOrder = useCallback(
    async (overrideCart?: CartItem[]): Promise<OrderRecord> => {
      const itemsToOrder = overrideCart ?? cart;
      if (itemsToOrder.length === 0) {
        throw new Error('Your order bag is empty.');
      }
      if (!isValidPhoneNumber(profile.phoneNumber)) {
        throw new Error('A valid 10-digit phone number is required to place your order.');
      }
      if (
        fulfillmentType === 'delivery' &&
        (!profile.savedLocation || !profile.savedLocation.deliveryEligible)
      ) {
        throw new Error(
          'Your address is outside our 8-mile delivery zone or missing. Choose Pickup or update your address.'
        );
      }

      const subtotal = Number(
        itemsToOrder.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0).toFixed(2)
      );
      const deliveryFee =
        fulfillmentType === 'delivery' && subtotal < STORE_LOCATION.freeDeliveryThreshold
          ? STORE_LOCATION.deliveryFee
          : 0;
      const total = Number((subtotal + deliveryFee).toFixed(2));
      const totalNetCarbsPerServing = Number(
        (
          itemsToOrder.reduce((sum, i) => sum + i.netCarbsPerSlice * i.quantity, 0) /
          itemsToOrder.reduce((sum, i) => sum + i.quantity, 0)
        ).toFixed(1)
      );

      const newOrder: OrderRecord = {
        orderId: `ord-${Date.now().toString(36)}`,
        customerUid: user?.uid,
        customerPhone: normalizePhoneNumber(profile.phoneNumber),
        fulfillmentType,
        deliveryAddress:
          fulfillmentType === 'delivery' && profile.savedLocation
            ? profile.savedLocation.formattedAddress
            : STORE_LOCATION.address,
        items: itemsToOrder,
        subtotal,
        deliveryFee,
        total,
        totalNetCarbsPerServing,
        status: 'confirmed',
        isFavorite: false,
        createdAtIso: new Date().toISOString(),
      };

      if (user) {
        await saveCustomerProfile(user.uid, profile);
        await createCustomerOrder(user.uid, newOrder);
      }

      setOrders((prev) => [newOrder, ...prev]);
      setLastConfirmedOrder(newOrder);
      setCart([]);
      setWelcomeBannerNote(
        `Order #${newOrder.orderId.slice(-6).toUpperCase()} saved to your history.`
      );
      window.setTimeout(() => setWelcomeBannerNote(null), 5000);
      return newOrder;
    },
    [cart, fulfillmentType, profile, user]
  );

  // Refs for voice tool execution so live callbacks always see latest state
  const latestStateRef = useRef({ cart, orders, profile, fulfillmentType });
  latestStateRef.current = { cart, orders, profile, fulfillmentType };

  const voiceCallbacks: VoiceToolCallbacks = useMemo(
    () => ({
      onHighlightMenuPizzas: (pizzaIds) => {
        setHighlightedPizzaIds(pizzaIds);
      },
      onAddPizzaToCart: async (args) => {
        const pizzaId = String(args.pizzaId || '');
        const pizza =
          MENU_PIZZAS.find((p) => p.id === pizzaId) ??
          MENU_PIZZAS.find((p) =>
            p.name.toLowerCase().includes(pizzaId.toLowerCase())
          );

        if (!pizza) {
          return {
            ok: false,
            error: `Pizza "${pizzaId}" not found. Available IDs: ${MENU_PIZZAS.map((p) => p.id).join(', ')}`,
          };
        }

        const prefs = latestStateRef.current.profile.dietaryPreferences;
        const requestedCrust = String(args.crustId || '') as CrustId;
        const crustId: CrustId =
          requestedCrust === 'cauliflower' ||
          requestedCrust === 'almond-keto' ||
          requestedCrust === 'chia-gf'
            ? requestedCrust
            : prefs.nutFree && pizza.defaultCrustId === 'almond-keto'
              ? 'cauliflower'
              : prefs.defaultCrustId || pizza.defaultCrustId;

        const size: PizzaSizeId = args.size === 'shareable' ? 'shareable' : 'personal';
        const requestedCheese = String(args.cheeseId || '') as CheeseId;
        const cheeseId: CheeseId =
          requestedCheese === 'fior-di-latte' ||
          requestedCheese === 'goat-ricotta' ||
          requestedCheese === 'vegan-cashew' ||
          requestedCheese === 'no-cheese'
            ? requestedCheese
            : prefs.dairyFree
              ? 'vegan-cashew'
              : pizza.defaultCheeseId;

        const quantity = Math.min(10, Math.max(1, Number(args.quantity || 1)));
        const specialInstructions = args.specialInstructions
          ? String(args.specialInstructions)
          : prefs.extraCrispy
            ? 'Extra crispy bake'
            : undefined;

        const calc = calculateConfiguredPizza(pizza, crustId, size, cheeseId);
        const newItem: CartItem = {
          cartItemId: `${pizza.id}-${crustId}-${size}-${cheeseId}-${Date.now()}`,
          pizzaId: pizza.id,
          pizzaName: pizza.name,
          crustId,
          crustName: calc.crust.shortName,
          size,
          cheeseId,
          cheeseName: calc.cheese.name,
          quantity,
          unitPrice: calc.unitPrice,
          netCarbsPerSlice: calc.netCarbsPerSlice,
          slices: calc.slices,
          specialInstructions,
        };

        setCart((prev) => [...prev, newItem]);

        const warnings: string[] = [];
        if (prefs.nutFree && (pizza.containsNuts || crustId === 'almond-keto')) {
          warnings.push('Warning: this selection contains tree nuts, which conflicts with the customer nut-free preference.');
        }
        if (prefs.ketoStrict && calc.netCarbsPerSlice > prefs.maxNetCarbsPerSlice) {
          warnings.push(`Note: ${calc.netCarbsPerSlice}g net carbs per slice exceeds the customer cap of ${prefs.maxNetCarbsPerSlice}g.`);
        }

        return {
          ok: true,
          added: newItem,
          warnings,
        };
      },
      onUpdateCartItem: async (args) => {
        const action = String(args.action || 'remove');
        const pizzaId = String(args.pizzaId || '');
        let updatedCount = 0;
        setCart((prev) => {
          const next = prev
            .map((item) => {
              if (item.pizzaId !== pizzaId && !item.pizzaName.toLowerCase().includes(pizzaId.toLowerCase())) {
                return item;
              }
              updatedCount += 1;
              if (action === 'remove') return null;
              const qty = Math.max(0, Math.min(10, Number(args.quantity ?? item.quantity)));
              return qty === 0 ? null : { ...item, quantity: qty };
            })
            .filter((i): i is CartItem => i !== null);
          return next;
        });
        return {
          ok: updatedCount > 0,
          message: updatedCount > 0 ? 'Cart updated.' : 'Item not found in cart.',
        };
      },
      onSetFulfillmentAndLocation: async (args) => {
        const requestedType: FulfillmentType =
          args.fulfillmentType === 'delivery' ? 'delivery' : 'pickup';
        const addressQuery = args.addressQuery ? String(args.addressQuery) : '';

        if (addressQuery && voiceAddressResolverRef.current) {
          const resolved = await voiceAddressResolverRef.current(addressQuery);
          if (!resolved) {
            return {
              ok: false,
              error: `Could not locate "${addressQuery}". Ask the customer to clarify their street address or choose Store Pickup.`,
            };
          }
          const finalType: FulfillmentType =
            requestedType === 'delivery' && resolved.deliveryEligible ? 'delivery' : 'pickup';
          handleFulfillmentModeChange(finalType);
          return {
            ok: true,
            formattedAddress: resolved.formattedAddress,
            distanceMiles: resolved.distanceMiles,
            deliveryEligible: resolved.deliveryEligible,
            fulfillmentType: finalType,
            estimatedMinutes: resolved.estimatedMinutes,
          };
        }

        const currentLoc = latestStateRef.current.profile.savedLocation;
        if (requestedType === 'delivery' && (!currentLoc || !currentLoc.deliveryEligible)) {
          return {
            ok: false,
            needsAddress: true,
            message: 'Ask the customer for their street address so we can check 8-mile delivery eligibility.',
          };
        }
        handleFulfillmentModeChange(requestedType);
        return {
          ok: true,
          fulfillmentType: requestedType,
          address:
            requestedType === 'delivery' && currentLoc
              ? currentLoc.formattedAddress
              : STORE_LOCATION.address,
        };
      },
      onUpdateCustomerProfile: async (args) => {
        const curr = latestStateRef.current.profile;
        const next: CustomerProfile = {
          ...curr,
          displayName: args.displayName ? String(args.displayName) : curr.displayName,
          phoneNumber: args.phoneNumber
            ? normalizePhoneNumber(String(args.phoneNumber))
            : curr.phoneNumber,
          dietaryPreferences: {
            ...curr.dietaryPreferences,
            ketoStrict:
              typeof args.ketoStrict === 'boolean'
                ? args.ketoStrict
                : curr.dietaryPreferences.ketoStrict,
            dairyFree:
              typeof args.dairyFree === 'boolean'
                ? args.dairyFree
                : curr.dietaryPreferences.dairyFree,
            nutFree:
              typeof args.nutFree === 'boolean' ? args.nutFree : curr.dietaryPreferences.nutFree,
            extraCrispy:
              typeof args.extraCrispy === 'boolean'
                ? args.extraCrispy
                : curr.dietaryPreferences.extraCrispy,
            defaultCrustId:
              args.defaultCrustId === 'cauliflower' ||
              args.defaultCrustId === 'almond-keto' ||
              args.defaultCrustId === 'chia-gf'
                ? args.defaultCrustId
                : curr.dietaryPreferences.defaultCrustId,
          },
        };
        setProfile(next);
        if (user && isValidPhoneNumber(next.phoneNumber)) {
          await saveCustomerProfile(user.uid, next);
        }
        return {
          ok: true,
          phoneNumber: next.phoneNumber,
          displayName: next.displayName,
          dietaryPreferences: next.dietaryPreferences,
        };
      },
      onReorderFromHistory: async (args) => {
        const list = latestStateRef.current.orders;
        if (list.length === 0) {
          return {
            ok: false,
            message: 'No past orders found in history yet.',
          };
        }
        const pref = String(args.preference || 'latest');
        const target =
          pref === 'favorite' ? list.find((o) => o.isFavorite) ?? list[0] : list[0];
        const cloned = target.items.map((item, idx) => ({
          ...item,
          cartItemId: `${item.pizzaId}-voice-${Date.now()}-${idx}`,
        }));
        setCart(cloned);
        setFulfillmentType(target.fulfillmentType);
        return {
          ok: true,
          orderId: target.orderId,
          itemsAdded: cloned.map((i) => `${i.quantity}x ${i.pizzaName} (${i.crustName})`),
          fulfillmentType: target.fulfillmentType,
        };
      },
      onConfirmAndPlaceOrder: async (args) => {
        if (!args.confirmedByCustomer) {
          return {
            ok: false,
            message: 'Customer has not confirmed yet. Read back total and ask for confirmation.',
          };
        }
        const confirmed = await placeOrder(latestStateRef.current.cart);
        setCartOpen(true);
        return {
          ok: true,
          orderId: confirmed.orderId,
          total: confirmed.total,
          fulfillmentType: confirmed.fulfillmentType,
          deliveryAddress: confirmed.deliveryAddress,
        };
      },
    }),
    [handleFulfillmentModeChange, placeOrder, user]
  );

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const latestOrder = orders[0] ?? null;

  return (
    <APIProvider
      apiKey={import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''}
      language="en"
      region="US"
    >
      <div className="min-h-screen bg-[#F6F5F1] text-[#1B211D] flex flex-col">
        {/* Tier 2 Demo Quota Warning Banner (only shown when gmp-quota-exceeded fires) */}
        {mapsQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        {/* Strict 3-Zone Top Bar Contract */}
        <header className="sticky top-0 z-40 bg-[#F6F5F1]/95 backdrop-blur-sm border-b border-[#DDD9CE]">
          <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
            <a
              href="#top"
              className="font-display text-xl font-semibold tracking-tight text-[#1B211D] whitespace-nowrap shrink-0"
            >
              Cauliflower House
            </a>

            <nav
              aria-label="Primary navigation"
              className="hidden md:flex items-center gap-7 text-sm font-medium text-[#556059]"
            >
              <a
                href="#voice-host"
                className="hover:text-[#1B211D] transition-colors whitespace-nowrap shrink-0"
              >
                Voice Host
              </a>
              <a
                href="#menu"
                className="hover:text-[#1B211D] transition-colors whitespace-nowrap shrink-0"
              >
                Menu
              </a>
              <a
                href="#delivery-map"
                className="hover:text-[#1B211D] transition-colors whitespace-nowrap shrink-0"
              >
                Delivery Map
              </a>
              <a
                href="#profile"
                className="hover:text-[#1B211D] transition-colors whitespace-nowrap shrink-0"
              >
                Profile
              </a>
              <a
                href="#orders"
                className="hover:text-[#1B211D] transition-colors whitespace-nowrap shrink-0"
              >
                Orders
              </a>
            </nav>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#245C3B] text-white rounded-lg hover:bg-[#1B462D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="tabular-nums">Order Bag ({cartCount})</span>
            </button>
          </div>
        </header>

        <main id="top" className="flex-1">
          {/* Split Hero & Voice Ordering Workspace */}
          <section className="max-w-6xl mx-auto px-6 pt-10 pb-14">
            {welcomeBannerNote && (
              <div className="mb-6 bg-[#E6EFE9] border border-[#245C3B]/30 text-[#1B211D] px-4 py-3 rounded-lg text-sm">
                {welcomeBannerNote}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              {/* Left: Editorial Headline + Personalized Welcome Bar */}
              <div className="lg:col-span-6 flex flex-col justify-between gap-6">
                <div>
                  <p className="text-xs font-mono text-[#556059] mb-3">
                    San Francisco Kitchen · Keto Vegetarian &amp; Gluten-Free Crusts
                  </p>
                  <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-[#1B211D] leading-[1.1] text-balance">
                    Wood-fired cauliflower pizza, ordered by voice.
                  </h1>
                  <p className="text-base text-[#556059] mt-4 leading-relaxed max-w-xl">
                    Speak naturally to customize keto cauliflower or almond-flour crusts, check your delivery zone on the map, and reorder past favorites in seconds.
                  </p>
                </div>

                {/* Custom Customer Welcome & Quick Status Card */}
                <div className="bg-white border border-[#DDD9CE] rounded-xl p-5 space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-mono text-[#245C3B] flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5" />
                        {user
                          ? `Welcome back, ${profile.displayName}`
                          : 'Welcome to Cauliflower House'}
                      </p>
                      <p className="text-xs text-[#556059] mt-1">
                        {profile.dietaryPreferences.ketoStrict
                          ? `Strict Keto (≤${profile.dietaryPreferences.maxNetCarbsPerSlice}g net)`
                          : 'Balanced Low-Carb'}{' '}
                        · Gluten-Free
                        {profile.dietaryPreferences.dairyFree ? ' · Dairy-Free' : ''}
                        {profile.dietaryPreferences.nutFree ? ' · Nut-Free' : ''}
                      </p>
                    </div>
                    <a
                      href="#profile"
                      className="text-xs font-medium text-[#245C3B] hover:underline whitespace-nowrap shrink-0"
                    >
                      Edit Profile
                    </a>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#ECEAE3] text-xs">
                    <a
                      href="#profile"
                      className="flex items-center gap-2 text-[#1B211D] hover:text-[#245C3B] transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#556059] shrink-0" />
                      <span className="font-mono tabular-nums truncate">
                        {profile.phoneNumber
                          ? formatPhoneDisplay(profile.phoneNumber)
                          : 'Add phone ID'}
                      </span>
                    </a>
                    <a
                      href="#delivery-map"
                      className="flex items-center gap-2 text-[#1B211D] hover:text-[#245C3B] transition-colors"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#556059] shrink-0" />
                      <span className="truncate">
                        {profile.savedLocation
                          ? `${fulfillmentType === 'delivery' ? 'Delivery' : 'Pickup'} · ${profile.savedLocation.distanceMiles} mi`
                          : 'Check delivery / pickup'}
                      </span>
                    </a>
                  </div>

                  {latestOrder && (
                    <div className="pt-3 border-t border-[#ECEAE3] flex items-center justify-between gap-3">
                      <span className="text-xs text-[#556059] truncate">
                        Last order: {latestOrder.items[0]?.pizzaName}
                        {latestOrder.items.length > 1 ? ` +${latestOrder.items.length - 1}` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleReorder(latestOrder)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#ECEAE3] text-[#1B211D] rounded-lg hover:bg-[#DDD9CE] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reorder Usual
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Hero Image + Live Voice Host */}
              <div className="lg:col-span-6 flex flex-col gap-5">
                <div className="aspect-[16/9] w-full rounded-xl overflow-hidden border border-[#DDD9CE] bg-[#ECEAE3]">
                  {!heroImageFailed ? (
                    <img
                      src={HERO_SPREAD_IMAGE}
                      alt="Artisanal keto cauliflower crust vegetarian pizza on limestone counter"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImageFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-sm text-[#556059]">
                      Cauliflower House Artisanal Kitchen
                    </div>
                  )}
                </div>

                <VoiceOrderStudio
                  profile={profile}
                  cart={cart}
                  orders={orders}
                  location={profile.savedLocation}
                  fulfillmentType={fulfillmentType}
                  callbacks={voiceCallbacks}
                />
              </div>
            </div>

            {/* 4-Column Kitchen Standard Strip */}
            <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-[#DDD9CE] rounded-xl px-5 py-4">
                <p className="text-lg font-mono tabular-nums font-semibold text-[#1B211D]">
                  2g–3g Net
                </p>
                <p className="text-xs text-[#556059] mt-0.5">
                  Per slice on Keto Cauliflower &amp; Almond crusts
                </p>
              </div>
              <div className="bg-white border border-[#DDD9CE] rounded-xl px-5 py-4">
                <p className="text-lg font-mono tabular-nums font-semibold text-[#1B211D]">
                  100% GF
                </p>
                <p className="text-xs text-[#556059] mt-0.5">
                  Dedicated wheat-free stone ovens &amp; prep surfaces
                </p>
              </div>
              <div className="bg-white border border-[#DDD9CE] rounded-xl px-5 py-4">
                <p className="text-lg font-mono tabular-nums font-semibold text-[#1B211D]">
                  8 Miles
                </p>
                <p className="text-xs text-[#556059] mt-0.5">
                  Hot delivery radius from 340 Pine St, SF
                </p>
              </div>
              <div className="bg-white border border-[#DDD9CE] rounded-xl px-5 py-4">
                <p className="text-lg font-mono tabular-nums font-semibold text-[#1B211D]">
                  18 Min
                </p>
                <p className="text-xs text-[#556059] mt-0.5">
                  Fresh kitchen pickup readiness time
                </p>
              </div>
            </div>
          </section>

          <MenuSection
            profile={profile}
            highlightedPizzaIds={highlightedPizzaIds}
            onQuickAdd={handleQuickAdd}
            onCustomize={(pizza) => setCustomizingPizza(pizza)}
          />

          <DeliveryMapSection
            location={profile.savedLocation}
            onLocationChange={handleLocationChange}
            onFulfillmentModeChange={handleFulfillmentModeChange}
            registerVoiceAddressResolver={(resolver) => {
              voiceAddressResolverRef.current = resolver;
            }}
          />

          <ProfileAndOrdersSection
            user={user}
            authReady={authReady}
            profile={profile}
            orders={orders}
            syncing={syncingProfile}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onSaveProfile={handleSaveProfile}
            onReorder={handleReorder}
            onToggleFavorite={handleToggleFavorite}
          />
        </main>

        <footer className="border-t border-[#DDD9CE] bg-white py-8 px-6">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#556059]">
            <p className="font-display text-sm font-semibold text-[#1B211D]">
              Cauliflower House
            </p>
            <p>{STORE_LOCATION.address} · 100% Vegetarian Keto &amp; Gluten-Free Kitchen</p>
          </div>
        </footer>

        <PizzaCustomizerModal
          pizza={customizingPizza}
          profile={profile}
          onClose={() => setCustomizingPizza(null)}
          onAddToCart={handleAddConfiguredCartItem}
        />

        <CartDrawer
          open={cartOpen}
          onClose={() => setCartOpen(false)}
          cart={cart}
          profile={profile}
          location={profile.savedLocation}
          fulfillmentType={fulfillmentType}
          lastConfirmedOrder={lastConfirmedOrder}
          onUpdateQuantity={handleUpdateQuantity}
          onRemoveItem={handleRemoveCartItem}
          onFulfillmentChange={handleFulfillmentModeChange}
          onPhoneUpdate={(phone) =>
            setProfile((prev) => ({ ...prev, phoneNumber: phone }))
          }
          onPlaceOrder={() => placeOrder()}
          onGoToLocation={() => {
            document.getElementById('delivery-map')?.scrollIntoView({ behavior: 'smooth' });
          }}
        />
      </div>
    </APIProvider>
  );
}
