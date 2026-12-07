import { useMemo, useState } from 'react';
import { Check, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { CRUST_OPTIONS, MENU_PIZZAS, calculateConfiguredPizza } from '../data/menu';
import type { CrustId, CustomerProfile, PizzaItem } from '../types';
import { PizzaBotanicalArt } from './PizzaBotanicalArt';

type MenuFilter = 'all' | 'keto' | 'cauliflower' | 'almond-keto' | 'dairy-free' | 'nut-free';

interface MenuSectionProps {
  profile: CustomerProfile;
  highlightedPizzaIds: string[];
  onQuickAdd: (pizza: PizzaItem) => void;
  onCustomize: (pizza: PizzaItem) => void;
}

const FILTERS: { id: MenuFilter; label: string }[] = [
  { id: 'all', label: 'All Pies' },
  { id: 'keto', label: 'Strict Keto (≤6g)' },
  { id: 'cauliflower', label: 'Cauliflower Crust' },
  { id: 'almond-keto', label: 'Almond Keto' },
  { id: 'dairy-free', label: 'Dairy-Free Friendly' },
  { id: 'nut-free', label: 'Nut-Free' },
];

export function MenuSection({
  profile,
  highlightedPizzaIds,
  onQuickAdd,
  onCustomize,
}: MenuSectionProps) {
  const [filter, setFilter] = useState<MenuFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const filteredPizzas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MENU_PIZZAS.filter((pizza) => {
      if (q) {
        const matchesQuery =
          pizza.name.toLowerCase().includes(q) ||
          pizza.subtitle.toLowerCase().includes(q) ||
          pizza.description.toLowerCase().includes(q) ||
          pizza.ingredients.some((i) => i.toLowerCase().includes(q));
        if (!matchesQuery) return false;
      }

      const preferredCrust: CrustId =
        filter === 'cauliflower' || filter === 'almond-keto'
          ? filter
          : profile.dietaryPreferences.nutFree && pizza.defaultCrustId === 'almond-keto'
            ? 'cauliflower'
            : pizza.defaultCrustId;

      const preferredCheese = profile.dietaryPreferences.dairyFree
        ? 'vegan-cashew'
        : pizza.defaultCheeseId;

      const metrics = calculateConfiguredPizza(pizza, preferredCrust, 'personal', preferredCheese);

      if (filter === 'keto') return metrics.netCarbsPerSlice <= 6;
      if (filter === 'cauliflower') return pizza.defaultCrustId === 'cauliflower' || !pizza.containsNuts;
      if (filter === 'almond-keto') return pizza.defaultCrustId === 'almond-keto';
      if (filter === 'dairy-free') return true; // All pies support Cultured Cashew or No-Cheese
      if (filter === 'nut-free') return !pizza.containsNuts;
      return true;
    });
  }, [filter, searchQuery, profile.dietaryPreferences.dairyFree, profile.dietaryPreferences.nutFree]);

  const handleQuickAddClick = (pizza: PizzaItem) => {
    onQuickAdd(pizza);
    setJustAddedId(pizza.id);
    window.setTimeout(() => {
      setJustAddedId((curr) => (curr === pizza.id ? null : curr));
    }, 1200);
  };

  return (
    <section id="menu" className="max-w-6xl mx-auto px-6 py-16 border-t border-[#DDD9CE]">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
        <div>
          <p className="text-xs font-mono text-[#556059] mb-2">
            100% Vegetarian · Gluten-Free Kitchen
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#1B211D] text-balance">
            Artisanal Keto &amp; Gluten-Free Pies
          </h2>
          <p className="text-base text-[#556059] mt-2 max-w-2xl leading-relaxed">
            Every pie can be baked on roasted cauliflower herb, ultra-low-carb almond flour, or chia-rice gluten-free dough. Speak any customization to our voice host or tap to configure.
          </p>
        </div>

        <div className="relative w-full lg:w-72 shrink-0">
          <Search className="w-4 h-4 text-[#556059] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search toppings or crusts..."
            aria-label="Search menu"
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-[#DDD9CE] rounded-lg text-[#1B211D] placeholder:text-[#556059]/70 focus:outline-none focus:border-[#245C3B]"
          />
        </div>
      </div>

      {/* Interactive Filter Tabs */}
      <div
        className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#ECEAE3] rounded-xl mb-10 w-fit"
        role="tablist"
        aria-label="Dietary menu filters"
      >
        {FILTERS.map((item) => {
          const active = filter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(item.id)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-white text-[#1B211D] shadow-xs'
                  : 'text-[#556059] hover:text-[#1B211D]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Crust Quick Comparison Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-10">
        {CRUST_OPTIONS.map((crust) => (
          <div
            key={crust.id}
            className="bg-white border border-[#DDD9CE] rounded-xl px-5 py-4 flex flex-col justify-between"
          >
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-sm font-semibold text-[#1B211D]">{crust.name}</h3>
              <span className="text-xs font-mono tabular-nums text-[#245C3B] whitespace-nowrap shrink-0">
                {crust.netCarbsPerSlice}g net
              </span>
            </div>
            <p className="text-xs text-[#556059] mt-1.5 leading-relaxed">{crust.description}</p>
            <p className="text-xs font-mono text-[#556059] mt-2">
              {crust.isKeto ? 'Keto' : 'Low-Glycemic'} · Gluten-Free
              {crust.isNutFree ? ' · Nut-Free' : ' · Contains Almond'}
              {crust.priceDelta > 0 ? ` · +$${crust.priceDelta.toFixed(2)}` : ' · Included'}
            </p>
          </div>
        ))}
      </div>

      {/* Pizza Grid */}
      {filteredPizzas.length === 0 ? (
        <div className="bg-white border border-[#DDD9CE] rounded-xl p-10 text-center">
          <p className="text-base font-medium text-[#1B211D] mb-2">
            No pies match that filter and search combination
          </p>
          <p className="text-sm text-[#556059] mb-4">
            Reset your filters to view all 9 vegetarian keto and gluten-free pizzas.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setSearchQuery('');
            }}
            className="px-4 py-2 text-sm font-medium bg-[#245C3B] text-white rounded-lg hover:bg-[#1B462D] transition-colors cursor-pointer"
          >
            Show all pizzas
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {filteredPizzas.map((pizza) => {
            const activeCrustId: CrustId =
              filter === 'cauliflower' || filter === 'almond-keto'
                ? filter
                : profile.dietaryPreferences.nutFree && pizza.defaultCrustId === 'almond-keto'
                  ? 'cauliflower'
                  : pizza.defaultCrustId;

            const activeCheeseId = profile.dietaryPreferences.dairyFree
              ? 'vegan-cashew'
              : pizza.defaultCheeseId;

            const config = calculateConfiguredPizza(pizza, activeCrustId, 'personal', activeCheeseId);
            const isHighlighted = highlightedPizzaIds.includes(pizza.id);
            const nutConflict = profile.dietaryPreferences.nutFree && pizza.containsNuts;
            const carbConflict =
              profile.dietaryPreferences.ketoStrict &&
              config.netCarbsPerSlice > profile.dietaryPreferences.maxNetCarbsPerSlice;
            const imageFailed = failedImages[pizza.id];

            return (
              <article
                key={pizza.id}
                className={`group bg-white rounded-xl border transition-all duration-150 flex flex-col overflow-hidden hover:-translate-y-0.5 ${
                  isHighlighted
                    ? 'border-[#245C3B] ring-2 ring-[#245C3B]/20'
                    : 'border-[#DDD9CE]'
                }`}
              >
                <div className="aspect-[4/3] w-full bg-[#ECEAE3] overflow-hidden relative">
                  {pizza.imagePath && !imageFailed ? (
                    <img
                      src={pizza.imagePath}
                      alt={pizza.name}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [pizza.id]: true }))
                      }
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <PizzaBotanicalArt motif={pizza.botanicalMotif} name={pizza.name} />
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-baseline justify-between gap-2 text-xs text-[#556059] mb-1.5">
                      <span className="truncate">{pizza.subtitle}</span>
                      <span className="font-mono tabular-nums whitespace-nowrap shrink-0 text-[#245C3B] font-medium">
                        {config.netCarbsPerSlice}g net / slice
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="text-base font-semibold text-[#1B211D] leading-snug">
                        {pizza.name}
                      </h3>
                      <span className="text-sm font-mono tabular-nums font-medium text-[#1B211D] whitespace-nowrap shrink-0">
                        ${config.unitPrice.toFixed(2)}
                      </span>
                    </div>

                    <p className="text-sm text-[#556059] mt-2 leading-relaxed">
                      {pizza.description}
                    </p>

                    <p className="text-xs text-[#556059] mt-3">
                      {config.crust.shortName} · Gluten-Free ·{' '}
                      {config.netCarbsPerSlice <= 6 ? 'Keto-Friendly' : 'Balanced Carb'}
                      {pizza.containsNuts ? ' · Contains Nuts' : ' · Nut-Free'}
                    </p>

                    {(nutConflict || carbConflict) && (
                      <p className="text-xs text-amber-800 mt-2">
                        {nutConflict
                          ? 'Heads up: contains tree nuts (customize or ask voice host to omit).'
                          : `Exceeds your ${profile.dietaryPreferences.maxNetCarbsPerSlice}g carb cap on this crust — try Almond Keto.`}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 pt-4 border-t border-[#ECEAE3] flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleQuickAddClick(pizza)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#245C3B] text-white rounded-lg hover:bg-[#1B462D] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {justAddedId === pizza.id ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Added
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          Quick Add
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onCustomize(pizza)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#ECEAE3] text-[#1B211D] rounded-lg hover:bg-[#DDD9CE] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Customize
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
