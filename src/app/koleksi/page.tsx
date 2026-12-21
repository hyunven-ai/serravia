import type { Metadata } from "next";
import { Suspense } from "react";
import { getCatalog } from "@/lib/catalog";
import { getTaxonomy } from "@/lib/taxonomy";
import { ProductGrid } from "@/components/product/product-grid";

export const metadata: Metadata = {
  title: "Koleksi",
  description: "Seluruh koleksi Serravia: luaran, atasan, bawahan, dan gaun dari material alami.",
};

export default async function KoleksiPage() {
  const [products, taxonomy] = await Promise.all([getCatalog(), getTaxonomy()]);
  return (
    <section className="mx-auto max-w-[1320px] px-[clamp(16px,4vw,48px)] py-[clamp(28px,5vw,64px)]">
      <h1 className="mb-4 font-serif text-[clamp(34px,5vw,64px)] leading-[1.02]">Koleksi</h1>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-card" />}>
        <ProductGrid products={products} taxonomy={taxonomy} />
      </Suspense>
    </section>
  );
}
