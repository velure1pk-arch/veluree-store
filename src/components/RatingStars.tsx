import { Star } from 'lucide-react';

interface RatingStarsProps {
  rating: number;
  size?: number;
  showValue?: boolean;
  count?: number;
}

export function RatingStars({
  rating,
  size = 14,
  showValue = false,
  count,
}: RatingStarsProps) {
  const rounded = Math.round(rating);
  return (
    <div
      className="inline-flex items-center gap-1.5"
      aria-label={`Rated ${rating.toFixed(1)} out of 5 stars`}
    >
      <div className="inline-flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((index) => (
          <Star
            key={index}
            size={size}
            strokeWidth={1.6}
            className={
              index <= rounded
                ? 'fill-[var(--color-bronze)] text-[var(--color-bronze)]'
                : 'fill-transparent text-[#CBC7BD]'
            }
          />
        ))}
      </div>
      {showValue && (
        <span className="text-xs font-medium text-[var(--color-ink)] tabular-nums">
          {rating.toFixed(1)}
        </span>
      )}
      {typeof count === 'number' && (
        <span className="text-xs text-[var(--color-ink-subtle)] tabular-nums">
          ({count})
        </span>
      )}
    </div>
  );
}
