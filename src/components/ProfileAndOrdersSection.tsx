import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Check, Heart, LogIn, LogOut, Phone, RotateCcw, Save } from 'lucide-react';
import { CRUST_OPTIONS } from '../data/menu';
import { formatPhoneDisplay, isValidPhoneNumber } from '../lib/firebase';
import type { CrustId, CustomerProfile, OrderRecord } from '../types';

interface ProfileAndOrdersSectionProps {
  user: User | null;
  authReady: boolean;
  profile: CustomerProfile;
  orders: OrderRecord[];
  syncing: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveProfile: (updated: CustomerProfile) => Promise<void>;
  onReorder: (order: OrderRecord) => void;
  onToggleFavorite: (orderId: string, nextValue: boolean) => void;
}

export function ProfileAndOrdersSection({
  user,
  authReady,
  profile,
  orders,
  syncing,
  onSignIn,
  onSignOut,
  onSaveProfile,
  onReorder,
  onToggleFavorite,
}: ProfileAndOrdersSectionProps) {
  const [draft, setDraft] = useState<CustomerProfile>(profile);
  const [newExclusion, setNewExclusion] = useState('');
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [reorderedId, setReorderedId] = useState<string | null>(null);

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaveMessage(null);

    if (!isValidPhoneNumber(draft.phoneNumber)) {
      setSaveError('Enter a valid 10-digit phone number for your unique customer profile.');
      return;
    }

    try {
      await onSaveProfile(draft);
      setSaveMessage(
        user
          ? 'Profile synced to cloud across devices.'
          : 'Profile saved locally. Sign in with Google to sync across devices.'
      );
      window.setTimeout(() => setSaveMessage(null), 3500);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save profile.');
    }
  };

  const addExclusion = () => {
    const trimmed = newExclusion.trim();
    if (!trimmed) return;
    if (draft.dietaryPreferences.excludedIngredients.length >= 12) return;
    if (
      draft.dietaryPreferences.excludedIngredients.some(
        (item) => item.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      setNewExclusion('');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      dietaryPreferences: {
        ...prev.dietaryPreferences,
        excludedIngredients: [...prev.dietaryPreferences.excludedIngredients, trimmed],
      },
    }));
    setNewExclusion('');
  };

  const removeExclusion = (ingredient: string) => {
    setDraft((prev) => ({
      ...prev,
      dietaryPreferences: {
        ...prev.dietaryPreferences,
        excludedIngredients: prev.dietaryPreferences.excludedIngredients.filter(
          (i) => i !== ingredient
        ),
      },
    }));
  };

  const handleReorderClick = (order: OrderRecord) => {
    onReorder(order);
    setReorderedId(order.orderId);
    window.setTimeout(() => {
      setReorderedId((curr) => (curr === order.orderId ? null : curr));
    }, 1400);
  };

  return (
    <section id="profile" className="max-w-6xl mx-auto px-6 py-16 border-t border-[#DDD9CE]">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left: Customer Profile & Dietary Preferences */}
        <div className="lg:col-span-6 bg-white border border-[#DDD9CE] rounded-xl p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-[#ECEAE3]">
            <div>
              <p className="text-xs font-mono text-[#556059] mb-1">
                Customer Profile &amp; Phone ID
              </p>
              <h2 className="font-display text-2xl font-semibold text-[#1B211D]">
                Dietary Preferences
              </h2>
            </div>

            {authReady && (
              <div>
                {user ? (
                  <button
                    type="button"
                    onClick={() => void onSignOut()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#ECEAE3] text-[#1B211D] rounded-lg hover:bg-[#DDD9CE] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign out ({user.displayName?.split(' ')[0] || 'Synced'})
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void onSignIn()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#245C3B] text-white rounded-lg hover:bg-[#1B462D] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    Sync Profile with Google
                  </button>
                )}
              </div>
            )}
          </div>

          <form onSubmit={handleSave} className="mt-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="profile-name" className="block text-xs font-medium text-[#556059] mb-1.5">
                  Customer Name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  maxLength={100}
                  value={draft.displayName}
                  onChange={(e) => setDraft((p) => ({ ...p, displayName: e.target.value }))}
                  placeholder="Your name"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#DDD9CE] rounded-lg text-[#1B211D] focus:outline-none focus:border-[#245C3B]"
                />
              </div>

              <div>
                <label htmlFor="profile-phone" className="block text-xs font-medium text-[#556059] mb-1.5">
                  Phone Number (Unique Customer ID)
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#556059] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="profile-phone"
                    type="tel"
                    maxLength={20}
                    value={draft.phoneNumber}
                    onChange={(e) => setDraft((p) => ({ ...p, phoneNumber: e.target.value }))}
                    placeholder="(415) 555-0148"
                    className="w-full pl-9 pr-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-[#DDD9CE] rounded-lg text-[#1B211D] focus:outline-none focus:border-[#245C3B]"
                  />
                </div>
              </div>
            </div>

            {/* Dietary Checkboxes */}
            <div>
              <p className="text-xs font-medium text-[#556059] mb-2.5">
                Voice Host Dietary Guardrails
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(
                  [
                    { key: 'ketoStrict', label: 'Strict Keto (Low Net Carbs)' },
                    { key: 'glutenFreeRequired', label: 'Certified Gluten-Free Only' },
                    { key: 'dairyFree', label: 'Dairy-Free / Vegan Cheese' },
                    { key: 'nutFree', label: 'Nut-Free (No Almond Crust)' },
                    { key: 'extraCrispy', label: 'Extra Crispy Stone Bake' },
                  ] as const
                ).map((item) => {
                  const checked = draft.dietaryPreferences[item.key];
                  return (
                    <label
                      key={item.key}
                      className={`flex items-center gap-2.5 p-3 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                        checked
                          ? 'border-[#245C3B] bg-[#E6EFE9]/60 text-[#1B211D]'
                          : 'border-[#DDD9CE] bg-white text-[#556059] hover:text-[#1B211D]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            dietaryPreferences: {
                              ...prev.dietaryPreferences,
                              [item.key]: e.target.checked,
                            },
                          }))
                        }
                        className="accent-[#245C3B] w-4 h-4"
                      />
                      <span>{item.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Preferred Default Crust & Carb Cap */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="default-crust" className="block text-xs font-medium text-[#556059] mb-1.5">
                  Default Crust Preference
                </label>
                <select
                  id="default-crust"
                  value={draft.dietaryPreferences.defaultCrustId}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      dietaryPreferences: {
                        ...prev.dietaryPreferences,
                        defaultCrustId: e.target.value as CrustId,
                      },
                    }))
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#DDD9CE] rounded-lg text-[#1B211D] focus:outline-none focus:border-[#245C3B]"
                >
                  {CRUST_OPTIONS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.shortName} ({c.netCarbsPerSlice}g net)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="carb-cap" className="block text-xs font-medium text-[#556059] mb-1.5">
                  Max Net Carbs / Slice ({draft.dietaryPreferences.maxNetCarbsPerSlice}g)
                </label>
                <input
                  id="carb-cap"
                  type="range"
                  min={2}
                  max={15}
                  step={1}
                  value={draft.dietaryPreferences.maxNetCarbsPerSlice}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      dietaryPreferences: {
                        ...prev.dietaryPreferences,
                        maxNetCarbsPerSlice: Number(e.target.value),
                      },
                    }))
                  }
                  className="w-full accent-[#245C3B] mt-2"
                />
              </div>
            </div>

            {/* Excluded Ingredients */}
            <div>
              <label htmlFor="exclude-input" className="block text-xs font-medium text-[#556059] mb-1.5">
                Avoided Toppings (up to 12)
              </label>
              <div className="flex gap-2">
                <input
                  id="exclude-input"
                  type="text"
                  maxLength={40}
                  value={newExclusion}
                  onChange={(e) => setNewExclusion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addExclusion();
                    }
                  }}
                  placeholder="e.g., olives, onions"
                  className="flex-1 px-3.5 py-2 text-sm bg-white border border-[#DDD9CE] rounded-lg text-[#1B211D] focus:outline-none focus:border-[#245C3B]"
                />
                <button
                  type="button"
                  onClick={addExclusion}
                  className="px-4 py-2 text-xs font-medium bg-[#ECEAE3] text-[#1B211D] rounded-lg hover:bg-[#DDD9CE] transition-colors cursor-pointer"
                >
                  Add
                </button>
              </div>
              {draft.dietaryPreferences.excludedIngredients.length > 0 && (
                <div className="flex flex-wrap gap-3 mt-2.5">
                  {draft.dietaryPreferences.excludedIngredients.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => removeExclusion(item)}
                      className="text-xs text-[#556059] hover:text-[#1B211D] underline underline-offset-4 cursor-pointer"
                    >
                      No {item} ×
                    </button>
                  ))}
                </div>
              )}
            </div>

            {saveError && <p className="text-xs text-red-700">{saveError}</p>}
            {saveMessage && <p className="text-xs text-[#245C3B] font-medium">{saveMessage}</p>}

            <div className="pt-2 flex items-center justify-between gap-4">
              <span className="text-xs font-mono text-[#556059]">
                ID: {draft.phoneNumber ? formatPhoneDisplay(draft.phoneNumber) : 'Phone not set'}
              </span>
              <button
                type="submit"
                disabled={syncing}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#245C3B] text-white rounded-lg hover:bg-[#1B462D] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {syncing ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>
        </div>

        {/* Right: Order History & 1-Tap Reordering */}
        <div id="orders" className="lg:col-span-6 space-y-5">
          <div>
            <p className="text-xs font-mono text-[#556059] mb-1">
              Order History &amp; Quick Reorder
            </p>
            <h2 className="font-display text-2xl font-semibold text-[#1B211D]">
              Past Orders &amp; Favorites
            </h2>
            <p className="text-sm text-[#556059] mt-1">
              Reorder any previous pie combination in one click or ask the voice host to &ldquo;reorder my usual.&rdquo;
            </p>
          </div>

          {orders.length === 0 ? (
            <div className="bg-white border border-[#DDD9CE] rounded-xl p-8">
              <p className="text-sm font-medium text-[#1B211D]">No completed orders yet</p>
              <p className="text-sm text-[#556059] mt-1.5 leading-relaxed">
                Once you place an order by voice or through the bag drawer, it will be saved here under your phone ID for instant one-tap reordering.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => (
                <div
                  key={order.orderId}
                  className="bg-white border border-[#DDD9CE] rounded-xl p-5"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-mono text-[#556059]">
                        <span>#{order.orderId.slice(-6).toUpperCase()}</span>
                        <span>·</span>
                        <span>{new Date(order.createdAtIso).toLocaleDateString()}</span>
                        <span>·</span>
                        <span className="capitalize">{order.fulfillmentType}</span>
                      </div>
                      <p className="text-xs text-[#556059] mt-1 truncate max-w-sm">
                        {order.deliveryAddress}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(order.orderId, !order.isFavorite)}
                        aria-label={order.isFavorite ? 'Remove favorite' : 'Mark as favorite'}
                        className={`p-2 rounded-lg transition-colors cursor-pointer ${
                          order.isFavorite
                            ? 'text-[#245C3B] bg-[#E6EFE9]'
                            : 'text-[#556059] hover:bg-[#ECEAE3]'
                        }`}
                      >
                        <Heart
                          className="w-4 h-4"
                          fill={order.isFavorite ? 'currentColor' : 'none'}
                        />
                      </button>
                      <span className="text-sm font-mono tabular-nums font-semibold text-[#1B211D]">
                        ${order.total.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  <ul className="mt-3 pt-3 border-t border-[#ECEAE3] space-y-1.5">
                    {order.items.map((item) => (
                      <li
                        key={item.cartItemId}
                        className="flex items-baseline justify-between gap-3 text-sm"
                      >
                        <span className="text-[#1B211D]">
                          {item.quantity}× {item.pizzaName}{' '}
                          <span className="text-xs text-[#556059]">
                            ({item.crustName}, {item.size})
                          </span>
                        </span>
                        <span className="text-xs font-mono tabular-nums text-[#556059] shrink-0">
                          {item.netCarbsPerSlice}g net
                        </span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-4 pt-3 border-t border-[#ECEAE3] flex items-center justify-between gap-4">
                    <span className="text-xs font-mono text-[#245C3B]">
                      {order.isFavorite ? 'Saved Favorite · ' : ''}
                      {order.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleReorderClick(order)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#245C3B] text-white rounded-lg hover:bg-[#1B462D] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {reorderedId === order.orderId ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Added to Bag
                        </>
                      ) : (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" />
                          Reorder
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
