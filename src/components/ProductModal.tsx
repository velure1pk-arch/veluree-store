import { useEffect, useState } from 'react';
import { Minus, Plus, RotateCcw, ShieldCheck, Truck, X } from 'lucide-react';
import { CurrencyCode, OrderRecord, Product, ReviewRecord } from '../types/store';
import { formatCurrency } from '../lib/validation';
import { ProductVisual } from './ProductVisual';
import { RatingStars } from './RatingStars';
import { ReviewSection } from './ReviewSection';

interface ProductModalProps {
  product: Product | null;
  allProducts: Product[];
  currency: CurrencyCode;
  reviews: ReviewRecord[];
  orders: OrderRecord[];
  reviewsLoading: boolean;
  reviewsError: string | null;
  onClose: () => void;
  onAddToCart: (product: Product, variant: string, quantity: number) => void;
  onSubmitReview: (payload: {
    productId: string;
    productName: string;
    authorName: string;
    rating: number;
    title: string;
    comment: string;
    verifiedPurchase: boolean;
    orderId: string;
  }) => Promise<void>;
  onDeleteReview: (reviewId: string) => Promise<void>;
}

export function ProductModal({
  product,
  allProducts,
  currency,
  reviews,
  orders,
  reviewsLoading,
  reviewsError,
  onClose,
  onAddToCart,
  onSubmitReview,
  onDeleteReview,
}: ProductModalProps) {
  const [selectedVariant, setSelectedVariant] = useState(0);
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    setSelectedVariant(0);
    setQuantity(1);
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKey);
    };
  }, [product, onClose]);

  if (!product) return null;

  const variant = product.variants[selectedVariant] || product.variants[0];
  const productReviews = reviews.filter((r) => r.productId === product.id);
  const totalRatingCount = productReviews.length;
  const averageRating =
    totalRatingCount > 0
      ? productReviews.reduce((sum, r) => sum + r.rating, 0) / totalRatingCount
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full h-full md:h-auto md:max-h-[90vh] md:max-w-5xl bg-[var(--color-canvas)] overflow-y-auto border border-[var(--color-hairline)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product details"
          className="fixed md:sticky top-4 right-4 z-20 ml-auto mr-4 mt-4 w-10 h-10 flex items-center justify-center bg-white border border-[var(--color-hairline)] text-[var(--color-ink)] hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
        >
          <X size={18} />
        </button>

        <div className="px-6 pb-10 md:px-10 md:pb-12 -mt-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 pt-4">
            <div className="lg:col-span-6">
              <div className="lg:sticky lg:top-6 aspect-[4/3] bg-[var(--color-surface)] overflow-hidden">
                <ProductVisual
                  image={product.image}
                  imagePosition={product.imagePosition}
                  imageScale={product.imageScale}
                  motif={product.motif}
                  alt={product.name}
                  accentHex={variant.swatchHex}
                />
              </div>
            </div>

            <div className="lg:col-span-6 space-y-6">
              <div className="space-y-2 border-b border-[var(--color-hairline)] pb-6">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-ink-subtle)]">
                  <span>{product.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{product.stockStatus}</span>
                  {product.material && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-[var(--color-ink)]">
                        {product.material}
                      </span>
                    </>
                  )}
                </div>
                <h2
                  id="product-modal-title"
                  className="font-display text-3xl md:text-4xl text-[var(--color-ink)] leading-tight"
                >
                  {product.name}
                </h2>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-xl font-semibold text-[var(--color-ink)] tabular-nums">
                    {formatCurrency(product.priceCents, currency)}
                  </span>
                  {totalRatingCount > 0 && (
                    <RatingStars
                      rating={averageRating}
                      size={14}
                      showValue
                      count={totalRatingCount}
                    />
                  )}
                </div>
              </div>

              <p className="text-sm text-[var(--color-ink-muted)] leading-relaxed">
                {product.description}
              </p>

              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--color-ink)]">Finish</span>
                  <span className="text-[var(--color-ink-muted)]">{variant.name}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  {product.variants.map((opt, idx) => (
                    <button
                      key={opt.name}
                      type="button"
                      onClick={() => setSelectedVariant(idx)}
                      className={`inline-flex items-center gap-2 px-3 py-2 text-xs border transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] ${
                        selectedVariant === idx
                          ? 'border-[var(--color-ink)] bg-white text-[var(--color-ink)] font-medium'
                          : 'border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink-muted)] hover:border-[var(--color-hairline-strong)]'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                        style={{ backgroundColor: opt.swatchHex }}
                        aria-hidden="true"
                      />
                      {opt.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <div className="inline-flex items-center justify-between border border-[var(--color-hairline)] bg-white min-h-[44px] sm:w-32 shrink-0">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="w-10 h-full flex items-center justify-center text-[var(--color-ink)] hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
                  >
                    <Minus size={14} />
                  </button>
                  <span className="text-sm font-medium tabular-nums">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                    aria-label="Increase quantity"
                    className="w-10 h-full flex items-center justify-center text-[var(--color-ink)] hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
                  >
                    <Plus size={14} />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={product.stockStatus === 'Out of Stock'}
                  onClick={() => {
                    onAddToCart(product, variant.name, quantity);
                    onClose();
                  }}
                  className="flex-1 min-h-[44px] px-6 py-3 bg-[var(--color-ink)] text-white text-sm font-medium hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer whitespace-nowrap"
                >
                  {product.stockStatus === 'Out of Stock'
                    ? 'Out of Stock'
                    : `Add to Bag — ${formatCurrency(product.priceCents * quantity, currency)}`}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 pt-3 text-xs text-[var(--color-ink-muted)] border-t border-[var(--color-hairline)]">
                <div className="flex items-start gap-2.5">
                  <Truck size={15} className="text-[var(--color-ink)] shrink-0 mt-0.5" />
                  <span>Cash on Delivery &amp; nationwide shipping across Pakistan</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <RotateCcw size={15} className="text-[var(--color-ink)] shrink-0 mt-0.5" />
                  <span>
                    <strong className="font-medium text-[var(--color-ink)]">
                      7-Day Return Policy
                    </strong>{' '}
                    — return within 7 days of delivery in unused condition
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <ShieldCheck
                    size={15}
                    className="text-[var(--color-ink)] shrink-0 mt-0.5"
                  />
                  <span>
                    {product.category === 'Watches' ? (
                      <>
                        <strong className="font-medium text-[var(--color-ink)]">
                          1-Year Warranty (First-Copy Watches Only)
                        </strong>{' '}
                        — covers movement &amp; craftsmanship
                      </>
                    ) : (
                      <>
                        No 1-year warranty on {product.category.toLowerCase()} —{' '}
                        <span className="text-[var(--color-ink)]">
                          1-Year Warranty applies to First-Copy Watches Only
                        </span>
                      </>
                    )}
                  </span>
                </div>
              </div>

              <div className="border-t border-[var(--color-hairline)] pt-5 space-y-2.5">
                <h3 className="text-xs font-semibold text-[var(--color-ink)]">
                  Specifications
                </h3>
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-[var(--color-ink-muted)]">
                  {product.material && (
                    <span>
                      Material:{' '}
                      <strong className="font-medium text-[var(--color-ink)]">
                        {product.material}
                      </strong>
                    </span>
                  )}
                  {product.dimensions && (
                    <span>
                      Dimensions:{' '}
                      <span className="text-[var(--color-ink)]">{product.dimensions}</span>
                    </span>
                  )}
                </div>
                <ul className="space-y-1.5 text-sm text-[var(--color-ink-muted)] pt-1">
                  {product.specs.map((spec) => (
                    <li key={spec} className="flex items-start gap-2">
                      <span className="text-[var(--color-ink-subtle)] select-none">—</span>
                      <span>{spec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-14 pt-10 border-t border-[var(--color-hairline)]">
            <h3 className="font-display text-3xl text-[var(--color-ink)] mb-6">
              Reviews for {product.name}
            </h3>
            <ReviewSection
              products={allProducts}
              reviews={reviews}
              orders={orders}
              loading={reviewsLoading}
              error={reviewsError}
              selectedProductId={product.id}
              onSubmitReview={onSubmitReview}
              onDeleteReview={onDeleteReview}
              compact
            />
          </div>
        </div>
      </div>
    </div>
  );
}
