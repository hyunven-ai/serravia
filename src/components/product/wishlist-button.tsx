"use client";

import { toggleWishlist, useWishlist } from "@/lib/wishlist";

export function WishlistButton({
  productId,
  name,
  price,
  className = "",
}: {
  productId: string;
  name: string;
  price?: number;
  className?: string;
}) {
  const ids = useWishlist();
  const saved = ids.includes(productId);

  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? `Hapus ${name} dari wishlist` : `Simpan ${name} ke wishlist`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleWishlist(productId, { name, value: price });
      }}
      className={`grid size-8 place-items-center rounded-full bg-ivory/90 text-ink shadow-xs backdrop-blur transition hover:scale-105 ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        className={`size-4 ${saved ? "fill-gold stroke-gold" : "fill-none stroke-current"}`}
        strokeWidth="1.6"
        aria-hidden="true"
      >
        <path d="M12 20.3s-7-4.5-9.2-8.4C1.2 9 2.7 5.5 6 5.1c2-.2 3.7.8 4.6 2.1h2.8c.9-1.3 2.6-2.3 4.6-2.1 3.3.4 4.8 3.9 3.2 6.8-2.2 3.9-9.2 8.4-9.2 8.4Z" />
      </svg>
    </button>
  );
}
