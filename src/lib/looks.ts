import { cacheLife, cacheTag } from "next/cache";
import { CATALOG_TAG, getCatalog, isSampleCatalog } from "./catalog";
import { getPublicSupabase } from "./supabase/public";
import type { Product } from "./types";

/** Satu produk di dalam look, lengkap dengan posisi titik di foto (persen). */
export type LookItem = {
  x: number;
  y: number;
  defaultVariantId: string | null;
  product: Pick<Product, "id" | "slug" | "name" | "images" | "priceFrom" | "compareAtPrice" | "variants">;
};

export type Look = {
  slug: string;
  title: string;
  subtitle: string | null;
  image: string;
  discountPercent: number;
  items: LookItem[];
};

type LookRow = {
  slug: string;
  title: string;
  subtitle: string | null;
  image_url: string;
  bundle_discount_percent: number | string;
  position: number;
  items: { product_id: string; slug: string; default_variant_id: string | null; x: number | string; y: number | string }[];
};

/** Look contoh selama Supabase belum terhubung (memakai produk contoh). */
const SAMPLE_LOOKS: { slug: string; title: string; subtitle: string; image: string; discountPercent: number; items: [string, number, number][] }[] = [
  {
    slug: "pagi-di-atelier",
    title: "Pagi di Atelier",
    subtitle: "Trench linen dan celana sutra untuk hari kerja yang tenang.",
    image: "/images/hero-editorial.webp",
    discountPercent: 10,
    items: [["mantel-trench-linen", 46, 34], ["celana-sutra-gading", 52, 72]],
  },
  {
    slug: "siluet-espresso",
    title: "Siluet Espresso",
    subtitle: "Blazer berstruktur dengan rok lipit yang ringan.",
    image: "/images/lookbook-silhouette.webp",
    discountPercent: 10,
    items: [["blazer-espresso", 50, 32], ["rok-lipit-gading", 50, 66]],
  },
  {
    slug: "tekstur-jujur",
    title: "Tekstur yang Jujur",
    subtitle: "Sutra champagne dan gaun kasmir untuk malam hari.",
    image: "/images/atelier-textile.webp",
    discountPercent: 15,
    items: [["kemeja-sutra-champagne", 38, 40], ["gaun-midi-kasmir", 64, 58]],
  },
];

function pick(p: Product): LookItem["product"] {
  return { id: p.id, slug: p.slug, name: p.name, images: p.images, priceFrom: p.priceFrom, compareAtPrice: p.compareAtPrice, variants: p.variants };
}

/** Semua look yang tayang, dengan produk lengkap (stok & varian dari katalog). */
export async function getLooks(): Promise<Look[]> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");

  const catalog = await getCatalog();
  const bySlug = new Map(catalog.map((p) => [p.slug, p]));

  if (isSampleCatalog()) {
    return SAMPLE_LOOKS.map((l) => ({
      slug: l.slug,
      title: l.title,
      subtitle: l.subtitle,
      image: l.image,
      discountPercent: l.discountPercent,
      items: l.items.flatMap(([slug, x, y]) => {
        const p = bySlug.get(slug);
        return p ? [{ x, y, defaultVariantId: null, product: pick(p) }] : [];
      }),
    }));
  }

  const sb = getPublicSupabase();
  if (!sb) return [];
  const { data, error } = await sb.from("storefront_looks_public").select("*").order("position");
  if (error) {
    // Migrasi 004 belum dijalankan: tampilkan beranda tanpa runway.
    console.error("[looks] gagal membaca Supabase:", error.message);
    return [];
  }
  return (data as LookRow[])
    .map((l) => ({
      slug: l.slug,
      title: l.title,
      subtitle: l.subtitle,
      image: l.image_url,
      discountPercent: Number(l.bundle_discount_percent) || 0,
      items: (l.items ?? []).flatMap((i) => {
        const p = bySlug.get(i.slug);
        return p ? [{ x: Number(i.x), y: Number(i.y), defaultVariantId: i.default_variant_id, product: pick(p) }] : [];
      }),
    }))
    .filter((l) => l.items.length > 0);
}

/**
 * Hitung diskon "Lengkapi look" untuk data contoh (logika sama dengan storefront_bundle_discount di database).
 * Di mode Supabase, diskon resmi selalu dihitung database saat checkout.
 */
export function sampleBundleDiscount(looks: Look[], items: { slug: string; qty: number; price: number }[]) {
  const cart = new Map<string, { qty: number; price: number }>();
  for (const i of items) {
    const c = cart.get(i.slug);
    cart.set(i.slug, { qty: (c?.qty ?? 0) + i.qty, price: Math.min(c?.price ?? Infinity, i.price) });
  }
  let discount = 0;
  const applied: { slug: string; title: string; sets: number; percent: number; amount: number }[] = [];
  for (const l of [...looks].filter((x) => x.discountPercent > 0 && x.items.length >= 2).sort((a, b) => b.discountPercent - a.discountPercent)) {
    const sets = Math.min(...l.items.map((i) => cart.get(i.product.slug)?.qty ?? 0));
    if (sets <= 0) continue;
    const base = l.items.reduce((s, i) => s + (cart.get(i.product.slug)?.price ?? 0), 0);
    const amount = Math.round((base * sets * l.discountPercent) / 100);
    discount += amount;
    applied.push({ slug: l.slug, title: l.title, sets, percent: l.discountPercent, amount });
    for (const i of l.items) {
      const c = cart.get(i.product.slug);
      if (c) c.qty -= sets;
    }
  }
  return { discount, looks: applied };
}
