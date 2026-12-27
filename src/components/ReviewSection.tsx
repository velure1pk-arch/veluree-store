import React, { useMemo, useState } from 'react';
import { Check, Star, Trash2 } from 'lucide-react';
import { OrderRecord, Product, ReviewRecord } from '../types/store';
import { useFirebase } from '../contexts/FirebaseContext';
import { VALIDATION_LIMITS, formatShortDate } from '../lib/validation';
import { RatingStars } from './RatingStars';

interface ReviewSectionProps {
  products: Product[];
  reviews: ReviewRecord[];
  orders: OrderRecord[];
  loading: boolean;
  error: string | null;
  selectedProductId?: string;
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
  compact?: boolean;
}

export function ReviewSection({
  products,
  reviews,
  orders,
  loading,
  error,
  selectedProductId,
  onSubmitReview,
  onDeleteReview,
  compact = false,
}: ReviewSectionProps) {
  const { user, signInWithGoogle, authLoading } = useFirebase();
  const [filterProduct, setFilterProduct] = useState<string>(selectedProductId || 'all');
  const [filterRating, setFilterRating] = useState<number>(0);

  const [productId, setProductId] = useState<string>(
    selectedProductId || products[0]?.id || 'meridian-chrono-40'
  );
  const [authorName, setAuthorName] = useState<string>(user?.displayName || '');
  const [rating, setRating] = useState<number>(5);
  const [title, setTitle] = useState<string>('');
  const [comment, setComment] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const activeProductId = selectedProductId || productId;

  const matchingOrderId = useMemo(() => {
    if (!user) return '';
    const match = orders.find(
      (ord) =>
        ord.status !== 'cancelled' &&
        ord.items?.some((item) => item.productId === activeProductId)
    );
    return match?.id || '';
  }, [orders, user, activeProductId]);

  const filteredReviews = useMemo(() => {
    return reviews.filter((rev) => {
      if (selectedProductId) {
        if (rev.productId !== selectedProductId) return false;
      } else if (filterProduct !== 'all' && rev.productId !== filterProduct) {
        return false;
      }
      if (filterRating > 0 && rev.rating !== filterRating) return false;
      return true;
    });
  }, [reviews, selectedProductId, filterProduct, filterRating]);

  const summary = useMemo(() => {
    const scope = selectedProductId
      ? reviews.filter((r) => r.productId === selectedProductId)
      : reviews;
    if (scope.length === 0) return { avg: 0, total: 0 };
    const sum = scope.reduce((acc, r) => acc + r.rating, 0);
    return { avg: sum / scope.length, total: scope.length };
  }, [reviews, selectedProductId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!user) {
      setFormError('Please sign in to submit a verified customer review.');
      return;
    }

    const effectiveAuthor = (authorName || user.displayName || 'Verified Client')
      .trim()
      .slice(0, VALIDATION_LIMITS.authorName.max);
    const trimmedTitle = title.trim();
    const trimmedComment = comment.trim();

    if (effectiveAuthor.length < VALIDATION_LIMITS.authorName.min) {
      setFormError('Please enter your display name.');
      return;
    }
    if (
      trimmedTitle.length < VALIDATION_LIMITS.reviewTitle.min ||
      trimmedTitle.length > VALIDATION_LIMITS.reviewTitle.max
    ) {
      setFormError('Please enter a review headline (2 to 100 characters).');
      return;
    }
    if (
      trimmedComment.length < VALIDATION_LIMITS.reviewComment.min ||
      trimmedComment.length > VALIDATION_LIMITS.reviewComment.max
    ) {
      setFormError('Please share at least 10 characters in your review.');
      return;
    }

    const product = products.find((p) => p.id === activeProductId);
    if (!product) {
      setFormError('Please select a valid product.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitReview({
        productId: product.id,
        productName: product.name,
        authorName: effectiveAuthor,
        rating,
        title: trimmedTitle,
        comment: trimmedComment,
        verifiedPurchase: Boolean(matchingOrderId),
        orderId: matchingOrderId,
      });
      setTitle('');
      setComment('');
      setRating(5);
      setFormSuccess('Thank you — your review has been published.');
    } catch {
      setFormError('Could not publish your review right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteReview(id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className={compact ? 'space-y-8' : 'space-y-10'}>
      {!compact && (
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-[var(--color-hairline)] pb-6">
          <div>
            <p className="text-xs text-[var(--color-ink-subtle)] tracking-wide mb-2">
              Community Feedback
            </p>
            <h2 className="font-display text-4xl text-[var(--color-ink)] text-balance">
              Customer Reviews
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2 text-sm text-[var(--color-ink-muted)]">
              {summary.total > 0 ? (
                <>
                  <RatingStars rating={summary.avg} size={15} showValue />
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {summary.total} {summary.total === 1 ? 'review' : 'reviews'} posted
                  </span>
                </>
              ) : (
                <span>No reviews yet</span>
              )}
            </div>
            <select
              aria-label="Filter reviews by product"
              value={filterProduct}
              onChange={(e) => setFilterProduct(e.target.value)}
              className="px-3 py-2 text-sm bg-white border border-[var(--color-hairline)] text-[var(--color-ink)] min-h-[40px]"
            >
              <option value="all">All Products</option>
              {products.map((prod) => (
                <option key={prod.id} value={prod.id}>
                  {prod.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter reviews by rating"
              value={filterRating}
              onChange={(e) => setFilterRating(Number(e.target.value))}
              className="px-3 py-2 text-sm bg-white border border-[var(--color-hairline)] text-[var(--color-ink)] min-h-[40px]"
            >
              <option value={0}>All Ratings</option>
              <option value={5}>5 Stars</option>
              <option value={4}>4 Stars</option>
              <option value={3}>3 Stars</option>
              <option value={2}>2 Stars</option>
              <option value={1}>1 Star</option>
            </select>
          </div>
        </div>
      )}

      <div className={compact ? 'space-y-8' : 'grid grid-cols-1 lg:grid-cols-12 gap-10'}>
        <div className={compact ? 'order-2' : 'lg:col-span-5'}>
          <div className="bg-[var(--color-surface)] p-6 md:p-8 border border-[var(--color-hairline)]">
            <h3 className="text-base font-semibold text-[var(--color-ink)] mb-1">
              Write a review
            </h3>
            <p className="text-sm text-[var(--color-ink-muted)] mb-6">
              Share honest feedback on fit, materials, and daily carry performance.
            </p>

            {!user ? (
              <div className="space-y-4">
                <p className="text-sm text-[var(--color-ink-muted)] leading-relaxed">
                  Sign in with your Google account so your review is attributed and saved permanently.
                </p>
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  disabled={authLoading}
                  className="w-full py-3 px-4 bg-[var(--color-ink)] text-white text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
                >
                  {authLoading ? 'Signing in...' : 'Sign in to Write a Review'}
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                {!selectedProductId && (
                  <div>
                    <label
                      htmlFor="review-product"
                      className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1.5"
                    >
                      Product
                    </label>
                    <select
                      id="review-product"
                      value={productId}
                      onChange={(e) => setProductId(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm bg-white border border-[var(--color-hairline)] text-[var(--color-ink)]"
                    >
                      {products.map((prod) => (
                        <option key={prod.id} value={prod.id}>
                          {prod.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="review-author"
                    className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1.5"
                  >
                    Display name
                  </label>
                  <input
                    id="review-author"
                    type="text"
                    maxLength={VALIDATION_LIMITS.authorName.max}
                    value={authorName || user.displayName || ''}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="Your name"
                    className="w-full px-3 py-2.5 text-sm bg-white border border-[var(--color-hairline)] text-[var(--color-ink)]"
                  />
                </div>

                <div>
                  <span className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1.5">
                    Rating
                  </span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((value) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setRating(value)}
                        aria-label={`Rate ${value} out of 5 stars`}
                        className="p-1.5 cursor-pointer hover:scale-105 transition-transform"
                      >
                        <Star
                          size={20}
                          strokeWidth={1.6}
                          className={
                            value <= rating
                              ? 'fill-[var(--color-bronze)] text-[var(--color-bronze)]'
                              : 'fill-transparent text-[#CBC7BD]'
                          }
                        />
                      </button>
                    ))}
                    <span className="ml-2 text-xs text-[var(--color-ink-muted)] tabular-nums">
                      {rating} / 5
                    </span>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="review-title"
                    className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1.5"
                  >
                    Headline
                  </label>
                  <input
                    id="review-title"
                    type="text"
                    maxLength={VALIDATION_LIMITS.reviewTitle.max}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Summarize your impression"
                    className="w-full px-3 py-2.5 text-sm bg-white border border-[var(--color-hairline)] text-[var(--color-ink)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="review-comment"
                    className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1.5"
                  >
                    Your review
                  </label>
                  <textarea
                    id="review-comment"
                    rows={4}
                    maxLength={VALIDATION_LIMITS.reviewComment.max}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Describe craftsmanship, comfort, capacity, or daily wear..."
                    className="w-full px-3 py-2.5 text-sm bg-white border border-[var(--color-hairline)] text-[var(--color-ink)] resize-y"
                  />
                </div>

                {matchingOrderId && (
                  <p className="inline-flex items-center gap-1.5 text-xs text-[var(--color-bronze)]">
                    <Check size={14} />
                    Verified purchase will be attached from your order history
                  </p>
                )}

                {formError && (
                  <p role="alert" className="text-xs text-[#9B2C2C]">
                    {formError}
                  </p>
                )}
                {formSuccess && (
                  <p role="status" className="text-xs text-[#2B593F]">
                    {formSuccess}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-4 bg-[var(--color-ink)] text-white text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Publishing...' : 'Publish Review'}
                </button>
              </form>
            )}
          </div>
        </div>

        <div className={compact ? 'order-1' : 'lg:col-span-7'}>
          {loading ? (
            <div className="py-12 text-center text-sm text-[var(--color-ink-muted)]">
              Loading customer reviews...
            </div>
          ) : error ? (
            <div className="py-8 border border-[var(--color-hairline)] p-6 text-sm text-[#9B2C2C]">
              {error}
            </div>
          ) : filteredReviews.length === 0 ? (
            <div className="py-12 border border-[var(--color-hairline)] px-6 text-center bg-white">
              <p className="text-sm font-medium text-[var(--color-ink)] mb-1">
                No reviews published yet
              </p>
              <p className="text-sm text-[var(--color-ink-muted)]">
                Be the first customer to share feedback on this selection.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-hairline)] border-t border-b border-[var(--color-hairline)]">
              {filteredReviews.map((review) => (
                <article key={review.id} className="py-6 space-y-2.5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <RatingStars rating={review.rating} size={13} />
                      <h4 className="text-base font-semibold text-[var(--color-ink)]">
                        {review.title}
                      </h4>
                    </div>
                    {user && user.uid === review.userId && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(review.id)}
                        disabled={deletingId === review.id}
                        aria-label={`Delete review ${review.title}`}
                        className="inline-flex items-center gap-1 text-xs text-[var(--color-ink-subtle)] hover:text-[#9B2C2C] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Trash2 size={13} />
                        {deletingId === review.id ? 'Removing...' : 'Delete'}
                      </button>
                    )}
                  </div>
                  <p className="text-sm text-[var(--color-ink-muted)] leading-relaxed max-w-2xl">
                    {review.comment}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-ink-subtle)] pt-1">
                    <span className="font-medium text-[var(--color-ink)]">
                      {review.authorName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{review.productName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatShortDate(review.createdAt)}</span>
                    {review.verifiedPurchase && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[var(--color-bronze)] inline-flex items-center gap-1">
                          <Check size={12} />
                          Verified Buyer
                        </span>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
