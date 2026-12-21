"use client";

import Link from "next/link";
import type { Product } from "@/lib/types";
import { useWishlist } from "@/lib/wishlist";
import { ProductCard } from "@/components/product/product-card";

export function WishlistClient({ products }: { products: Product[] }) {
  const ids = useWishlist();
  const savedProducts = products.filter((p) => ids.includes(p.id));

  if (savedProducts.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-card/60 px-6 py-16 text-center">
        <p className="mb-2 font-serif text-2xl">Belum ada busana tersimpan.</p>
        <p className="mb-6 text-sm text-muted">Ketuk ikon hati pada kartu produk untuk menyimpannya di sini.</p>
        <Link href="/koleksi" className="inline-flex h-11 items-center rounded-full bg-ink px-6 text-sm font-medium text-ivory">
          Jelajahi Koleksi
        </Link>
      </div>
    );
  }

  return (
    <>
      <p className="mb-6 text-sm text-muted">{savedProducts.length} busana tersimpan</p>
      <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:gap-x-6">
        {savedProducts.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </>
  );
}
