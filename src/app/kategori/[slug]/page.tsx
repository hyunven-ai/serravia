import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCatalog } from "@/lib/catalog";
import { canOptimize } from "@/lib/image-src";
import { getTaxonomy } from "@/lib/taxonomy";
import { ProductGrid } from "@/components/product/product-grid";

/**
 * notFound() dipanggil di luar Suspense agar slug tak dikenal = HTTP 404 (A4).
 * Tanpa ini, render ulang setelah revalidateTag dari Tokol gagal (HTTP 500,
 * NEXT_STATIC_GEN_BAILOUT) karena data dibaca di luar <Suspense>.
 */
export const instant = false;

type KategoriPageProps = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  const { categories } = await getTaxonomy();
  return categories.length ? categories.map((c) => ({ slug: c.slug })) : [{ slug: "luaran" }];
}

export async function generateMetadata({ params }: KategoriPageProps): Promise<Metadata> {
  const { slug } = await params;
  const { categories } = await getTaxonomy();
  const cat = categories.find((c) => c.slug === slug);
  if (!cat) return { title: "Kategori tidak ditemukan" };
  const ogImage = cat.bannerUrl || cat.imageUrl;
  return {
    title: cat.seoTitle || cat.name,
    description: cat.seoDescription || cat.description || `Koleksi ${cat.name} Serravia dari material alami.`,
    alternates: { canonical: `/kategori/${cat.slug}` },
    ...(ogImage ? { openGraph: { images: [ogImage] } } : {}),
  };
}

export default async function KategoriPage({ params }: KategoriPageProps) {
  const { slug } = await params;
  const [products, taxonomy] = await Promise.all([getCatalog(), getTaxonomy()]);
  const cat = taxonomy.categories.find((c) => c.slug === slug);
  if (!cat) notFound();

  return (
    <section className="mx-auto max-w-[1320px] px-[clamp(16px,4vw,48px)] py-[clamp(28px,5vw,64px)]">
      <nav aria-label="Breadcrumb" className="mb-3 text-[13px] text-muted">
        <Link href="/" className="hover:text-ink">Beranda</Link>
        {" / "}
        <Link href="/koleksi" className="hover:text-ink">Koleksi</Link>
        {" / "}
        <span className="text-ink">{cat.name}</span>
      </nav>

      {cat.bannerUrl && (
        <div className="relative mb-6 aspect-[21/7] w-full overflow-hidden rounded-2xl bg-stone">
          <Image
            src={cat.bannerUrl}
            alt={cat.name}
            fill
            unoptimized={!canOptimize(cat.bannerUrl)}
            sizes="(max-width: 1320px) 100vw, 1320px"
            priority
            className="object-cover"
          />
        </div>
      )}

      <h1 className="mb-2 font-serif text-[clamp(34px,5vw,64px)] leading-[1.02]">{cat.name}</h1>
      {cat.description && <p className="mb-6 max-w-2xl text-sm text-muted sm:text-base">{cat.description}</p>}

      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-card" />}>
        <ProductGrid products={products} taxonomy={taxonomy} lockedCategorySlug={cat.slug} />
      </Suspense>
    </section>
  );
}
