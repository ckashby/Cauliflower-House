import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { CartItem, CustomerProfile, OrderRecord } from '../types';
import { STORE_LOCATION } from '../data/menu';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function normalizePhoneNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length >= 10 && digits.length <= 15) return `+${digits}`;
  return digits.slice(0, 15);
}

export function isValidPhoneNumber(raw: string): boolean {
  const normalized = normalizePhoneNumber(raw);
  return /^\+?[0-9]{10,15}$/.test(normalized);
}

export function formatPhoneDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  const ten = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  if (ten.length === 10) {
    return `(${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}`;
  }
  return raw;
}

export async function signInWithGooglePopup() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutAccount() {
  return signOut(auth);
}

export async function fetchCustomerProfile(uid: string): Promise<CustomerProfile | null> {
  const path = `customers/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'customers', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: String(data.uid || uid),
      displayName: String(data.displayName || 'Guest'),
      phoneNumber: String(data.phoneNumber || ''),
      dietaryPreferences: {
        ketoStrict: Boolean(data.ketoStrict),
        maxNetCarbsPerSlice: Number(data.maxNetCarbsPerSlice ?? 6),
        glutenFreeRequired: Boolean(data.glutenFreeRequired ?? true),
        dairyFree: Boolean(data.dairyFree),
        nutFree: Boolean(data.nutFree),
        extraCrispy: Boolean(data.extraCrispy),
        defaultCrustId:
          data.defaultCrustId === 'almond-keto' || data.defaultCrustId === 'chia-gf'
            ? data.defaultCrustId
            : 'cauliflower',
        excludedIngredients: Array.isArray(data.excludedIngredients)
          ? data.excludedIngredients.map(String).slice(0, 12)
          : [],
      },
      savedLocation:
        data.savedAddress && typeof data.savedLat === 'number' && typeof data.savedLng === 'number'
          ? {
              formattedAddress: String(data.savedAddress),
              lat: Number(data.savedLat),
              lng: Number(data.savedLng),
              distanceMiles: Number(data.distanceMiles ?? 0),
              deliveryEligible: Boolean(data.deliveryEligible),
              estimatedMinutes:
                data.fulfillmentType === 'delivery'
                  ? Math.max(20, Math.round(18 + Number(data.distanceMiles ?? 2) * 2.5))
                  : STORE_LOCATION.pickupPrepMinutes,
              fulfillmentType: data.fulfillmentType === 'delivery' ? 'delivery' : 'pickup',
            }
          : null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCustomerProfile(uid: string, profile: CustomerProfile): Promise<void> {
  const path = `customers/${uid}`;
  const normalizedPhone = normalizePhoneNumber(profile.phoneNumber);
  if (!/^\+?[0-9]{10,15}$/.test(normalizedPhone)) {
    throw new Error('Please enter a valid 10-digit phone number before syncing your profile.');
  }

  const ref = doc(db, 'customers', uid);
  try {
    const existing = await getDoc(ref);
    const sanitizedExcluded = profile.dietaryPreferences.excludedIngredients
      .map((s) => s.trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 12);

    const payload: Record<string, unknown> = {
      uid: uid.slice(0, 128),
      displayName: (profile.displayName.trim() || 'Guest').slice(0, 100),
      phoneNumber: normalizedPhone.slice(0, 20),
      ketoStrict: Boolean(profile.dietaryPreferences.ketoStrict),
      maxNetCarbsPerSlice: Math.min(30, Math.max(1, Number(profile.dietaryPreferences.maxNetCarbsPerSlice || 6))),
      glutenFreeRequired: Boolean(profile.dietaryPreferences.glutenFreeRequired),
      dairyFree: Boolean(profile.dietaryPreferences.dairyFree),
      nutFree: Boolean(profile.dietaryPreferences.nutFree),
      extraCrispy: Boolean(profile.dietaryPreferences.extraCrispy),
      defaultCrustId: profile.dietaryPreferences.defaultCrustId,
      excludedIngredients: sanitizedExcluded,
      savedAddress: (profile.savedLocation?.formattedAddress || '').slice(0, 250),
      savedLat: Number(profile.savedLocation?.lat ?? STORE_LOCATION.lat),
      savedLng: Number(profile.savedLocation?.lng ?? STORE_LOCATION.lng),
      distanceMiles: Number(profile.savedLocation?.distanceMiles ?? 0),
      deliveryEligible: Boolean(profile.savedLocation?.deliveryEligible ?? false),
      fulfillmentType: profile.savedLocation?.fulfillmentType === 'delivery' ? 'delivery' : 'pickup',
      updatedAt: serverTimestamp(),
    };

    if (!existing.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchCustomerOrders(uid: string): Promise<OrderRecord[]> {
  const path = `customers/${uid}/orders`;
  try {
    const q = query(collection(db, 'customers', uid, 'orders'), orderBy('createdAt', 'desc'), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const rawItems = Array.isArray(data.itemSummaries) ? data.itemSummaries : [];
      const items: CartItem[] = rawItems.map((entry: Record<string, unknown>, idx: number) => ({
        cartItemId: String(entry.cartItemId || `${d.id}-${idx}`),
        pizzaId: String(entry.pizzaId || ''),
        pizzaName: String(entry.pizzaName || 'Custom Pizza'),
        crustId:
          entry.crustId === 'almond-keto' || entry.crustId === 'chia-gf'
            ? entry.crustId
            : 'cauliflower',
        crustName: String(entry.crustName || 'Cauliflower Herb'),
        size: entry.size === 'shareable' ? 'shareable' : 'personal',
        cheeseId:
          entry.cheeseId === 'goat-ricotta' ||
          entry.cheeseId === 'vegan-cashew' ||
          entry.cheeseId === 'no-cheese'
            ? entry.cheeseId
            : 'fior-di-latte',
        cheeseName: String(entry.cheeseName || 'Fresh Fior di Latte Mozzarella'),
        quantity: Number(entry.quantity ?? 1),
        unitPrice: Number(entry.unitPrice ?? 18),
        netCarbsPerSlice: Number(entry.netCarbsPerSlice ?? 4.5),
        slices: Number(entry.slices ?? 6),
        specialInstructions: entry.specialInstructions ? String(entry.specialInstructions) : undefined,
      }));
      return {
        orderId: String(data.orderId || d.id),
        customerUid: String(data.customerUid || uid),
        customerPhone: String(data.customerPhone || ''),
        fulfillmentType: data.fulfillmentType === 'delivery' ? 'delivery' : 'pickup',
        deliveryAddress: String(data.deliveryAddress || STORE_LOCATION.address),
        items,
        subtotal: Number(data.subtotal ?? 0),
        deliveryFee: Number(data.deliveryFee ?? 0),
        total: Number(data.total ?? 0),
        totalNetCarbsPerServing: Number(data.totalNetCarbsPerServing ?? 0),
        status:
          data.status === 'preparing' || data.status === 'ready' || data.status === 'delivered'
            ? data.status
            : 'confirmed',
        isFavorite: Boolean(data.isFavorite),
        createdAtIso: String(data.createdAtIso || new Date().toISOString()),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCustomerOrder(uid: string, order: OrderRecord): Promise<void> {
  const path = `customers/${uid}/orders/${order.orderId}`;
  const normalizedPhone = normalizePhoneNumber(order.customerPhone);
  try {
    const boundedItems = order.items.slice(0, 20).map((item) => ({
      cartItemId: item.cartItemId.slice(0, 64),
      pizzaId: item.pizzaId.slice(0, 64),
      pizzaName: item.pizzaName.slice(0, 80),
      crustId: item.crustId,
      crustName: item.crustName.slice(0, 60),
      size: item.size,
      cheeseId: item.cheeseId,
      cheeseName: item.cheeseName.slice(0, 60),
      quantity: Math.min(20, Math.max(1, Math.round(item.quantity))),
      unitPrice: Number(item.unitPrice.toFixed(2)),
      netCarbsPerSlice: Number(item.netCarbsPerSlice.toFixed(1)),
      slices: item.slices,
      specialInstructions: (item.specialInstructions || '').slice(0, 120),
    }));

    await setDoc(doc(db, 'customers', uid, 'orders', order.orderId), {
      orderId: order.orderId.slice(0, 64),
      customerUid: uid.slice(0, 128),
      customerPhone: normalizedPhone.slice(0, 20),
      fulfillmentType: order.fulfillmentType,
      deliveryAddress: order.deliveryAddress.slice(0, 250),
      itemSummaries: boundedItems,
      subtotal: Number(order.subtotal.toFixed(2)),
      deliveryFee: Number(order.deliveryFee.toFixed(2)),
      total: Number(order.total.toFixed(2)),
      totalNetCarbsPerServing: Number(order.totalNetCarbsPerServing.toFixed(1)),
      status: 'confirmed',
      isFavorite: Boolean(order.isFavorite),
      createdAtIso: order.createdAtIso.slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleOrderFavorite(uid: string, orderId: string, isFavorite: boolean): Promise<void> {
  const path = `customers/${uid}/orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'customers', uid, 'orders', orderId), {
      isFavorite: Boolean(isFavorite),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
