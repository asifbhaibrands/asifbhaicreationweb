'use client';
import { useStore } from './providers';

export function WishlistButton({ productId, name, className = '', variant = 'icon' }: { productId: string; name: string; className?: string; variant?: 'icon' | 'text' }) {
  const { isWished, toggleWish } = useStore();
  const on = isWished(productId);
  const heart = (
    <svg viewBox="0 0 24 24" width="20" height="20" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M12 20.5s-7.5-4.6-9-9.2C2 8 4 5 7 5c2 0 3.5 1.2 5 3 1.5-1.8 3-3 5-3 3 0 5 3 4 6.3-1.5 4.6-9 9.2-9 9.2z" strokeLinejoin="round" />
    </svg>
  );
  return (
    <button
      type="button" aria-pressed={on} aria-label={on ? `Remove ${name} from wishlist` : `Add ${name} to wishlist`}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleWish(productId); }}
      className={`inline-flex items-center gap-2 transition hover:opacity-60 ${className}`}
    >
      {heart}{variant === 'text' && <span className="text-[12px] uppercase tracking-wider2">{on ? 'Saved' : 'Add to wishlist'}</span>}
    </button>
  );
}
