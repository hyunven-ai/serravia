import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCatalog, getProduct } from "@/lib/catalog";
import { getTaxonomy, mapCategoryFallback } from "@/lib/taxonomy";
import { ProductForm } from "@/components/product/product-form";
import { ProductRail } from "@/components/product/product-rail";
import { FreeShippingNote } from "@/components/product/free-shipping-note";
import { getSiteSettings } from "@/lib/site-settings";
import { fillPlaceholders, getReturnPolicyPage } from "@/lib/storefront-pages";

export async function generateStaticParams() {
  const products = await getCatalog();
  // Cache Components butuh minimal satu param; slug lain dirender saat pertama dibuka.
  return products.length ? products.map((p) => ({ slug: p.slug })) : [{ slug: "segera-hadir" }];
}

export async function generateMetadata({ params }: PageProps<"/produk/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProduct(slug);
  if (!p) return { title: "Produk tidak ditemukan" };
  return {
    title: p.seoTitle ?? p.name,
    description: p.seoDescription ?? p.story.slice(0, 155),
    alternates: { canonical: `/produk/${p.slug}` },
    openGraph: { images: p.images.slice(0, 1) },
  };
}

export default function ProductPage({ params }: PageProps<"/produk/[slug]">) {
  return (
    <Suspense fallback={<ProductSkeleton />}>
      <ProductDetails params={params} />
    </Suspense>
  );
}

function ProductSkeleton() {
  return (
    <section className="mx-auto grid max-w-[1320px] items-start gap-[clamp(24px,5vw,72px)] px-[clamp(16px,4vw,48px)] py-10 lg:grid-cols-[1.2fr_1fr]">
      <div className="aspect-[4/5] w-full animate-pulse rounded-2xl bg-card" />
      <div className="space-y-4">
        <div className="h-4 w-32 animate-pulse rounded bg-card" />
        <div className="h-10 w-3/4 animate-pulse rounded bg-card" />
        <div className="h-64 w-full animate-pulse rounded-2xl bg-card" />
      </div>
    </section>
  );
}

async function ProductDetails({ params }: { params: PageProps<"/produk/[slug]">["params"] }) {
  const { slug } = await params;
  const [product, allProducts, taxonomy, settings, returns] = await Promise.all([
    getProduct(slug),
    getCatalog(),
    getTaxonomy(),
    getSiteSettings(),
    getReturnPolicyPage(),
  ]);
  if (!product) notFound();
  const finalSale = product.badges.includes("FINAL SALE");
  const others = allProducts.filter((p) => p.id !== product.id).slice(0, 8);
  const [main, ...rest] = product.images;

  const fallbackCat = mapCategoryFallback(product.category);
  const targetSlug = product.primaryCategorySlug || fallbackCat.slug;
  const primaryCategory = taxonomy.categories.find((c) => c.slug === targetSlug) ?? {
    slug: fallbackCat.slug,
    name: fallbackCat.name,
  };
  const linkedMaterial = product.materialSlug
    ? taxonomy.materials.find((m) => m.slug === product.materialSlug)
    : undefined;
  const effectiveCare = product.care || linkedMaterial?.care || null;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://serravia.id";

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.name,
      image: product.images,
      description: product.story,
      brand: { "@type": "Brand", name: "SERRAVIA" },
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: "IDR",
        lowPrice: product.priceFrom,
        ...(product.sale?.endsAt ? { priceValidUntil: product.sale.endsAt.slice(0, 10) } : {}),
        availability: product.totalAvailable > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Beranda", item: siteUrl },
        { "@type": "ListItem", position: 2, name: primaryCategory.name, item: `${siteUrl}/kategori/${primaryCategory.slug}` },
        { "@type": "ListItem", position: 3, name: product.name, item: `${siteUrl}/produk/${product.slug}` },
      ],
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <section className="mx-auto grid max-w-[1320px] items-start gap-[clamp(24px,5vw,72px)] px-[clamp(16px,4vw,48px)] py-10 lg:grid-cols-[1.2fr_1fr]">
        <div className="grid grid-cols-2 gap-3">
          {main && (
            <Image src={main} alt={product.name} width={900} height={1125} priority sizes="(max-width: 1024px) 100vw, 55vw"
              className="col-span-2 aspect-[4/5] w-full rounded-2xl object-cover" />
          )}
          {rest.map((src, i) => (
            <Image key={src + i} src={src} alt={`${product.name}, foto ${i + 2}`} width={450} height={600} sizes="(max-width: 1024px) 50vw, 28vw"
              className="aspect-[3/4] w-full rounded-2xl object-cover" />
          ))}
        </div>

        <div className="lg:sticky lg:top-24">
          <nav aria-label="Breadcrumb" className="mb-2 text-[13px] text-muted">
            <Link href="/" className="hover:text-ink">Beranda</Link>
            {" / "}
            <Link href={`/kategori/${primaryCategory.slug}`} className="hover:text-ink">{primaryCategory.name}</Link>
            {" / "}
            <span className="text-ink">{product.name}</span>
          </nav>
          <h1 className="mb-3 font-serif text-[clamp(32px,3.6vw,46px)] leading-[1.08]">{product.name}</h1>
          {finalSale && (
            <p className="mb-3 text-[13px] text-muted">
              <strong className="font-medium text-ink">Final Sale.</strong> Tidak dapat ditukar atau dikembalikan, kecuali rusak atau salah kirim.
            </p>
          )}
          <ProductForm product={product} sizeOrder={taxonomy.sizes} colorSwatches={taxonomy.colors} />
          <div className="mt-8">
            <Details title="Cerita produk" open>{product.story}</Details>
            {product.fitNotes && <Details title="Ukuran dan potongan">{product.fitNotes}</Details>}
            {(product.material || effectiveCare || linkedMaterial) && (
              <Details title="Bahan dan perawatan">
                <span>{[product.material, effectiveCare].filter(Boolean).join(". ")}</span>
                {linkedMaterial && (
                  <Link
                    href={`/koleksi?material=${encodeURIComponent(linkedMaterial.slug)}`}
                    className="mt-2 block text-xs font-medium text-ink underline underline-offset-4 hover:text-gold"
                  >
                    Lihat semua {linkedMaterial.name}
                  </Link>
                )}
              </Details>
            )}
            <Details title="Pengiriman dan pembayaran">
              Dikirim dari Jakarta Utara. Ongkir dihitung otomatis saat checkout. Pembayaran dengan QRIS atau transfer bank.
              <FreeShippingNote fs={settings.promotions.freeShipping} />
            </Details>
            <Details title="Pengembalian dan penukaran">
              {finalSale
                ? "Produk Final Sale tidak dapat ditukar atau dikembalikan, kecuali rusak atau salah kirim."
                : fillPlaceholders(returns.page.summary, returns.policy, returns.contact, "plain")}{" "}
              <Link href="/kebijakan-pengembalian" className="text-ink underline underline-offset-4 hover:text-gold">
                Lihat kebijakan pengembalian
              </Link>
            </Details>
          </div>
        </div>
      </section>
      {others.length > 0 && (
        <section className="mx-auto max-w-[1320px] px-[clamp(16px,4vw,48px)] py-[clamp(48px,7vw,96px)]">
          <ProductRail products={others} title="Lengkapi tampilan" />
        </section>
      )}
    </>
  );
}

function Details({ title, children, open }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group border-t border-line py-4 last:border-b">
      <summary className="flex cursor-pointer list-none justify-between font-medium after:text-muted after:content-['+'] group-open:after:content-['–']">
        {title}
      </summary>
      <p className="mt-2.5 text-[15px] text-muted">{children}</p>
    </details>
  );
}
