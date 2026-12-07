import { useState } from 'react';
import { CheckCircle2, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { STORE_LOCATION } from '../data/menu';
import { isValidPhoneNumber } from '../lib/firebase';
import type { CartItem, CustomerProfile, FulfillmentType, OrderRecord, SavedLocation } from '../types';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  cart: CartItem[];
  profile: CustomerProfile;
  location: SavedLocation | null;
  fulfillmentType: FulfillmentType;
  lastConfirmedOrder: OrderRecord | null;
  onUpdateQuantity: (cartItemId: string, delta: number) => void;
  onRemoveItem: (cartItemId: string) => void;
  onFulfillmentChange: (mode: FulfillmentType) => void;
  onPhoneUpdate: (phone: string) => void;
  onPlaceOrder: () => Promise<OrderRecord>;
  onGoToLocation: () => void;
}

export function CartDrawer({
  open,
  onClose,
  cart,
  profile,
  location,
  fulfillmentType,
  lastConfirmedOrder,
  onUpdateQuantity,
  onRemoveItem,
  onFulfillmentChange,
  onPhoneUpdate,
  onPlaceOrder,
  onGoToLocation,
}: CartDrawerProps) {
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  if (!open) return null;

  const subtotal = Number(
    cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0).toFixed(2)
  );
  const qualifiesFreeDelivery = subtotal >= STORE_LOCATION.freeDeliveryThreshold;
  const deliveryFee =
    fulfillmentType === 'delivery' && cart.length > 0 && !qualifiesFreeDelivery
      ? STORE_LOCATION.deliveryFee
      : 0;
  const total = Number((subtotal + deliveryFee).toFixed(2));
  const avgNetCarbs =
    cart.length > 0
      ? Number(
          (
            cart.reduce((sum, i) => sum + i.netCarbsPerSlice * i.quantity, 0) /
            cart.reduce((sum, i) => sum + i.quantity, 0)
          ).toFixed(1)
        )
      : 0;

  const handleConfirm = async () => {
    setCheckoutError(null);
    if (!isValidPhoneNumber(profile.phoneNumber)) {
      setCheckoutError('Please enter a 10-digit phone number below for your customer ID.');
      return;
    }
    if (fulfillmentType === 'delivery' && (!location || !location.deliveryEligible)) {
      setCheckoutError('Enter an eligible street address within 8 miles or switch to Pickup.');
      return;
    }

    setSubmitting(true);
    try {
      await onPlaceOrder();
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1B211D]/45 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Order Bag"
    >
      <div className="w-full max-w-md bg-[#F6F5F1] h-full border-l border-[#DDD9CE] flex flex-col">
        <div className="px-6 py-5 bg-white border-b border-[#DDD9CE] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#245C3B]" />
            <h2 className="font-display text-xl font-semibold text-[#1B211D]">Your Order Bag</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bag"
            className="p-2 text-[#556059] hover:text-[#1B211D] rounded-lg hover:bg-[#ECEAE3] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {lastConfirmedOrder && cart.length === 0 && (
            <div className="bg-white border border-[#245C3B] rounded-xl p-5">
              <div className="flex items-center gap-2 text-[#245C3B] font-semibold text-sm mb-2">
                <CheckCircle2 className="w-5 h-5" />
                Order #{lastConfirmedOrder.orderId.slice(-6).toUpperCase()} Confirmed
              </div>
              <p className="text-xs text-[#556059] leading-relaxed">
                {lastConfirmedOrder.fulfillmentType === 'delivery'
                  ? `Delivering to ${lastConfirmedOrder.deliveryAddress}`
                  : `Store Pickup ready in ~${STORE_LOCATION.pickupPrepMinutes} minutes at ${STORE_LOCATION.address}`}
              </p>
              <p className="text-xs font-mono tabular-nums text-[#1B211D] mt-2">
                Total charged: ${lastConfirmedOrder.total.toFixed(2)} · Saved to Order History
              </p>
            </div>
          )}

          {cart.length === 0 ? (
            <div className="bg-white border border-[#DDD9CE] rounded-xl p-8 text-center">
              <p className="text-sm font-medium text-[#1B211D]">Your bag is empty</p>
              <p className="text-xs text-[#556059] mt-1.5 leading-relaxed">
                Add a keto or gluten-free pie from the menu, reorder a past favorite, or ask our voice host.
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {cart.map((item) => (
                  <div
                    key={item.cartItemId}
                    className="bg-white border border-[#DDD9CE] rounded-xl p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-[#1B211D]">{item.pizzaName}</h3>
                        <p className="text-xs text-[#556059] mt-0.5">
                          {item.crustName} · {item.size} · {item.cheeseName}
                        </p>
                        {item.specialInstructions && (
                          <p className="text-xs text-[#245C3B] mt-1">
                            Note: {item.specialInstructions}
                          </p>
                        )}
                      </div>
                      <span className="text-sm font-mono tabular-nums font-medium text-[#1B211D]">
                        ${(item.unitPrice * item.quantity).toFixed(2)}
                      </span>
                    </div>

                    <div className="mt-3 pt-3 border-t border-[#ECEAE3] flex items-center justify-between">
                      <span className="text-xs font-mono tabular-nums text-[#556059]">
                        {item.netCarbsPerSlice}g net / slice
                      </span>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center border border-[#DDD9CE] rounded-lg bg-[#F6F5F1]">
                          <button
                            type="button"
                            aria-label="Decrease quantity"
                            onClick={() => onUpdateQuantity(item.cartItemId, -1)}
                            className="p-1.5 text-[#1B211D] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2.5 text-xs font-mono tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label="Increase quantity"
                            onClick={() => onUpdateQuantity(item.cartItemId, 1)}
                            className="p-1.5 text-[#1B211D] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          aria-label="Remove item"
                          onClick={() => onRemoveItem(item.cartItemId)}
                          className="p-1.5 text-[#556059] hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Fulfillment & Customer Identification Check */}
              <div className="bg-white border border-[#DDD9CE] rounded-xl p-4 space-y-4">
                <div>
                  <p className="text-xs font-medium text-[#556059] mb-2">Fulfillment</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={location ? !location.deliveryEligible : true}
                      onClick={() => onFulfillmentChange('delivery')}
                      className={`py-2 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        fulfillmentType === 'delivery'
                          ? 'border-[#245C3B] bg-[#E6EFE9]/70 text-[#1B211D]'
                          : 'border-[#DDD9CE] text-[#556059]'
                      }`}
                    >
                      Delivery
                    </button>
                    <button
                      type="button"
                      onClick={() => onFulfillmentChange('pickup')}
                      className={`py-2 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        fulfillmentType === 'pickup'
                          ? 'border-[#245C3B] bg-[#E6EFE9]/70 text-[#1B211D]'
                          : 'border-[#DDD9CE] text-[#556059]'
                      }`}
                    >
                      Kitchen Pickup
                    </button>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-[#556059]">
                    <span className="truncate max-w-[230px]">
                      {fulfillmentType === 'delivery'
                        ? location?.formattedAddress || 'No delivery address set'
                        : STORE_LOCATION.address}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onGoToLocation();
                      }}
                      className="text-[#245C3B] font-medium hover:underline shrink-0 cursor-pointer"
                    >
                      Change
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="checkout-phone" className="block text-xs font-medium text-[#556059] mb-1">
                    Customer Phone Number (Required ID)
                  </label>
                  <input
                    id="checkout-phone"
                    type="tel"
                    value={profile.phoneNumber}
                    onChange={(e) => onPhoneUpdate(e.target.value)}
                    placeholder="(415) 555-0148"
                    className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-[#F6F5F1] border border-[#DDD9CE] rounded-lg text-[#1B211D] focus:outline-none focus:border-[#245C3B]"
                  />
                </div>
              </div>
            </>
          )}
        </div>

        {cart.length > 0 && (
          <div className="p-6 bg-white border-t border-[#DDD9CE] space-y-3">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#556059]">
                <span>Average Net Carbs / Slice</span>
                <span className="font-mono tabular-nums text-[#245C3B]">{avgNetCarbs}g</span>
              </div>
              <div className="flex justify-between text-[#556059]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums text-[#1B211D]">${subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-[#556059]">
                <span>
                  {fulfillmentType === 'delivery'
                    ? qualifiesFreeDelivery
                      ? 'Delivery (Free over $35)'
                      : 'Delivery Fee'
                    : 'Kitchen Pickup'}
                </span>
                <span className="font-mono tabular-nums text-[#1B211D]">
                  {deliveryFee > 0 ? `$${deliveryFee.toFixed(2)}` : 'Free'}
                </span>
              </div>
              <div className="flex justify-between font-semibold text-base pt-2 border-t border-[#ECEAE3]">
                <span>Total</span>
                <span className="font-mono tabular-nums">${total.toFixed(2)}</span>
              </div>
            </div>

            {checkoutError && <p className="text-xs text-red-700">{checkoutError}</p>}

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleConfirm()}
              className="w-full py-3 px-4 text-sm font-medium bg-[#245C3B] text-white rounded-lg hover:bg-[#1B462D] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'Confirming Order...' : 'Confirm & Place Order'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
