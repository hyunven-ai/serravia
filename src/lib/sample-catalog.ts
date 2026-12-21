import type { Product, Variant } from "./types";

/**
 * DATA CONTOH — dipakai hanya bila Supabase belum dikonfigurasi.
 * Begitu NEXT_PUBLIC_SUPABASE_URL diisi, katalog dibaca dari view storefront_catalog Tokol.
 */
const SIZES = ["XS", "S", "M", "L", "XL"];

function variants(
  base: string,
  price: number,
  colors: string[],
  stock: Record<string, number>,
): Variant[] {
  return colors.flatMap((color) =>
    SIZES.map((size) => ({
      id: `${base}-${color}-${size}`.toLowerCase(),
      sku: `${base}-${color.slice(0, 3)}-${size}`.toUpperCase(),
      name: `${color} / ${size}`,
      attributes: { Warna: color, Ukuran: size },
      imageUrl: null,
      price,
      basePrice: price,
      available: stock[size] ?? 0,
    })),
  );
}

function product(p: Omit<Product, "priceFrom" | "totalAvailable">): Product {
  return {
    ...p,
    priceFrom: Math.min(...p.variants.map((v) => v.price)),
    totalAvailable: p.variants.reduce((a, v) => a + v.available, 0),
  };
}

const H = "/images/hero-editorial.webp";
const L = "/images/lookbook-silhouette.webp";
const A = "/images/atelier-textile.webp";

export const SAMPLE_CATALOG: Product[] = [
  product({
    id: "sample-1", slug: "mantel-trench-linen", name: "Mantel Trench Linen", subtitle: "Outerwear",
    category: "Outerwear",
    story: "Trench ringan dari linen dengan bahu jatuh dan sabuk tali. Dirancang untuk cuaca tropis, dipakai terbuka atau diikat.",
    material: "100% linen", care: "Cuci tangan air dingin, jemur di tempat teduh, setrika suhu sedang.",
    fitNotes: "Potongan longgar. Model 172 cm memakai ukuran S.", badges: ["Baru"], images: [H, L, A],
    compareAtPrice: 2190000, tryOnEnabled: true, seoTitle: null, seoDescription: null,
    variants: variants("TRN", 1890000, ["Gading", "Kayu"], { XS: 2, S: 6, M: 4, L: 1 }),
  }),
  product({
    id: "sample-2", slug: "blazer-espresso", name: "Blazer Espresso", subtitle: "Outerwear", category: "Outerwear",
    story: "Blazer berstruktur lembut dengan kerah notch dan satu kancing, warna espresso yang hangat.",
    material: "Wol campuran", care: "Dry clean.", fitNotes: "Pas badan di bahu, lurus di pinggang.",
    badges: [], images: [L, A, H], compareAtPrice: null, tryOnEnabled: true, seoTitle: null, seoDescription: null,
    variants: variants("BLZ", 1650000, ["Espresso"], { S: 3, M: 5, L: 2, XL: 1 }),
  }),
  product({
    id: "sample-3", slug: "celana-sutra-gading", name: "Celana Sutra Gading", subtitle: "Bawahan", category: "Bawahan",
    story: "Celana lurus berpinggang tinggi dari sutra yang jatuh dengan tenang.",
    material: "Sutra", care: "Cuci tangan, jangan diperas.", fitNotes: null,
    badges: [], images: [H, A, L], compareAtPrice: null, tryOnEnabled: true, seoTitle: null, seoDescription: null,
    variants: variants("CLN", 1190000, ["Gading"], { XS: 1, S: 4, M: 4, L: 3, XL: 2 }),
  }),
  product({
    id: "sample-4", slug: "kemeja-sutra-champagne", name: "Kemeja Sutra Champagne", subtitle: "Atasan", category: "Atasan",
    story: "Kemeja longgar dengan kilau lembut warna champagne, mudah dipadukan.",
    material: "Sutra", care: "Cuci tangan, setrika suhu rendah.", fitNotes: null,
    badges: ["Terlaris"], images: [A, H, L], compareAtPrice: null, tryOnEnabled: true, seoTitle: null, seoDescription: null,
    variants: variants("KMJ", 990000, ["Champagne", "Putih"], { XS: 3, S: 5, M: 6, L: 2 }),
  }),
  product({
    id: "sample-5", slug: "rok-lipit-gading", name: "Rok Lipit Gading", subtitle: "Bawahan", category: "Bawahan",
    story: "Rok midi lipit yang bergerak ringan setiap melangkah.",
    material: "Poliester daur ulang", care: "Cuci mesin siklus lembut.", fitNotes: null,
    badges: [], images: [L, H, A], compareAtPrice: null, tryOnEnabled: false, seoTitle: null, seoDescription: null,
    variants: variants("ROK", 890000, ["Gading", "Hitam"], { S: 2, M: 3, L: 2 }),
  }),
  product({
    id: "sample-6", slug: "gaun-midi-kasmir", name: "Gaun Midi Kasmir", subtitle: "Gaun", category: "Gaun",
    story: "Gaun rajut kasmir halus dengan siluet kolom, hangat tanpa berat.",
    material: "Kasmir", care: "Cuci tangan air dingin, keringkan mendatar.", fitNotes: null,
    badges: ["Terbatas"], images: [A, L, H], compareAtPrice: null, tryOnEnabled: true, seoTitle: null, seoDescription: null,
    variants: variants("GWN", 2350000, ["Taupe"], { S: 2, M: 2, L: 1 }),
  }),
];
