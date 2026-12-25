import Image from "next/image";
import Link from "next/link";
import { getCatalog, isSampleCatalog } from "@/lib/catalog";
import { getCollections } from "@/lib/collections";
import { rupiah } from "@/lib/format";
import { ProductRail } from "@/components/product/product-rail";
import { CompareSlider } from "@/components/home/compare-slider";
import { LookRunway } from "@/components/looks/look-runway";
import { getLooks } from "@/lib/looks";
import { getSiteSettings } from "@/lib/site-settings";
import { RETURN_POLICY_SLUG, getReturnPolicyPage, returnPolicyJsonLd } from "@/lib/storefront-pages";
import { canOptimize } from "@/lib/image-src";

const WORDS = ["Linen", "Sutra mentah", "Potongan atelier", "Kasmir lembut", "Coba dengan AI"];
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://serravia.id";

function renderHeroTitle(title: string) {
  const parts = title.split(/(\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="text-gold">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export default async function HomePage() {
  const [products, looks, settings, collections, { policy: returnPolicy }] = await Promise.all([
    getCatalog(),
    getLooks(),
    getSiteSettings(),
    getCollections(),
    getReturnPolicyPage(),
  ]);
  const bySlug = new Map(products.map((p) => [p.slug, p]));
  const homeRails = collections
    .filter((c) => c.showOnHome)
    .map((c) => ({
      ...c,
      items: c.productSlugs
        .map((s) => bySlug.get(s))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .slice(0, 8),
    }))
    .filter((c) => c.items.length >= 4)
    .slice(0, 3);
  const { hero: heroCfg, contact } = settings.branding;
  const hero =
    (heroCfg.featuredProductSlug
      ? products.find((p) => p.slug === heroCfg.featuredProductSlug)
      : undefined) ?? products[0];

  const sameAs: string[] = [];
  if (contact.instagram) sameAs.push(`https://instagram.com/${contact.instagram}`);
  if (contact.tiktok) sameAs.push(`https://tiktok.com/@${contact.tiktok}`);

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "SERRAVIA",
      url: SITE_URL,
      logo: `${SITE_URL}/brand/serravia-logo@2x.webp`,
      ...(sameAs.length > 0 ? { sameAs } : {}),
      ...(contact.email ? { email: contact.email } : {}),
      hasMerchantReturnPolicy: returnPolicyJsonLd(returnPolicy, `${SITE_URL}/${RETURN_POLICY_SLUG}`),
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "SERRAVIA",
      url: SITE_URL,
    },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />

      {/* Hero */}
      <section className="grid border-b border-line lg:min-h-[min(88vh,860px)] lg:grid-cols-[1fr_1.05fr]">
        <div className="flex flex-col justify-center px-[clamp(16px,5vw,80px)] py-14 lg:py-16">
          <p className="animate-rise mb-4 text-[13px] font-medium text-gold">{heroCfg.eyebrow}</p>
          <h1 className="animate-rise mb-6 font-serif text-[clamp(44px,6.4vw,92px)] leading-[1.02] tracking-[-0.01em] [animation-delay:.1s]">
            {renderHeroTitle(heroCfg.title)}
          </h1>
          <p className="animate-rise mb-9 max-w-[30em] text-[17px] text-muted [animation-delay:.2s]">
            {heroCfg.subtitle}
          </p>
          <div className="animate-rise flex flex-wrap gap-3 [animation-delay:.3s]">
            <Link
              href={heroCfg.primaryCta.href}
              className="inline-flex h-13 items-center rounded-full bg-ink px-7 font-medium text-ivory transition hover:-translate-y-0.5"
            >
              {heroCfg.primaryCta.label}
            </Link>
            {heroCfg.secondaryCta && (
              <Link
                href={heroCfg.secondaryCta.href}
                className="inline-flex h-13 items-center rounded-full border border-ink px-7 font-medium transition hover:-translate-y-0.5"
              >
                {heroCfg.secondaryCta.label}
              </Link>
            )}
          </div>
        </div>
        <div className="relative order-first min-h-[62vh] overflow-hidden bg-stone lg:order-none">
          <Image
            src={heroCfg.imageUrl}
            alt={heroCfg.imageAlt}
            fill
            priority
            unoptimized={!canOptimize(heroCfg.imageUrl)}
            sizes="(max-width: 1024px) 100vw, 52vw"
            className="animate-hero-zoom object-cover"
          />
          {hero && (
            <Link
              href={`/produk/${hero.slug}`}
              className="absolute bottom-6 left-6 flex max-w-[320px] items-center gap-3.5 rounded-2xl bg-ivory/95 px-4.5 py-3.5 shadow-[0_10px_30px_rgba(28,25,23,.12)]"
            >
              {hero.images[0] && (
                <Image
                  src={hero.images[0]}
                  alt=""
                  width={52}
                  height={64}
                  unoptimized={!canOptimize(hero.images[0])}
                  className="h-16 w-13 rounded-lg object-cover"
                />
              )}
              <span>
                <b className="block text-sm font-medium">{hero.name}</b>
                <span className="text-[13px] text-muted">Dikenakan model · {rupiah(hero.priceFrom)}</span>
              </span>
            </Link>
          )}
        </div>
      </section>

      {/* Pita teks berjalan */}
      <div aria-hidden className="overflow-hidden border-b border-line bg-card">
        <div className="marquee-track py-4 font-serif text-[22px] italic text-muted">
          {[...WORDS, ...WORDS].map((w, i) => (
            <span key={i} className="after:ml-12 after:text-sm after:not-italic after:text-gold after:content-['✦']">
              {w}
            </span>
          ))}
        </div>
      </div>

      {/* Pembuka Editorial 2x2 gaya Uniqlo */}
      <section className="mx-auto max-w-[1320px] px-[clamp(16px,4vw,48px)] pt-[clamp(48px,7vw,96px)]">
        <div className="reveal mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 text-[12px] font-medium uppercase tracking-[0.16em] text-gold">Koleksi Perdana</p>
            <h2 className="font-serif text-[clamp(34px,4.5vw,56px)] leading-[1.04]">
              Chapter 01: <em className="text-gold">Tenang di kota.</em>
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {["Linen", "Sutra", "Wol"].map((mat) => (
              <Link
                key={mat}
                href={`/koleksi?material=${encodeURIComponent(mat)}`}
                className="rounded-full border border-line bg-card px-4 py-1.5 text-xs font-medium text-ink transition hover:border-ink"
              >
                {mat}
              </Link>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {[
            {
              title: looks[0]?.title ?? "The City Edit",
              image: looks[0]?.image ?? "/images/hero-editorial.webp",
              href: "/lookbook",
            },
            {
              title: looks[1]?.title ?? "Siluet Espresso",
              image: looks[1]?.image ?? "/images/lookbook-silhouette.webp",
              href: "/lookbook",
            },
            {
              title: "Material Alami",
              image: "/images/atelier-textile.webp",
              href: "/koleksi?material=Linen",
            },
            {
              title: looks[2]?.title ?? "Tailoring Tenang",
              image: looks[2]?.image ?? "/images/lookbook-silhouette.webp",
              href: "/koleksi",
            },
          ].map((tile, idx) => (
            <Link
              key={`${tile.title}-${idx}`}
              href={tile.href}
              className="reveal-photo group relative aspect-[3/4] overflow-hidden rounded-2xl bg-stone"
            >
              <Image
                src={tile.image}
                alt={tile.title}
                fill
                unoptimized={!canOptimize(tile.image)}
                sizes="(max-width: 1024px) 48vw, 24vw"
                className="object-cover transition duration-700 ease-editorial group-hover:scale-[1.03]"
              />
              <span className="absolute bottom-3 left-3 rounded-full bg-ivory/92 px-3 py-1 text-xs font-medium text-ink shadow-xs backdrop-blur">
                {tile.title} →
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Rel koleksi */}
      <section id="koleksi" className="mx-auto max-w-[1320px] space-y-16 px-[clamp(16px,4vw,48px)] py-[clamp(64px,9vw,120px)]">
        {homeRails.map((rail) => (
          <ProductRail
            key={rail.id}
            products={rail.items}
            title={rail.title}
            description={
              rail.subtitle ??
              "Geser untuk melihat semua. Arahkan kursor untuk tampilan kedua dan pilih ukuran langsung dari kartu."
            }
            href={`/koleksi/${rail.slug}`}
          />
        ))}
        {isSampleCatalog() && (
          <p className="text-[13px] text-muted">
            Produk di atas adalah contoh. Hubungkan Supabase Tokol di .env.local untuk menampilkan produk asli.
          </p>
        )}
      </section>

      {/* AI Fitting Room */}
      <section className="mx-auto max-w-[1320px] px-[clamp(16px,4vw,48px)] pb-[clamp(64px,9vw,120px)]">
        <div className="reveal grid overflow-hidden rounded-[28px] bg-ink text-[#EEE8DD] lg:grid-cols-2">
          <div className="p-[clamp(32px,6vw,80px)]">
            <h2 className="font-serif text-[clamp(34px,4.4vw,56px)] leading-[1.05] text-ivory">
              AI Fitting Room, <em className="text-gold">coba sebelum membeli.</em>
            </h2>
            <p className="mt-3 text-[#B9B1A6]">
              Unggah satu foto badan, pilih produk, dan lihat bagaimana potongannya jatuh di tubuh Anda dalam hitungan detik.
            </p>
            <ol className="my-8 grid gap-4.5">
              {[
                ["Unggah foto", "Berdiri tegak, cahaya terang. Dihapus otomatis setelah 24 jam."],
                ["Pilih busana", "Semua produk bertanda “Coba AI” bisa dicoba."],
                ["Lihat dan pilih ukuran", "Bandingkan hasil, lalu masukkan ke keranjang dari layar yang sama."],
              ].map(([t, d], i) => (
                <li key={t} className="grid grid-cols-[44px_1fr] gap-4">
                  <b className="grid size-11 place-items-center rounded-full border border-gold/60 font-serif text-lg font-medium text-gold">
                    {i + 1}
                  </b>
                  <span>
                    <strong className="block font-medium text-ivory">{t}</strong>
                    <span className="text-sm text-[#B9B1A6]">{d}</span>
                  </span>
                </li>
              ))}
            </ol>
            <Link
              href="/try-on"
              className="inline-flex h-13 items-center rounded-full bg-gold px-7 font-medium text-white transition hover:-translate-y-0.5"
            >
              Coba sekarang
            </Link>
          </div>
          <CompareSlider before="/images/lookbook-silhouette.webp" after="/images/hero-editorial.webp" />
        </div>
      </section>

      {/* Lookbook: runway "Coba Look-nya" */}
      <div id="lookbook" className="scroll-mt-24">
        <LookRunway looks={looks} />
      </div>

      <section className="mx-auto max-w-[1320px] px-[clamp(16px,4vw,48px)] py-[clamp(48px,7vw,96px)]">
        <div className="reveal-grid grid gap-5 md:grid-cols-3">
          {[
            ["Material alami", "Linen, sutra, dan kasmir yang dipilih untuk iklim tropis."],
            ["Stok selalu akurat", "Satu stok untuk website dan semua marketplace, diperbarui real-time."],
            ["Coba dulu dengan AI", "Kurangi retur karena ukuran dengan melihat hasilnya lebih dulu."],
          ].map(([t, d]) => (
            <div key={t}>
              <h3 className="mb-1.5 font-serif text-[22px] font-medium">{t}</h3>
              <p className="text-[15px] text-muted">{d}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
