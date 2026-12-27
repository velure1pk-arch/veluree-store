import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, Lock, Minus, Plus, Trash2, X } from 'lucide-react';
import {
  CartItem,
  DeliveryMethod,
  OrderRecord,
  ShippingSettings,
} from '../types/store';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  PROMO_CODE,
  VALIDATION_LIMITS,
  computeCheckoutTotals,
  formatCurrency,
  generateOrderNumber,
  generateSafeId,
  validateShippingForm,
} from '../lib/validation';
import { ProductVisual } from './ProductVisual';

type CheckoutStep = 'bag' | 'shipping' | 'payment' | 'confirmed';

interface CartCheckoutDrawerProps {
  open: boolean;
  openToStep?: 'bag' | 'shipping';
  items: CartItem[];
  shippingSettings: ShippingSettings;
  onClose: () => void;
  onUpdateQty: (key: string, quantity: number) => void;
  onRemoveItem: (key: string) => void;
  onClearCart: () => void;
  onPlaceOrder: (orderPayload: {
    orderId: string;
    orderNumber: string;
    shippingFullName: string;
    shippingEmail: string;
    shippingPhone: string;
    shippingAddress: string;
    shippingCity: string;
    shippingPostalCode: string;
    shippingCountry: string;
    deliveryMethod: DeliveryMethod;
    paymentMethod: 'cod';
    cardBrand: '';
    cardLast4: '';
    promoCode: string;
    subtotalCents: number;
    discountCents: number;
    shippingCents: number;
    taxCents: number;
    totalCents: number;
    items: CartItem[];
  }) => Promise<OrderRecord>;
  onViewOrders: () => void;
}

export function CartCheckoutDrawer({
  open,
  openToStep = 'bag',
  items,
  shippingSettings,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onPlaceOrder,
  onViewOrders,
}: CartCheckoutDrawerProps) {
  const { user, signInWithGoogle, authLoading } = useFirebase();
  const [step, setStep] = useState<CheckoutStep>('bag');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState('');
  const [promoMessage, setPromoMessage] = useState<string | null>(null);

  const [shippingFullName, setShippingFullName] = useState('');
  const [shippingEmail, setShippingEmail] = useState('');
  const [shippingPhone, setShippingPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingCity, setShippingCity] = useState('');
  const [shippingPostalCode, setShippingPostalCode] = useState('');
  const [shippingCountry, setShippingCountry] = useState('Pakistan');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('standard');

  const [error, setError] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);

  const currency = shippingSettings.currency;

  useEffect(() => {
    if (user) {
      setShippingFullName((prev) => prev || user.displayName || '');
      setShippingEmail((prev) => prev || user.email || '');
    }
  }, [user]);

  useEffect(() => {
    if (!shippingSettings.expressEnabled && deliveryMethod === 'express') {
      setDeliveryMethod('standard');
    }
  }, [shippingSettings.expressEnabled, deliveryMethod]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  const prevOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    if (!justOpened) return;
    if (openToStep === 'shipping' && items.length > 0) {
      setError(null);
      setConfirmedOrder(null);
      setStep('shipping');
    } else if (step === 'confirmed' && items.length > 0) {
      setStep('bag');
      setConfirmedOrder(null);
    } else if (openToStep === 'bag' && step !== 'confirmed') {
      setStep('bag');
    }
  }, [open, openToStep, items.length, step]);

  if (!open) return null;

  const subtotalCents = items.reduce(
    (sum, item) => sum + item.unitPriceCents * item.quantity,
    0
  );
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

  const {
    discountCents,
    shippingCents,
    taxCents,
    totalCents,
    qualifiesFreeStandard,
    amountToFreeShipping,
    effectiveDelivery,
  } = computeCheckoutTotals(
    subtotalCents,
    appliedPromo,
    deliveryMethod,
    shippingSettings,
    itemCount
  );

  const handleApplyPromo = () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) {
      setAppliedPromo('');
      setPromoMessage(null);
      return;
    }
    if (code === PROMO_CODE) {
      setAppliedPromo(PROMO_CODE);
      setPromoMessage(`10% courtesy discount applied (${PROMO_CODE}).`);
    } else {
      setPromoMessage(`Promo code not recognized. Try ${PROMO_CODE}.`);
    }
  };

  const handleProceedToPayment = () => {
    setError(null);
    const shippingError = validateShippingForm({
      fullName: shippingFullName,
      email: shippingEmail,
      phone: shippingPhone,
      address: shippingAddress,
      city: shippingCity,
      postalCode: shippingPostalCode,
      country: shippingCountry,
    });
    if (shippingError) {
      setError(shippingError);
      return;
    }
    setStep('payment');
  };

  const handleCompleteOrder = async () => {
    setError(null);
    if (!user) {
      setError(
        'Please sign in with Google to save your Veluree order securely and receive tracking updates.'
      );
      return;
    }

    setPlacing(true);
    try {
      const orderId = generateSafeId('ord');
      const orderNumber = generateOrderNumber();
      const created = await onPlaceOrder({
        orderId,
        orderNumber,
        shippingFullName: shippingFullName
          .trim()
          .slice(0, VALIDATION_LIMITS.shippingFullName.max),
        shippingEmail: shippingEmail
          .trim()
          .slice(0, VALIDATION_LIMITS.shippingEmail.max),
        shippingPhone: shippingPhone
          .trim()
          .slice(0, VALIDATION_LIMITS.shippingPhone.max),
        shippingAddress: shippingAddress
          .trim()
          .slice(0, VALIDATION_LIMITS.shippingAddress.max),
        shippingCity: shippingCity
          .trim()
          .slice(0, VALIDATION_LIMITS.shippingCity.max),
        shippingPostalCode: shippingPostalCode
          .trim()
          .slice(0, VALIDATION_LIMITS.shippingPostalCode.max),
        shippingCountry: shippingCountry
          .trim()
          .slice(0, VALIDATION_LIMITS.shippingCountry.max),
        deliveryMethod: effectiveDelivery,
        paymentMethod: 'cod',
        cardBrand: '',
        cardLast4: '',
        promoCode: appliedPromo,
        subtotalCents,
        discountCents,
        shippingCents,
        taxCents,
        totalCents,
        items,
      });

      setAppliedPromo('');
      setPromoInput('');
      setPromoMessage(null);
      setConfirmedOrder(created);
      onClearCart();
      setStep('confirmed');
    } catch {
      setError(
        'Unable to finalize your order right now. Please verify your details and try again.'
      );
    } finally {
      setPlacing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag and checkout"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-lg h-full bg-[var(--color-canvas)] border-l border-[var(--color-hairline)] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-[var(--color-hairline)] bg-white">
          <div className="flex items-center gap-3">
            {(step === 'shipping' || step === 'payment') && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep(step === 'payment' ? 'shipping' : 'bag');
                }}
                aria-label="Go back"
                className="p-1.5 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] transition-colors cursor-pointer"
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <h2 className="font-display text-2xl text-[var(--color-ink)]">
              {step === 'bag' && 'Shopping Bag'}
              {step === 'shipping' && 'Shipping Details'}
              {step === 'payment' && 'Confirm Order'}
              {step === 'confirmed' && 'Order Confirmed'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shopping bag"
            className="w-9 h-9 flex items-center justify-center text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {step !== 'confirmed' && (
          <div className="px-6 py-3 bg-[var(--color-surface)] border-b border-[var(--color-hairline)] flex items-center gap-4 text-xs">
            <span
              className={
                step === 'bag'
                  ? 'font-semibold text-[var(--color-ink)]'
                  : 'text-[var(--color-ink-subtle)]'
              }
            >
              01. Bag
            </span>
            <span aria-hidden="true" className="text-[var(--color-hairline-strong)]">
              /
            </span>
            <span
              className={
                step === 'shipping'
                  ? 'font-semibold text-[var(--color-ink)]'
                  : 'text-[var(--color-ink-subtle)]'
              }
            >
              02. Shipping
            </span>
            <span aria-hidden="true" className="text-[var(--color-hairline-strong)]">
              /
            </span>
            <span
              className={
                step === 'payment'
                  ? 'font-semibold text-[var(--color-ink)]'
                  : 'text-[var(--color-ink-subtle)]'
              }
            >
              03. Payment
            </span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-6">
          {step === 'bag' && (
            <>
              {items.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-16 space-y-4">
                  <p className="font-display text-2xl text-[var(--color-ink)]">
                    Your bag is empty
                  </p>
                  <p className="text-sm text-[var(--color-ink-muted)] max-w-xs">
                    Explore Veluree watches, Pure Leather &amp; Rexin wallets, eyewear, caps, and travel bags to begin your order.
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-6 py-2.5 bg-[var(--color-ink)] text-white text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    Browse Collection
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  {shippingSettings.freeShippingThresholdCents > 0 && (
                    <p className="text-xs text-[var(--color-ink-muted)] border-b border-[var(--color-hairline)] pb-3">
                      {amountToFreeShipping > 0
                        ? `Add ${formatCurrency(amountToFreeShipping, currency)} more for FREE standard delivery.`
                        : 'Your order qualifies for FREE standard delivery.'}
                    </p>
                  )}

                  <div className="divide-y divide-[var(--color-hairline)]">
                    {items.map((item) => (
                      <div key={item.key} className="py-4 flex gap-4">
                        <div className="w-20 h-20 shrink-0 bg-[var(--color-surface)] overflow-hidden">
                          <ProductVisual
                            image={item.image}
                            imagePosition={item.imagePosition}
                            motif={item.motif}
                            alt={item.productName}
                          />
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col justify-between">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <h3 className="text-sm font-semibold text-[var(--color-ink)] truncate">
                                {item.productName}
                              </h3>
                              <p className="text-xs text-[var(--color-ink-subtle)] mt-0.5 truncate">
                                {item.variant}
                              </p>
                            </div>
                            <span className="text-sm font-medium text-[var(--color-ink)] tabular-nums shrink-0">
                              {formatCurrency(item.unitPriceCents * item.quantity, currency)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between pt-3">
                            <div className="inline-flex items-center border border-[var(--color-hairline)] bg-white">
                              <button
                                type="button"
                                onClick={() =>
                                  item.quantity <= 1
                                    ? onRemoveItem(item.key)
                                    : onUpdateQty(item.key, item.quantity - 1)
                                }
                                aria-label={`Decrease quantity for ${item.productName}`}
                                className="w-8 h-8 flex items-center justify-center hover:bg-[var(--color-surface)] cursor-pointer"
                              >
                                <Minus size={12} />
                              </button>
                              <span className="w-8 text-center text-xs font-medium tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateQty(item.key, Math.min(20, item.quantity + 1))
                                }
                                aria-label={`Increase quantity for ${item.productName}`}
                                className="w-8 h-8 flex items-center justify-center hover:bg-[var(--color-surface)] cursor-pointer"
                              >
                                <Plus size={12} />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => onRemoveItem(item.key)}
                              className="inline-flex items-center gap-1 text-xs text-[var(--color-ink-subtle)] hover:text-[#9B2C2C] transition-colors cursor-pointer"
                            >
                              <Trash2 size={13} />
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="border-t border-[var(--color-hairline)] pt-5 space-y-2">
                    <label
                      htmlFor="promo-code"
                      className="block text-xs font-medium text-[var(--color-ink-muted)]"
                    >
                      Promo code
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="promo-code"
                        type="text"
                        value={promoInput}
                        onChange={(e) => setPromoInput(e.target.value)}
                        placeholder={PROMO_CODE}
                        maxLength={VALIDATION_LIMITS.promoCode.max}
                        className="flex-1 px-3 py-2 text-sm bg-white border border-[var(--color-hairline)] text-[var(--color-ink)] uppercase"
                      />
                      <button
                        type="button"
                        onClick={handleApplyPromo}
                        className="px-4 py-2 text-xs font-medium border border-[var(--color-ink)] text-[var(--color-ink)] hover:bg-[var(--color-ink)] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Apply
                      </button>
                    </div>
                    {promoMessage && (
                      <p className="text-xs text-[var(--color-ink-muted)]">{promoMessage}</p>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {step === 'shipping' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1.5">
                    Full name
                  </label>
                  <input
                    type="text"
                    value={shippingFullName}
                    onChange={(e) => setShippingFullName(e.target.value)}
                    maxLength={VALIDATION_LIMITS.shippingFullName.max}
                    placeholder="Alex Morgan"
                    className="w-full px-3 py-2.5 text-sm bg-white border border-[var(--color-hairline)]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1.5">
                      Email address
                    </label>
                    <input
                      type="email"
                      value={shippingEmail}
                      onChange={(e) => setShippingEmail(e.target.value)}
                      maxLength={VALIDATION_LIMITS.shippingEmail.max}
                      placeholder="name@example.com"
                      className="w-full px-3 py-2.5 text-sm bg-white border border-[var(--color-hairline)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1.5">
                      Phone number
                    </label>
                    <input
                      type="tel"
                      value={shippingPhone}
                      onChange={(e) => setShippingPhone(e.target.value)}
                      maxLength={VALIDATION_LIMITS.shippingPhone.max}
                      placeholder="+92 300 1234567"
                      className="w-full px-3 py-2.5 text-sm bg-white border border-[var(--color-hairline)]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1.5">
                    Street address
                  </label>
                  <input
                    type="text"
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    maxLength={VALIDATION_LIMITS.shippingAddress.max}
                    placeholder="House / Street / Sector"
                    className="w-full px-3 py-2.5 text-sm bg-white border border-[var(--color-hairline)]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1.5">
                      City
                    </label>
                    <input
                      type="text"
                      value={shippingCity}
                      onChange={(e) => setShippingCity(e.target.value)}
                      maxLength={VALIDATION_LIMITS.shippingCity.max}
                      placeholder="Lahore"
                      className="w-full px-3 py-2.5 text-sm bg-white border border-[var(--color-hairline)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1.5">
                      Postal code
                    </label>
                    <input
                      type="text"
                      value={shippingPostalCode}
                      onChange={(e) => setShippingPostalCode(e.target.value)}
                      maxLength={VALIDATION_LIMITS.shippingPostalCode.max}
                      placeholder="54000"
                      className="w-full px-3 py-2.5 text-sm bg-white border border-[var(--color-hairline)]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1.5">
                    Country
                  </label>
                  <input
                    type="text"
                    value={shippingCountry}
                    onChange={(e) => setShippingCountry(e.target.value)}
                    maxLength={VALIDATION_LIMITS.shippingCountry.max}
                    className="w-full px-3 py-2.5 text-sm bg-white border border-[var(--color-hairline)]"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--color-hairline)] space-y-2.5">
                <span className="block text-xs font-semibold text-[var(--color-ink)]">
                  Delivery method
                </span>
                <label className="flex items-start justify-between gap-3 p-3.5 bg-white border border-[var(--color-hairline)] cursor-pointer">
                  <div className="flex items-start gap-2.5">
                    <input
                      type="radio"
                      name="deliveryMethod"
                      checked={effectiveDelivery === 'standard'}
                      onChange={() => setDeliveryMethod('standard')}
                      className="mt-0.5 accent-[var(--color-ink)]"
                    />
                    <div>
                      <span className="block text-sm font-medium text-[var(--color-ink)]">
                        Standard Delivery
                      </span>
                      <span className="block text-xs text-[var(--color-ink-subtle)]">
                        3–5 business days
                      </span>
                    </div>
                  </div>
                  <span className="text-sm font-medium tabular-nums text-[var(--color-ink)]">
                    {qualifiesFreeStandard || shippingSettings.standardFeeCents === 0
                      ? 'FREE'
                      : formatCurrency(shippingSettings.standardFeeCents, currency)}
                  </span>
                </label>

                {shippingSettings.expressEnabled && (
                  <label className="flex items-start justify-between gap-3 p-3.5 bg-white border border-[var(--color-hairline)] cursor-pointer">
                    <div className="flex items-start gap-2.5">
                      <input
                        type="radio"
                        name="deliveryMethod"
                        checked={effectiveDelivery === 'express'}
                        onChange={() => setDeliveryMethod('express')}
                        className="mt-0.5 accent-[var(--color-ink)]"
                      />
                      <div>
                        <span className="block text-sm font-medium text-[var(--color-ink)]">
                          Express Courier
                        </span>
                        <span className="block text-xs text-[var(--color-ink-subtle)]">
                          1–2 business days, priority dispatch
                        </span>
                      </div>
                    </div>
                    <span className="text-sm font-medium tabular-nums text-[var(--color-ink)]">
                      {shippingSettings.expressFeeCents === 0
                        ? 'FREE'
                        : formatCurrency(shippingSettings.expressFeeCents, currency)}
                    </span>
                  </label>
                )}
              </div>

              {error && (
                <p role="alert" className="text-xs text-[#9B2C2C]">
                  {error}
                </p>
              )}
            </div>
          )}

          {step === 'payment' && (
            <div className="space-y-6">
              {!user && (
                <div className="p-4 bg-[var(--color-surface)] border border-[var(--color-hairline)] space-y-3">
                  <p className="text-sm font-medium text-[var(--color-ink)]">
                    Sign in to place your Veluree order
                  </p>
                  <p className="text-xs text-[var(--color-ink-muted)] leading-relaxed">
                    Your receipt, delivery notifications, and tracking updates are secured privately to your verified Google account.
                  </p>
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    disabled={authLoading}
                    className="w-full py-2.5 px-4 bg-[var(--color-ink)] text-white text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    {authLoading ? 'Signing in...' : 'Continue with Google'}
                  </button>
                </div>
              )}

              <div className="space-y-3">
                <span className="block text-xs font-semibold text-[var(--color-ink)]">
                  Payment method
                </span>

                <div className="p-4 bg-white border border-[var(--color-ink)] space-y-1.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-[var(--color-ink)]">
                      Cash on Delivery (COD)
                    </span>
                    <span className="text-xs text-[#2B593F] font-medium">Active</span>
                  </div>
                  <p className="text-xs text-[var(--color-ink-muted)] leading-relaxed">
                    Pay <span className="font-medium text-[var(--color-ink)] tabular-nums">{formatCurrency(totalCents, currency)}</span> directly to our courier upon arrival. Orders are verified by phone prior to dispatch.
                  </p>
                </div>

                <div className="p-4 bg-[var(--color-surface)] border border-[var(--color-hairline)] flex items-center justify-between gap-3 opacity-75">
                  <div>
                    <p className="text-sm font-medium text-[var(--color-ink-muted)]">
                      Online Card Payments
                    </p>
                    <p className="text-xs text-[var(--color-ink-subtle)] mt-0.5">
                      Online card payments coming soon. Please use Cash on Delivery for this order.
                    </p>
                  </div>
                  <Lock size={14} className="text-[var(--color-ink-subtle)] shrink-0" />
                </div>
              </div>

              <div className="border-t border-[var(--color-hairline)] pt-4 space-y-1.5 text-xs text-[var(--color-ink-muted)]">
                <p className="font-medium text-[var(--color-ink)]">Delivering to</p>
                <p>
                  {shippingFullName} · {shippingPhone}
                </p>
                <p>
                  {shippingAddress}, {shippingCity} {shippingPostalCode},{' '}
                  {shippingCountry}
                </p>
                <p className="pt-1">
                  Method:{' '}
                  {effectiveDelivery === 'express'
                    ? 'Express Courier'
                    : 'Standard Delivery'}
                </p>
                <p className="pt-2 border-t border-[var(--color-hairline)] text-[var(--color-ink-subtle)] leading-relaxed">
                  7-Day Return Policy (unused condition within 7 days of delivery). 1-Year Warranty (First-Copy Watches Only) — other categories do not include warranty.
                </p>
              </div>

              {error && (
                <p role="alert" className="text-xs text-[#9B2C2C]">
                  {error}
                </p>
              )}
            </div>
          )}

          {step === 'confirmed' && confirmedOrder && (
            <div className="py-6 space-y-6">
              <div className="space-y-3">
                <CheckCircle2 size={32} className="text-[#2B593F]" strokeWidth={1.6} />
                <h3 className="font-display text-3xl text-[var(--color-ink)]">
                  Thank you for your Veluree order
                </h3>
                <p className="text-xs tracking-[0.14em] uppercase text-[var(--color-bronze)] font-medium">
                  Thank you for shopping with Veluree — We Value Our Customers.
                </p>
                <p className="text-sm text-[var(--color-ink-muted)] leading-relaxed">
                  Order{' '}
                  <span className="font-mono font-medium text-[var(--color-ink)]">
                    {confirmedOrder.orderNumber}
                  </span>{' '}
                  is confirmed. We will notify you in your alerts bell as soon as it is packed and shipped.
                </p>
              </div>

              <div className="border-t border-b border-[var(--color-hairline)] py-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-[var(--color-ink-muted)]">Status</span>
                  <span className="font-medium text-[var(--color-ink)]">Confirmed</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-ink-muted)]">Payment</span>
                  <span className="text-[var(--color-ink)]">Cash on Delivery</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-ink-muted)]">Subtotal</span>
                  <span className="tabular-nums text-[var(--color-ink)]">
                    {formatCurrency(confirmedOrder.subtotalCents, currency)}
                  </span>
                </div>
                {confirmedOrder.discountCents > 0 && (
                  <div className="flex justify-between text-[#2B593F]">
                    <span>Discount ({confirmedOrder.promoCode || PROMO_CODE})</span>
                    <span className="tabular-nums">
                      −{formatCurrency(confirmedOrder.discountCents, currency)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[var(--color-ink-muted)]">Delivery Fee</span>
                  <span className="tabular-nums text-[var(--color-ink)]">
                    {confirmedOrder.shippingCents === 0
                      ? 'FREE'
                      : formatCurrency(confirmedOrder.shippingCents, currency)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[var(--color-hairline)] font-semibold text-[var(--color-ink)]">
                  <span>Final Total</span>
                  <span className="tabular-nums">
                    {formatCurrency(confirmedOrder.totalCents, currency)}
                  </span>
                </div>
                <p className="pt-2 text-xs text-[var(--color-ink-subtle)] leading-relaxed">
                  7-Day Return Policy (unused condition within 7 days of delivery). 1-Year Warranty (First-Copy Watches Only).
                </p>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onViewOrders();
                  }}
                  className="w-full py-3 bg-[var(--color-ink)] text-white text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer"
                >
                  View Order Receipt
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-3 border border-[var(--color-hairline)] bg-white text-[var(--color-ink)] text-sm font-medium hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
                >
                  Continue Shopping
                </button>
              </div>
            </div>
          )}
        </div>

        {step !== 'confirmed' && items.length > 0 && (
          <div className="px-6 py-5 border-t border-[var(--color-hairline)] bg-white space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[var(--color-ink-muted)]">
                <span>Subtotal</span>
                <span className="tabular-nums">
                  {formatCurrency(subtotalCents, currency)}
                </span>
              </div>
              {discountCents > 0 && (
                <div className="flex justify-between text-[#2B593F]">
                  <span>Promo Discount ({PROMO_CODE})</span>
                  <span className="tabular-nums">
                    −{formatCurrency(discountCents, currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[var(--color-ink-muted)]">
                <span>Delivery Fee</span>
                <span className="tabular-nums font-medium">
                  {shippingCents === 0
                    ? 'FREE'
                    : formatCurrency(shippingCents, currency)}
                </span>
              </div>
              <div className="flex justify-between font-semibold text-[var(--color-ink)] pt-2 border-t border-[var(--color-hairline)]">
                <span>Final Total</span>
                <span className="tabular-nums">
                  {formatCurrency(totalCents, currency)}
                </span>
              </div>
            </div>

            {step === 'bag' && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep('shipping');
                }}
                className="w-full py-3 bg-[var(--color-ink)] text-white text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer"
              >
                Proceed to Checkout
              </button>
            )}
            {step === 'shipping' && (
              <button
                type="button"
                onClick={handleProceedToPayment}
                className="w-full py-3 bg-[var(--color-ink)] text-white text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer"
              >
                Continue to Order Summary
              </button>
            )}
            {step === 'payment' && (
              <button
                type="button"
                onClick={() => void handleCompleteOrder()}
                disabled={placing || !user}
                className="w-full py-3 bg-[var(--color-ink)] text-white text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer inline-flex items-center justify-center gap-2"
              >
                {placing
                  ? 'Confirming Order...'
                  : `Place COD Order — ${formatCurrency(totalCents, currency)}`}
              </button>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
