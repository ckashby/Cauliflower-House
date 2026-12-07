import { useState } from 'react';
import { X } from 'lucide-react';
import {
  CHEESE_OPTIONS,
  CRUST_OPTIONS,
  SIZE_OPTIONS,
  calculateConfiguredPizza,
} from '../data/menu';
import type {
  CartItem,
  CheeseId,
  CrustId,
  CustomerProfile,
  PizzaItem,
  PizzaSizeId,
} from '../types';

interface PizzaCustomizerModalProps {
  pizza: PizzaItem | null;
  profile: CustomerProfile;
  onClose: () => void;
  onAddToCart: (item: CartItem) => void;
}

export function PizzaCustomizerModal({
  pizza,
  profile,
  onClose,
  onAddToCart,
}: PizzaCustomizerModalProps) {
  const initialCrust: CrustId = pizza
    ? profile.dietaryPreferences.nutFree && pizza.defaultCrustId === 'almond-keto'
      ? 'cauliflower'
      : profile.dietaryPreferences.defaultCrustId || pizza.defaultCrustId
    : 'cauliflower';

  const initialCheese: CheeseId = pizza
    ? profile.dietaryPreferences.dairyFree
      ? 'vegan-cashew'
      : pizza.defaultCheeseId
    : 'fior-di-latte';

  const [crustId, setCrustId] = useState<CrustId>(initialCrust);
  const [size, setSize] = useState<PizzaSizeId>('personal');
  const [cheeseId, setCheeseId] = useState<CheeseId>(initialCheese);
  const [quantity, setQuantity] = useState(1);
  const [specialInstructions, setSpecialInstructions] = useState(
    profile.dietaryPreferences.extraCrispy ? 'Extra crispy bake' : ''
  );

  if (!pizza) return null;

  const calculated = calculateConfiguredPizza(pizza, crustId, size, cheeseId);
  const lineTotal = Number((calculated.unitPrice * quantity).toFixed(2));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onAddToCart({
      cartItemId: `${pizza.id}-${crustId}-${size}-${cheeseId}-${Date.now()}`,
      pizzaId: pizza.id,
      pizzaName: pizza.name,
      crustId,
      crustName: calculated.crust.shortName,
      size,
      cheeseId,
      cheeseName: calculated.cheese.name,
      quantity,
      unitPrice: calculated.unitPrice,
      netCarbsPerSlice: calculated.netCarbsPerSlice,
      slices: calculated.slices,
      specialInstructions: specialInstructions.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1B211D]/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customizer-title"
    >
      <div className="bg-white border border-[#DDD9CE] rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#ECEAE3]">
          <div>
            <p className="text-xs font-mono text-[#556059] mb-1">
              {pizza.subtitle} · {calculated.netCarbsPerSlice}g net carbs / slice
            </p>
            <h2 id="customizer-title" className="font-display text-2xl font-semibold text-[#1B211D]">
              {pizza.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customizer"
            className="p-2 text-[#556059] hover:text-[#1B211D] rounded-lg hover:bg-[#ECEAE3] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-6">
          {/* Crust Selector */}
          <div>
            <label className="block text-sm font-semibold text-[#1B211D] mb-2.5">
              1. Choose Keto or Gluten-Free Crust
            </label>
            <div className="space-y-2">
              {CRUST_OPTIONS.map((c) => {
                const selected = crustId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCrustId(c.id)}
                    className={`w-full text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#245C3B] bg-[#E6EFE9]/60'
                        : 'border-[#DDD9CE] bg-white hover:bg-[#F6F5F1]'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-sm font-medium text-[#1B211D]">{c.name}</span>
                      <span className="text-xs font-mono tabular-nums text-[#556059] whitespace-nowrap">
                        {c.netCarbsPerSlice}g net · {c.priceDelta > 0 ? `+$${c.priceDelta.toFixed(2)}` : 'Included'}
                      </span>
                    </div>
                    <p className="text-xs text-[#556059] mt-1">{c.description}</p>
                    {profile.dietaryPreferences.nutFree && !c.isNutFree && (
                      <p className="text-xs text-amber-800 mt-1">
                        Contains blanched almond flour (conflicts with your Nut-Free setting).
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Size Selector */}
          <div>
            <label className="block text-sm font-semibold text-[#1B211D] mb-2.5">
              2. Size
            </label>
            <div className="grid grid-cols-2 gap-3">
              {(['personal', 'shareable'] as PizzaSizeId[]).map((sizeKey) => {
                const info = SIZE_OPTIONS[sizeKey];
                const active = size === sizeKey;
                return (
                  <button
                    key={sizeKey}
                    type="button"
                    onClick={() => setSize(sizeKey)}
                    className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#245C3B] bg-[#E6EFE9]/60'
                        : 'border-[#DDD9CE] bg-white hover:bg-[#F6F5F1]'
                    }`}
                  >
                    <div className="text-sm font-medium text-[#1B211D]">{info.label}</div>
                    <div className="text-xs font-mono text-[#556059] mt-0.5">
                      {info.slices} slices
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cheese / Dairy-Free Selector */}
          <div>
            <label className="block text-sm font-semibold text-[#1B211D] mb-2.5">
              3. Cheese or Dairy-Free Finish
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {CHEESE_OPTIONS.map((ch) => {
                const active = cheeseId === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setCheeseId(ch.id)}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#245C3B] bg-[#E6EFE9]/60'
                        : 'border-[#DDD9CE] bg-white hover:bg-[#F6F5F1]'
                    }`}
                  >
                    <div className="text-xs font-medium text-[#1B211D]">{ch.name}</div>
                    <div className="text-xs font-mono tabular-nums text-[#556059] mt-1">
                      +{ch.netCarbsPerSlice}g net · {ch.priceDelta > 0 ? `+$${ch.priceDelta.toFixed(2)}` : 'Included'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Special Notes & Quantity */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div className="sm:col-span-2">
              <label htmlFor="bake-notes" className="block text-xs font-medium text-[#556059] mb-1.5">
                Baking notes or topping exclusions
              </label>
              <input
                id="bake-notes"
                type="text"
                maxLength={120}
                value={specialInstructions}
                onChange={(e) => setSpecialInstructions(e.target.value)}
                placeholder="e.g., Extra crispy, omit shallots"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#DDD9CE] rounded-lg text-[#1B211D] focus:outline-none focus:border-[#245C3B]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#556059] mb-1.5">Quantity</label>
              <div className="flex items-center border border-[#DDD9CE] rounded-lg bg-[#F6F5F1]">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="px-3.5 py-2 text-sm font-medium text-[#1B211D] cursor-pointer"
                >
                  −
                </button>
                <span className="flex-1 text-center text-sm font-mono tabular-nums">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                  className="px-3.5 py-2 text-sm font-medium text-[#1B211D] cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[#ECEAE3] flex items-center justify-between gap-4">
            <div>
              <p className="text-xs text-[#556059]">Configured Total</p>
              <p className="text-lg font-mono tabular-nums font-semibold text-[#1B211D]">
                ${lineTotal.toFixed(2)}
              </p>
            </div>
            <button
              type="submit"
              className="px-6 py-3 text-sm font-medium bg-[#245C3B] text-white rounded-lg hover:bg-[#1B462D] transition-colors cursor-pointer"
            >
              Add to Bag
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
