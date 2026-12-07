import type { CheeseId, CheeseOption, CrustId, CrustOption, PizzaItem, PizzaSizeId } from '../types';

export const STORE_LOCATION = {
  name: 'Cauliflower House Kitchen',
  address: '340 Pine St, San Francisco, CA 94104',
  lat: 37.7915,
  lng: -122.4021,
  deliveryRadiusMiles: 8,
  deliveryFee: 3.95,
  freeDeliveryThreshold: 35,
  pickupPrepMinutes: 18,
};

export const HERO_SPREAD_IMAGE = '/src/assets/images/hero_cauliflower_spread_1796665560675.jpg';

export const CRUST_OPTIONS: CrustOption[] = [
  {
    id: 'cauliflower',
    name: 'Roasted Cauliflower & Herb Crust',
    shortName: 'Cauliflower Herb',
    description: 'Stone-baked riced cauliflower, pasture egg, aged parmesan, and fresh thyme.',
    netCarbsPerSlice: 3,
    priceDelta: 0,
    isKeto: true,
    isGlutenFree: true,
    isNutFree: true,
    isDairyFree: false,
  },
  {
    id: 'almond-keto',
    name: 'Golden Almond-Flour Keto Crust',
    shortName: 'Almond Keto',
    description: 'Ultra-low-carb blanched almond flour, golden flaxseed, oregano, and sea salt.',
    netCarbsPerSlice: 2,
    priceDelta: 2.5,
    isKeto: true,
    isGlutenFree: true,
    isNutFree: false,
    isDairyFree: true,
  },
  {
    id: 'chia-gf',
    name: 'Artisanal Chia & Brown Rice GF Crust',
    shortName: 'Chia & Rice GF',
    description: 'Crisp organic brown rice, black chia, and rosemary sourdough-style gluten-free base.',
    netCarbsPerSlice: 11,
    priceDelta: 1.5,
    isKeto: false,
    isGlutenFree: true,
    isNutFree: true,
    isDairyFree: true,
  },
];

export const CHEESE_OPTIONS: CheeseOption[] = [
  {
    id: 'fior-di-latte',
    name: 'Fresh Fior di Latte Mozzarella',
    netCarbsPerSlice: 0.5,
    priceDelta: 0,
    isDairyFree: false,
  },
  {
    id: 'goat-ricotta',
    name: 'Whipped Goat & Herb Ricotta',
    netCarbsPerSlice: 1,
    priceDelta: 1.5,
    isDairyFree: false,
  },
  {
    id: 'vegan-cashew',
    name: 'Cultured Cashew Mozzarella (Dairy-Free)',
    netCarbsPerSlice: 1.5,
    priceDelta: 2,
    isDairyFree: true,
  },
  {
    id: 'no-cheese',
    name: 'Herb Garlic Olive Oil Finish (No Cheese)',
    netCarbsPerSlice: 0,
    priceDelta: 0,
    isDairyFree: true,
  },
];

export const SIZE_OPTIONS: Record<PizzaSizeId, { label: string; inches: string; slices: number; multiplier: number }> = {
  personal: { label: '10" Personal', inches: '10"', slices: 6, multiplier: 1 },
  shareable: { label: '14" Shareable', inches: '14"', slices: 8, multiplier: 1.4 },
};

export const MENU_PIZZAS: PizzaItem[] = [
  {
    id: 'truffle-wild-mushroom',
    name: 'Truffle & Wild Mushroom',
    subtitle: 'White Garlic Bianca',
    description: 'Roasted cremini and shiitake mushrooms, caramelized shallots, whipped ricotta, and fresh thyme.',
    basePrice: 18.5,
    baseToppingNetCarbsPerSlice: 1.5,
    caloriesPerSlice: 165,
    proteinPerSlice: 10,
    defaultCrustId: 'cauliflower',
    defaultCheeseId: 'goat-ricotta',
    ingredients: ['cremini mushrooms', 'shiitake mushrooms', 'shallots', 'thyme', 'garlic'],
    containsNuts: false,
    isDairyFreeDefault: false,
    isChefFavorite: true,
    imagePath: '/src/assets/images/pizza_truffle_mushroom_1796665559591.jpg',
    botanicalMotif: 'mushroom',
  },
  {
    id: 'heirloom-margherita',
    name: 'Heirloom Tomato Margherita',
    subtitle: 'San Marzano & Basil',
    description: 'Zero-sugar crushed San Marzano tomatoes, blistered heirloom cherry tomatoes, mozzarella medallions, and garden basil.',
    basePrice: 16.5,
    baseToppingNetCarbsPerSlice: 1.5,
    caloriesPerSlice: 145,
    proteinPerSlice: 9,
    defaultCrustId: 'cauliflower',
    defaultCheeseId: 'fior-di-latte',
    ingredients: ['san marzano tomato', 'cherry tomatoes', 'basil', 'olive oil'],
    containsNuts: false,
    isDairyFreeDefault: false,
    isChefFavorite: true,
    imagePath: '/src/assets/images/pizza_margherita_herb_1796665560688.jpg',
    botanicalMotif: 'tomato',
  },
  {
    id: 'emerald-pesto-broccolini',
    name: 'Emerald Pesto & Charred Broccolini',
    subtitle: 'Keto Thin Almond Base',
    description: 'House basil pesto, fire-charred baby broccolini, toasted pine nuts, shaved pecorino, and Meyer lemon zest.',
    basePrice: 19.5,
    baseToppingNetCarbsPerSlice: 1.5,
    caloriesPerSlice: 185,
    proteinPerSlice: 11,
    defaultCrustId: 'almond-keto',
    defaultCheeseId: 'fior-di-latte',
    ingredients: ['basil pesto', 'broccolini', 'pine nuts', 'lemon zest', 'pecorino'],
    containsNuts: true,
    isDairyFreeDefault: false,
    isChefFavorite: true,
    imagePath: '/src/assets/images/pizza_pesto_broccolini_1796665560366.jpg',
    botanicalMotif: 'broccolini',
  },
  {
    id: 'mediterranean-artichoke',
    name: 'Mediterranean Artichoke & Olive',
    subtitle: 'Herb Garlic & Feta',
    description: 'Marinated artichoke hearts, Kalamata olives, wilted baby spinach, roasted garlic cloves, and crumbled feta.',
    basePrice: 18.0,
    baseToppingNetCarbsPerSlice: 2.0,
    caloriesPerSlice: 155,
    proteinPerSlice: 9,
    defaultCrustId: 'chia-gf',
    defaultCheeseId: 'fior-di-latte',
    ingredients: ['artichoke hearts', 'kalamata olives', 'spinach', 'roasted garlic', 'feta'],
    containsNuts: false,
    isDairyFreeDefault: false,
    isChefFavorite: false,
    imagePath: '/src/assets/images/pizza_artichoke_olive_1796665561398.jpg',
    botanicalMotif: 'artichoke',
  },
  {
    id: 'blistered-pepper-chevre',
    name: 'Blistered Pepper & Whipped Chevre',
    subtitle: 'Arugula & Cracked Pepper',
    description: 'Fire-blistered sweet peppers, shaved red onion, whipped goat cheese, wild baby arugula, and Tellicherry black pepper.',
    basePrice: 18.5,
    baseToppingNetCarbsPerSlice: 2.0,
    caloriesPerSlice: 160,
    proteinPerSlice: 9,
    defaultCrustId: 'cauliflower',
    defaultCheeseId: 'goat-ricotta',
    ingredients: ['sweet peppers', 'red onion', 'arugula', 'black pepper'],
    containsNuts: false,
    isDairyFreeDefault: false,
    isChefFavorite: true,
    imagePath: '/src/assets/images/pizza_roasted_pepper_goat_1796665561052.jpg',
    botanicalMotif: 'pepper',
  },
  {
    id: 'spinach-confit-bianca',
    name: 'Spinach & Confit Garlic Bianca',
    subtitle: 'Ultra-Low-Carb Keto',
    description: 'Sautéed baby spinach, slow-confit garlic oil, nutmeg ricotta crema, and fresh oregano.',
    basePrice: 17.5,
    baseToppingNetCarbsPerSlice: 1.0,
    caloriesPerSlice: 150,
    proteinPerSlice: 10,
    defaultCrustId: 'almond-keto',
    defaultCheeseId: 'goat-ricotta',
    ingredients: ['baby spinach', 'confit garlic', 'oregano', 'nutmeg'],
    containsNuts: false,
    isDairyFreeDefault: false,
    isChefFavorite: false,
    botanicalMotif: 'spinach',
  },
  {
    id: 'charred-zucchini-thyme',
    name: 'Charred Zucchini & Lemon Thyme',
    subtitle: 'Garden Keto Classic',
    description: 'Thinly shaved charred zucchini ribbons, lemon-infused olive oil, aged mozzarella, and toasted pumpkin seeds.',
    basePrice: 17.5,
    baseToppingNetCarbsPerSlice: 1.0,
    caloriesPerSlice: 140,
    proteinPerSlice: 9,
    defaultCrustId: 'cauliflower',
    defaultCheeseId: 'fior-di-latte',
    ingredients: ['zucchini', 'lemon thyme', 'pumpkin seeds', 'olive oil'],
    containsNuts: false,
    isDairyFreeDefault: false,
    isChefFavorite: true,
    botanicalMotif: 'zucchini',
  },
  {
    id: 'wild-arugula-walnut',
    name: 'Wild Arugula, Gorgonzola & Walnut',
    subtitle: 'Balsamic Reduction',
    description: 'Peppery baby arugula, aged gorgonzola dolce, toasted California walnuts, and sugar-free aged balsamic drizzle.',
    basePrice: 19.0,
    baseToppingNetCarbsPerSlice: 2.0,
    caloriesPerSlice: 180,
    proteinPerSlice: 10,
    defaultCrustId: 'almond-keto',
    defaultCheeseId: 'fior-di-latte',
    ingredients: ['arugula', 'gorgonzola', 'walnuts', 'balsamic'],
    containsNuts: true,
    isDairyFreeDefault: false,
    isChefFavorite: false,
    botanicalMotif: 'arugula',
  },
  {
    id: 'sun-dried-tomato-caper',
    name: 'Sun-Dried Tomato & Caper Verde',
    subtitle: 'Plant-Based & Dairy-Free',
    description: 'Sun-dried tomatoes, Sicilian capers, charred broccolini, roasted garlic oil, and cultured dairy-free mozzarella.',
    basePrice: 18.0,
    baseToppingNetCarbsPerSlice: 2.0,
    caloriesPerSlice: 145,
    proteinPerSlice: 7,
    defaultCrustId: 'chia-gf',
    defaultCheeseId: 'vegan-cashew',
    ingredients: ['sun-dried tomatoes', 'capers', 'broccolini', 'roasted garlic'],
    containsNuts: true,
    isDairyFreeDefault: true,
    isChefFavorite: false,
    botanicalMotif: 'caper',
  },
];

export function calculateConfiguredPizza(
  pizza: PizzaItem,
  crustId: CrustId,
  size: PizzaSizeId,
  cheeseId: CheeseId
): { unitPrice: number; netCarbsPerSlice: number; slices: number; crust: CrustOption; cheese: CheeseOption } {
  const crust = CRUST_OPTIONS.find((c) => c.id === crustId) ?? CRUST_OPTIONS[0];
  const cheese = CHEESE_OPTIONS.find((c) => c.id === cheeseId) ?? CHEESE_OPTIONS[0];
  const sizeConfig = SIZE_OPTIONS[size];
  const unitPrice = Number(((pizza.basePrice + crust.priceDelta + cheese.priceDelta) * sizeConfig.multiplier).toFixed(2));
  const netCarbsPerSlice = Number(
    (pizza.baseToppingNetCarbsPerSlice + crust.netCarbsPerSlice + cheese.netCarbsPerSlice).toFixed(1)
  );
  return {
    unitPrice,
    netCarbsPerSlice,
    slices: sizeConfig.slices,
    crust,
    cheese,
  };
}

export function haversineMiles(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 3958.8;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(1));
}
