export type CrustId = 'cauliflower' | 'almond-keto' | 'chia-gf';
export type PizzaSizeId = 'personal' | 'shareable';
export type CheeseId = 'fior-di-latte' | 'goat-ricotta' | 'vegan-cashew' | 'no-cheese';
export type FulfillmentType = 'delivery' | 'pickup';

export interface CrustOption {
  id: CrustId;
  name: string;
  shortName: string;
  description: string;
  netCarbsPerSlice: number;
  priceDelta: number;
  isKeto: boolean;
  isGlutenFree: boolean;
  isNutFree: boolean;
  isDairyFree: boolean;
}

export interface CheeseOption {
  id: CheeseId;
  name: string;
  netCarbsPerSlice: number;
  priceDelta: number;
  isDairyFree: boolean;
}

export interface PizzaItem {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  basePrice: number;
  baseToppingNetCarbsPerSlice: number;
  caloriesPerSlice: number;
  proteinPerSlice: number;
  defaultCrustId: CrustId;
  defaultCheeseId: CheeseId;
  ingredients: string[];
  containsNuts: boolean;
  isDairyFreeDefault: boolean;
  isChefFavorite: boolean;
  imagePath?: string;
  botanicalMotif: 'mushroom' | 'tomato' | 'broccolini' | 'artichoke' | 'pepper' | 'spinach' | 'zucchini' | 'arugula' | 'caper';
}

export interface CartItem {
  cartItemId: string;
  pizzaId: string;
  pizzaName: string;
  crustId: CrustId;
  crustName: string;
  size: PizzaSizeId;
  cheeseId: CheeseId;
  cheeseName: string;
  quantity: number;
  unitPrice: number;
  netCarbsPerSlice: number;
  slices: number;
  specialInstructions?: string;
}

export interface DietaryPreferences {
  ketoStrict: boolean;
  maxNetCarbsPerSlice: number;
  glutenFreeRequired: boolean;
  dairyFree: boolean;
  nutFree: boolean;
  extraCrispy: boolean;
  defaultCrustId: CrustId;
  excludedIngredients: string[];
}

export interface SavedLocation {
  formattedAddress: string;
  lat: number;
  lng: number;
  distanceMiles: number;
  deliveryEligible: boolean;
  estimatedMinutes: number;
  fulfillmentType: FulfillmentType;
}

export interface CustomerProfile {
  uid?: string;
  displayName: string;
  phoneNumber: string;
  dietaryPreferences: DietaryPreferences;
  savedLocation: SavedLocation | null;
}

export interface OrderRecord {
  orderId: string;
  customerUid?: string;
  customerPhone: string;
  fulfillmentType: FulfillmentType;
  deliveryAddress: string;
  items: CartItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  totalNetCarbsPerServing: number;
  status: 'confirmed' | 'preparing' | 'ready' | 'delivered';
  isFavorite: boolean;
  createdAtIso: string;
}

export interface VoiceTranscriptEntry {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  timestamp: number;
}
