import type { Metadata } from "next";
import { getCatalog } from "@/lib/catalog";
import { ProductGrid } from "@/components/product/product-grid";

export const metadata: Metadata = {
  title: "Koleksi",
  description: "Seluruh koleksi Serravia: outerwear, atasan, bawahan, dan gaun dari material alami.",
};

export default async function KoleksiPage() {
  const products = await getCatalog();
  return (
    <section className="mx-auto max-w-[1320px] px-[clamp(16px,4vw,48px)] py-[clamp(48px,7vw,96px)]">
      <p className="mb-3 text-[13px] font-medium text-gold">{products.length} produk</p>
      <h1 className="mb-10 font-serif text-[clamp(40px,5.5vw,72px)] leading-[1.02]">Koleksi Serravia</h1>
      <ProductGrid products={products} />
    </section>
  );
}
