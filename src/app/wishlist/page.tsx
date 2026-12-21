import type { Metadata } from "next";
import { Suspense } from "react";
import { getCatalog } from "@/lib/catalog";
import { WishlistClient } from "./wishlist-client";

export const metadata: Metadata = {
  title: "Wishlist",
  robots: { index: false },
};

export default async function WishlistPage() {
  const products = await getCatalog();
  return (
    <section className="mx-auto max-w-[1320px] px-[clamp(16px,4vw,48px)] py-[clamp(40px,6vw,80px)]">
      <p className="mb-2 text-[13px] font-medium text-gold">Simpanan Anda</p>
      <h1 className="mb-8 font-serif text-[clamp(36px,5vw,64px)] leading-[1.02]">Wishlist</h1>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-card" />}>
        <WishlistClient products={products} />
      </Suspense>
    </section>
  );
}
