import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCatalog, getProduct } from "@/lib/catalog";
import { ProductForm } from "@/components/product/product-form";
import { ProductRail } from "@/components/product/product-rail";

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

export default async function ProductPage({ params }: PageProps<"/produk/[slug]">) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();
  const others = (await getCatalog()).filter((p) => p.id !== product.id).slice(0, 8);
  const [main, ...rest] = product.images;

  const jsonLd = {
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
      availability: product.totalAvailable > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };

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
            <Link href="/koleksi" className="hover:text-ink">Koleksi</Link> / {product.category}
          </nav>
          <h1 className="mb-3 font-serif text-[clamp(32px,3.6vw,46px)] leading-[1.08]">{product.name}</h1>
          <ProductForm product={product} />
          <div className="mt-8">
            <Details title="Cerita produk" open>{product.story}</Details>
            {product.fitNotes && <Details title="Ukuran dan potongan">{product.fitNotes}</Details>}
            {(product.material || product.care) && (
              <Details title="Bahan dan perawatan">{[product.material, product.care].filter(Boolean).join(". ")}</Details>
            )}
            <Details title="Pengiriman dan pembayaran">
              Dikirim dari Jakarta Utara. Ongkir dihitung otomatis saat checkout. Pembayaran dengan QRIS atau transfer bank.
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
