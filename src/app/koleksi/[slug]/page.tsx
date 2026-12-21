import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCatalog } from "@/lib/catalog";
import { getCollections } from "@/lib/collections";
import { canOptimize } from "@/lib/image-src";
import { getTaxonomy } from "@/lib/taxonomy";
import { ProductGrid } from "@/components/product/product-grid";

/**
 * notFound() dipanggil di luar Suspense agar slug tak dikenal = HTTP 404 (A4).
 * Tanpa ini, render ulang setelah revalidateTag dari Tokol gagal (HTTP 500,
 * NEXT_STATIC_GEN_BAILOUT) karena data dibaca di luar <Suspense>.
 */
export const instant = false;

type KoleksiSlugProps = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  const cols = await getCollections();
  return cols.length ? cols.map((c) => ({ slug: c.slug })) : [{ slug: "koleksi-perdana" }];
}

export async function generateMetadata({ params }: KoleksiSlugProps): Promise<Metadata> {
  const { slug } = await params;
  const cols = await getCollections();
  const col = cols.find((c) => c.slug === slug);
  if (!col) return { title: "Koleksi tidak ditemukan" };
  return {
    title: col.seoTitle || col.title,
    description: col.seoDescription || col.subtitle || `${col.title} — kurasi busana Serravia.`,
    alternates: { canonical: `/koleksi/${col.slug}` },
    ...(col.imageUrl ? { openGraph: { images: [col.imageUrl] } } : {}),
  };
}

export default async function CollectionSlugPage({ params }: KoleksiSlugProps) {
  const { slug } = await params;
  const [cols, products, taxonomy] = await Promise.all([getCollections(), getCatalog(), getTaxonomy()]);
  const col = cols.find((c) => c.slug === slug);
  if (!col) notFound();

  const bySlug = new Map(products.map((p) => [p.slug, p]));
  const orderedProducts = col.productSlugs.map((s) => bySlug.get(s)).filter((p): p is NonNullable<typeof p> => Boolean(p));

  return (
    <section className="mx-auto max-w-[1320px] px-[clamp(16px,4vw,48px)] py-[clamp(28px,5vw,64px)]">
      <nav aria-label="Breadcrumb" className="mb-3 text-[13px] text-muted">
        <Link href="/" className="hover:text-ink">Beranda</Link>
        {" / "}
        <Link href="/koleksi" className="hover:text-ink">Koleksi</Link>
        {" / "}
        <span className="text-ink">{col.title}</span>
      </nav>

      {col.imageUrl && (
        <div className="relative mb-6 aspect-[21/7] w-full overflow-hidden rounded-2xl bg-stone">
          <Image
            src={col.imageUrl}
            alt={col.title}
            fill
            unoptimized={!canOptimize(col.imageUrl)}
            sizes="(max-width: 1320px) 100vw, 1320px"
            priority
            className="object-cover"
          />
        </div>
      )}

      <h1 className="mb-2 font-serif text-[clamp(34px,5vw,64px)] leading-[1.02]">{col.title}</h1>
      {col.subtitle && <p className="mb-6 max-w-2xl text-sm text-muted sm:text-base">{col.subtitle}</p>}

      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-card" />}>
        <ProductGrid products={orderedProducts} taxonomy={taxonomy} />
      </Suspense>
    </section>
  );
}
