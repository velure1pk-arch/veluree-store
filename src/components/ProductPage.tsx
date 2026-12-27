import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Link2,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Zap,
} from 'lucide-react';
import { CurrencyCode, OrderRecord, Product, ReviewRecord } from '../types/store';
import { formatCurrency } from '../lib/validation';
import { ProductVisual } from './ProductVisual';
import { RatingStars } from './RatingStars';
import { ReviewSection } from './ReviewSection';

interface ProductPageProps {
  product: Product;
  allProducts: Product[];
  currency: CurrencyCode;
  reviews: ReviewRecord[];
  orders: OrderRecord[];
  reviewsLoading: boolean;
  reviewsError: string | null;
  onBack: () => void;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product, variant: string, quantity: number) => void;
  onBuyNow: (product: Product, variant: string, quantity: number) => void;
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

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function ProductPage({
  product,
  allProducts,
  currency,
  reviews,
  orders,
  reviewsLoading,
  reviewsError,
  onBack,
  onSelectProduct,
  onAddToCart,
  onBuyNow,
  onSubmitReview,
  onDeleteReview,
}: ProductPageProps) {
  const [selectedVariant, setSelectedVariant] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    setSelectedVariant(0);
    setQuantity(1);
    setCopiedLink(false);
  }, [product.id]);

  const safeVariants =
    Array.isArray(product.variants) && product.variants.length > 0
      ? product.variants
      : [{ name: 'Standard', swatchHex: '#1C1C1E' }];
  const safeSpecs = Array.isArray(product.specs) ? product.specs : [];
  const variant = safeVariants[selectedVariant] || safeVariants[0];
  const productReviews = Array.isArray(reviews)
    ? reviews.filter((r) => r.productId === product.id)
    : [];
  const totalRatingCount = productReviews.length;
  const averageRating =
    totalRatingCount > 0
      ? productReviews.reduce((sum, r) => sum + r.rating, 0) / totalRatingCount
      : 0;

  const outOfStock = product.stockStatus === 'Out of Stock';

  const relatedProducts = allProducts
    .filter((p) => p.id !== product.id && p.category === product.category)
    .slice(0, 3);

  const handleCopyLink = async () => {
    const shareUrl = `${window.location.origin}/product/${encodeURIComponent(product.id)}`;
    const ok = await copyTextSafe(shareUrl);
    if (ok) {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-6 md:px-10 py-6 md:py-10 space-y-16">
      {/* Breadcrumb + Share */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-hairline)] pb-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-ink-subtle)]">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-[var(--color-ink)] hover:underline underline-offset-4 cursor-pointer font-medium"
          >
            <ArrowLeft size={14} />
            Back to Collection
          </button>
          <span aria-hidden="true">/</span>
          <span>{product.category}</span>
          <span aria-hidden="true">/</span>
          <span className="text-[var(--color-ink-muted)] truncate max-w-[200px] sm:max-w-none">
            {product.name}
          </span>
        </div>

        <button
          type="button"
          onClick={() => void handleCopyLink()}
          className="inline-flex items-center gap-1.5 text-xs text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] border border-[var(--color-hairline)] bg-white px-3 py-1.5 transition-colors cursor-pointer"
        >
          {copiedLink ? (
            <>
              <Check size={13} className="text-[#2B593F]" />
              <span className="text-[#2B593F] font-medium">Link Copied</span>
            </>
          ) : (
            <>
              <Link2 size={13} />
              <span>Share Link</span>
            </>
          )}
        </button>
      </div>

      {/* Primary Above-the-Fold Product Showcase */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        <div className="lg:col-span-6">
          <div className="lg:sticky lg:top-24 aspect-[4/3] bg-[var(--color-surface)] overflow-hidden border border-[var(--color-hairline)]">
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
              <span
                className={
                  outOfStock
                    ? 'text-[#9B2C2C] font-medium'
                    : product.stockStatus === 'Limited Run'
                      ? 'text-[var(--color-bronze)] font-medium'
                      : ''
                }
              >
                {product.stockStatus}
              </span>
              {product.material && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[var(--color-ink)]">
                    {product.material}
                  </span>
                </>
              )}
            </div>

            <h1 className="font-display text-3xl md:text-5xl text-[var(--color-ink)] leading-[1.08]">
              {product.name}
            </h1>

            {product.tagline && (
              <p className="text-sm text-[var(--color-ink-muted)] leading-relaxed pt-1">
                {product.tagline}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 pt-3">
              <span className="text-2xl font-semibold text-[var(--color-ink)] tabular-nums">
                {formatCurrency(product.priceCents, currency)}
              </span>
              {totalRatingCount > 0 && (
                <RatingStars
                  rating={averageRating}
                  size={15}
                  showValue
                  count={totalRatingCount}
                />
              )}
            </div>
          </div>

          {/* Finish / Variant Selector */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--color-ink)]">Finish</span>
              <span className="text-[var(--color-ink-muted)]">{variant.name}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {safeVariants.map((opt, idx) => (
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

          {/* Quantity + Immediate Add to Cart & Buy Now */}
          <div className="space-y-3 pt-1">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="inline-flex items-center justify-between border border-[var(--color-hairline)] bg-white min-h-[48px] sm:w-32 shrink-0">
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
                  onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                  aria-label="Increase quantity"
                  className="w-10 h-full flex items-center justify-center text-[var(--color-ink)] hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
                >
                  <Plus size={14} />
                </button>
              </div>

              <button
                type="button"
                disabled={outOfStock}
                onClick={() => onAddToCart(product, variant.name, quantity)}
                className="flex-1 min-h-[48px] px-6 py-3 border border-[var(--color-ink)] bg-white text-[var(--color-ink)] text-sm font-medium hover:bg-[var(--color-surface)] disabled:opacity-50 transition-colors cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <ShoppingBag size={15} />
                {outOfStock ? 'Out of Stock' : 'Add to Cart'}
              </button>
            </div>

            <button
              type="button"
              disabled={outOfStock}
              onClick={() => onBuyNow(product, variant.name, quantity)}
              className="w-full min-h-[50px] px-6 py-3.5 bg-[var(--color-ink)] text-white text-sm font-medium hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Zap size={15} />
              {outOfStock
                ? 'Currently Out of Stock'
                : `Buy Now — ${formatCurrency(product.priceCents * quantity, currency)}`}
            </button>

            <p className="text-[11px] uppercase tracking-[0.16em] text-[var(--color-bronze)] font-medium text-center pt-1">
              We Value Our Customers · Cash on Delivery Available
            </p>
          </div>

          {/* Policies & Delivery */}
          <div className="grid grid-cols-1 gap-2.5 pt-4 text-xs text-[var(--color-ink-muted)] border-t border-[var(--color-hairline)]">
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
              <ShieldCheck size={15} className="text-[var(--color-ink)] shrink-0 mt-0.5" />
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

          {/* Full Description */}
          <div className="border-t border-[var(--color-hairline)] pt-5 space-y-2">
            <h2 className="text-xs font-semibold text-[var(--color-ink)]">Description</h2>
            <p className="text-sm text-[var(--color-ink-muted)] leading-relaxed">
              {product.description}
            </p>
          </div>

          {/* Specifications */}
          <div className="border-t border-[var(--color-hairline)] pt-5 space-y-2.5">
            <h2 className="text-xs font-semibold text-[var(--color-ink)]">Specifications</h2>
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
            {safeSpecs.length > 0 && (
              <ul className="space-y-1.5 text-sm text-[var(--color-ink-muted)] pt-1">
                {safeSpecs.map((spec) => (
                  <li key={spec} className="flex items-start gap-2">
                    <span className="text-[var(--color-ink-subtle)] select-none">—</span>
                    <span>{spec}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Product Reviews */}
      <section className="pt-12 border-t border-[var(--color-hairline)]">
        <h2 className="font-display text-3xl text-[var(--color-ink)] mb-6">
          Customer Reviews for {product.name}
        </h2>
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
      </section>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="pt-12 border-t border-[var(--color-hairline)] space-y-6">
          <div className="flex items-end justify-between gap-4">
            <h2 className="font-display text-2xl md:text-3xl text-[var(--color-ink)]">
              More in {product.category}
            </h2>
            <button
              type="button"
              onClick={onBack}
              className="text-xs underline underline-offset-4 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] cursor-pointer"
            >
              View All
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {relatedProducts.map((rel) => (
              <article key={rel.id} className="flex flex-col space-y-3">
                <button
                  type="button"
                  onClick={() => onSelectProduct(rel)}
                  className="block w-full aspect-[4/3] bg-[var(--color-surface)] overflow-hidden cursor-pointer"
                >
                  <ProductVisual
                    image={rel.image}
                    imagePosition={rel.imagePosition}
                    imageScale={rel.imageScale}
                    motif={rel.motif}
                    alt={rel.name}
                    accentHex={rel.variants[0]?.swatchHex}
                  />
                </button>
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => onSelectProduct(rel)}
                    className="text-left text-sm font-semibold text-[var(--color-ink)] hover:underline underline-offset-4 cursor-pointer"
                  >
                    {rel.name}
                  </button>
                  <p className="text-sm tabular-nums text-[var(--color-ink-muted)]">
                    {formatCurrency(rel.priceCents, currency)}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
