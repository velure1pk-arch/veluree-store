import { useState } from 'react';
import { Truck, MessageCircle } from 'lucide-react';
import { CurrencyCode, OrderRecord } from '../types/store';
import { useFirebase } from '../contexts/FirebaseContext';
import { formatCurrency, formatShortDate } from '../lib/validation';

interface OrdersPanelProps {
  orders: OrderRecord[];
  currency: CurrencyCode;
  loading: boolean;
  error: string | null;
  onCancelOrder: (order: OrderRecord) => Promise<void>;
  onDeliverOrder?: (order: OrderRecord) => Promise<void>;
}

const STATUS_LABELS: Record<OrderRecord['status'], string> = {
  confirmed: 'Confirmed',
  packed: 'Packed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

function getWhatsAppNotifyUrl(order: OrderRecord): string | null {
  const rawPhone = (order.shippingPhone || '').replace(/\D/g, '');
  if (!rawPhone) return null;

  let phone = rawPhone;
  if (phone.startsWith('0')) {
    phone = '92' + phone.slice(1);
  } else if (phone.startsWith('3') && phone.length === 10) {
    phone = '92' + phone;
  }

  const statusText = STATUS_LABELS[order.status] || order.status;
  const trackingLine = order.trackingNumber
  ? '\nTracking Number: ' + order.trackingNumber
    : '';

  const message =
   'Assalam-o-Alaikum ' + order.shippingFullName + '!\n' +
    'Aap ke Veluree order ' + order.orderNumber + ' ka status update ho gaya hai: ' + statusText + '' +
    trackingLine + '\n\n' +
    'Kisi bhi sawal ke liye isi chat par reply karein.\n' +
    'Shukriya - Veluree (We Value Our Customers)';

  return 'https://wa.me/' + phone + '?text=' + encodeURIComponent(message);
}

export function OrdersPanel({
  orders,
  currency,
  loading,
  error,
  onCancelOrder,
  onDeliverOrder,
}: OrdersPanelProps) {
  const { user, signInWithGoogle, logOut, authLoading } = useFirebase();
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [deliveringId, setDeliveringId] = useState<string | null>(null);
  const isAdmin = user?.email?.toLowerCase() === 'velure1.pk@gmail.com';

  const handleDeliver = async (order: OrderRecord) => {
    if (!onDeliverOrder) return;
    setDeliveringId(order.id);
    try {
      await onDeliverOrder(order);
    } finally {
      setDeliveringId(null);
    }
  };

  const handleCancel = async (order: OrderRecord) => {
    setCancellingId(order.id);
    try {
      await onCancelOrder(order);
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--color-hairline)] pb-6">
        <div>
          <p className="text-xs text-[var(--color-ink-subtle)] tracking-wide mb-2">
            Veluree Account &amp; Receipts
          </p>
          <h2 className="font-display text-4xl text-[var(--color-ink)]">Order History</h2>
        </div>
        {user && (
          <div className="flex items-center gap-4 text-xs text-[var(--color-ink-muted)]">
            <span className="truncate max-w-[220px]">{user.email}</span>
            <button
              type="button"
              onClick={() => void logOut()}
              className="underline underline-offset-4 hover:text-[var(--color-ink)] transition-colors cursor-pointer whitespace-nowrap"
            >
              Sign out
            </button>
          </div>
        )}
      </div>

      {!user ? (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] p-8 md:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-lg">
            <h3 className="text-base font-semibold text-[var(--color-ink)]">
              Access your private Veluree order receipts
            </h3>
            <p className="text-sm text-[var(--color-ink-muted)] leading-relaxed">
              Sign in with Google to view past orders, delivery status, courier tracking numbers, and manage confirmed shipments.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            disabled={authLoading}
            className="px-6 py-3 bg-[var(--color-ink)] text-white text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
          >
            {authLoading ? 'Signing in...' : 'Sign in with Google'}
          </button>
        </div>
      ) : loading ? (
        <div className="py-12 text-center text-sm text-[var(--color-ink-muted)]">
          Loading your orders...
        </div>
      ) : error ? (
        <div className="p-6 border border-[var(--color-hairline)] text-sm text-[#9B2C2C]">
          {error}
        </div>
      ) : orders.length === 0 ? (
        <div className="py-12 px-6 border border-[var(--color-hairline)] bg-white text-center">
          <p className="text-sm font-medium text-[var(--color-ink)] mb-1">
            No orders placed yet
          </p>
          <p className="text-sm text-[var(--color-ink-muted)]">
            Completed Veluree checkouts will appear here with itemized receipts and live tracking.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--color-hairline)] border-t border-b border-[var(--color-hairline)]">
          {orders.map((order) => {
            const waUrl = isAdmin ? getWhatsAppNotifyUrl(order) : null;
            return (
              <article key={order.id} className="py-7 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-ink-subtle)]">
                      <span className="font-mono font-medium text-[var(--color-ink)]">
                        {order.orderNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatShortDate(order.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-[var(--color-ink)]">
                        {STATUS_LABELS[order.status] || order.status}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--color-ink-muted)]">
                      Shipping to {order.shippingFullName}, {order.shippingCity},{' '}
                      {order.shippingCountry}
                    </p>
                    {order.trackingNumber && (
                      <p className="inline-flex items-center gap-1.5 text-xs text-[var(--color-bronze)] font-mono pt-0.5">
                        <Truck size={13} />
                        Tracking: {order.trackingNumber}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <span className="text-base font-semibold text-[var(--color-ink)] tabular-nums">
                      {formatCurrency(order.totalCents, currency)}
                    </span>
                    {order.status === 'confirmed' && (
                      <button
                        type="button"
                        onClick={() => void handleCancel(order)}
                        disabled={cancellingId === order.id}
                        className="text-xs text-[var(--color-ink-subtle)] hover:text-[#9B2C2C] underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {cancellingId === order.id ? 'Cancelling...' : 'Cancel order'}
                      </button>
                    )}
                    {isAdmin &&
                      order.status !== 'delivered' &&
                      order.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => void handleDeliver(order)}
                          disabled={deliveringId === order.id}
                          className="text-xs text-emerald-700 hover:text-emerald-900 underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {deliveringId === order.id
                            ? 'Updating...'
                            : 'Mark as Delivered'}
                        </button>
                      )}
                    {isAdmin && waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#25D366] text-white text-xs font-medium hover:opacity-90 transition-opacity whitespace-nowrap"
                      >
                        <MessageCircle size={13} />
                        Notify on WhatsApp
                      </a>
                    )}
                  </div>
                </div>

                <div className="bg-[var(--color-surface)] p-4 space-y-2 text-sm">
                  {order.items && order.items.length > 0 && (
                    <div className="space-y-1.5 pb-2 border-b border-[var(--color-hairline)]">
                      {order.items.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-4 text-xs"
                        >
                          <span className="text-[var(--color-ink)]">
                            {item.productName}{' '}
                            <span className="text-[var(--color-ink-subtle)]">
                              ({item.variant}) × {item.quantity}
                            </span>
                          </span>
                          <span className="tabular-nums text-[var(--color-ink-muted)]">
                            {formatCurrency(item.lineTotalCents, currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-[var(--color-ink-muted)] pt-1">
                    <span>
                      Subtotal:{' '}
                      <span className="tabular-nums text-[var(--color-ink)]">
                        {formatCurrency(order.subtotalCents, currency)}
                      </span>
                    </span>
                    <span className="sm:text-right">
                      Delivery Fee:{' '}
                      <span className="tabular-nums font-medium text-[var(--color-ink)]">
                        {order.shippingCents === 0
                          ? 'FREE'
                          : formatCurrency(order.shippingCents, currency)}
                      </span>
                    </span>
                    {order.discountCents > 0 && (
                      <span className="text-[#2B593F]">
                        Promo ({order.promoCode || 'VELUREE10'}): −
                        {formatCurrency(order.discountCents, currency)}
                      </span>
                    )}
                    <span>
                      Payment:{' '}
                      {order.paymentMethod === 'cod'
                        ? 'Cash on Delivery (COD)'
                        : order.cardBrand + ' .... ' + order.cardLast4}
                    </span>
                    <span className="sm:text-right">
                      Method:{' '}
                      {order.deliveryMethod === 'express'
                        ? 'Express Courier'
                        : 'Standard Delivery'}
                    </span>
                  </div>

                  <div className="pt-2 mt-2 border-t border-[var(--color-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px]">
                    <span className="text-[var(--color-bronze)] font-medium tracking-wide">
                      Thank you for shopping with Veluree — We Value Our Customers.
                    </span>
                    <span className="text-[var(--color-ink-subtle)]">
                      7-Day Return Policy · 1-Year Warranty (First-Copy Watches Only)
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
