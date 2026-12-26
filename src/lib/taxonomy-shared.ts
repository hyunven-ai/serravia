import type { Product } from "./types";

export interface TaxonomyCategory {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  bannerUrl: string | null;
  position: number;
  showInMenu: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  productCount: number;
}

export interface TaxonomyColor {
  value: string;
  label: string | null;
  hex: string;
  family: string | null;
  position: number;
}

export interface TaxonomyMaterial {
  slug: string;
  name: string;
  description: string | null;
  care: string | null;
  imageUrl: string | null;
  productCount: number;
}

export interface TaxonomyData {
  source: "db" | "fallback";
  categories: TaxonomyCategory[];
  materials: TaxonomyMaterial[];
  colors: TaxonomyColor[];
  sizes: string[];
}

export const DEFAULT_MATERIALS: TaxonomyMaterial[] = [
  { slug: "linen", name: "Linen", description: null, care: null, imageUrl: "/images/hero-editorial.webp", productCount: 1 },
  { slug: "sutra", name: "Sutra", description: null, care: null, imageUrl: "/images/atelier-textile.webp", productCount: 1 },
  { slug: "wol", name: "Wol", description: null, care: null, imageUrl: "/images/lookbook-silhouette.webp", productCount: 1 },
];

export const DEFAULT_SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "All Size", "All"];

/**
 * Peta fallback warna bawaan (PRD 7), dicocokkan dengan bulatan warna di foto produk.
 * Nama yang tidak ada di sini tetap mendapat bulatan dari foto variannya (lihat ColorDot).
 */
const DEFAULT_COLOR_HEX: Record<string, string> = {
  hitam: "#1C1917",
  black: "#1C1917",
  "putih bw": "#F0E6DA",
  "broken white": "#F0E6DA",
  putih: "#FAF9F6",
  white: "#FAF9F6",
  ivory: "#F7F4EC",
  gading: "#F7F4EC",
  natural: "#E3D8C4",
  sand: "#D9C9AD",
  krem: "#EAE2D6",
  cream: "#EAE2D6",
  beige: "#DCCBB2",
  khaki: "#B5A27F",
  mocca: "#8F6F5A",
  mocha: "#8F6F5A",
  milo: "#8A6A55",
  coklat: "#CAA988",
  cokelat: "#CAA988",
  coffee: "#3B271E",
  espresso: "#3B2820",
  abu: "#696461",
  "abu abu": "#696461",
  grey: "#9E9B95",
  gray: "#9E9B95",
  navy: "#1C2238",
  biru: "#2F5D9B",
  denim: "#4A6484",
  tosca: "#3E9C95",
  hijau: "#3F7350",
  army: "#4F5338",
  olive: "#6B6A3F",
  sage: "#A3AE95",
  mint: "#B5DCCB",
  kuning: "#F2CB4C",
  lemon: "#FCE387",
  mustard: "#C9972F",
  orange: "#DD7A36",
  oranye: "#DD7A36",
  terracotta: "#B5603F",
  peach: "#F3BFA0",
  salem: "#DE8871",
  pink: "#EBA9B8",
  "dusty pink": "#CFA09C",
  fuchsia: "#BC2C61",
  fuschia: "#BC2C61",
  fuksia: "#BC2C61",
  merah: "#B3262B",
  bata: "#61201C",
  maroon: "#5D1721",
  burgundy: "#5A1A2B",
  plum: "#381728",
  ungu: "#6C4483",
  lilac: "#C2AFD3",
  lavender: "#BDB0D6",
};

/** Samakan penulisan: "Abu-Abu", "abu abu", dan " ABU  ABU " dianggap sama. */
function normalizeColorName(value: string): string {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

const CATEGORY_NAME_MAP: Record<string, { name: string; slug: string; position: number }> = {
  outerwear: { name: "Luaran", slug: "luaran", position: 1 },
  luaran: { name: "Luaran", slug: "luaran", position: 1 },
  tops: { name: "Atasan", slug: "atasan", position: 2 },
  atasan: { name: "Atasan", slug: "atasan", position: 2 },
  bottoms: { name: "Bawahan", slug: "bawahan", position: 3 },
  bawahan: { name: "Bawahan", slug: "bawahan", position: 3 },
  dresses: { name: "Dress", slug: "dress", position: 4 },
  dress: { name: "Dress", slug: "dress", position: 4 },
  aksesori: { name: "Aksesori", slug: "aksesori", position: 5 },
  accessories: { name: "Aksesori", slug: "aksesori", position: 5 },
};

export function slugifyText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function mapCategoryFallback(raw: string): { name: string; slug: string; position: number } {
  const trimmed = raw.trim();
  const key = trimmed.toLowerCase();
  const mapped = CATEGORY_NAME_MAP[key];
  if (mapped) return mapped;
  return { name: trimmed, slug: slugifyText(trimmed) || "lainnya", position: 10 };
}

export function resolveColorSwatch(
  value: string,
  colors: TaxonomyColor[] = [],
): { hex: string | null; exact: boolean; label: string; family: string | null; position: number } {
  const trimmed = value.trim();
  const lower = trimmed.toLowerCase();
  const fromDb = colors.find((c) => c.value.trim().toLowerCase() === lower);
  if (fromDb) {
    return {
      hex: fromDb.hex,
      exact: true,
      label: fromDb.label?.trim() || trimmed,
      family: fromDb.family,
      position: fromDb.position,
    };
  }
  const name = normalizeColorName(trimmed);
  const base = { label: trimmed, family: null, position: 999 };
  if (Object.hasOwn(DEFAULT_COLOR_HEX, name)) return { hex: DEFAULT_COLOR_HEX[name], exact: true, ...base };
  // Nama yang mirip: pakai kata kunci terpanjang, mis. "Dusty Pink Muda" memakai "dusty pink".
  const similar = Object.keys(DEFAULT_COLOR_HEX)
    .filter((k) => ` ${name} `.includes(` ${k} `))
    .sort((a, b) => b.length - a.length)[0];
  return { hex: similar ? DEFAULT_COLOR_HEX[similar] : null, exact: false, ...base };
}

export function sortSizes(sizes: Iterable<string>, sizeOrder: string[] = DEFAULT_SIZE_ORDER): string[] {
  const order = sizeOrder.length > 0 ? sizeOrder : DEFAULT_SIZE_ORDER;
  const orderLower = order.map((s) => s.trim().toLowerCase());
  return Array.from(sizes).sort((a, b) => {
    const ia = orderLower.indexOf(a.trim().toLowerCase());
    const ib = orderLower.indexOf(b.trim().toLowerCase());
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
}

export function sortColors(colors: Iterable<string>, colorDict: TaxonomyColor[] = []): string[] {
  return Array.from(colors).sort((a, b) => {
    const sa = resolveColorSwatch(a, colorDict);
    const sb = resolveColorSwatch(b, colorDict);
    if (sa.position !== sb.position) return sa.position - sb.position;
    return a.localeCompare(b);
  });
}

export function productMatchesCategory(
  product: Product,
  categorySlugOrName: string,
  source?: "db" | "fallback",
): boolean {
  const target = categorySlugOrName.trim().toLowerCase();
  if (!target || target === "semua") return true;
  // Mode fallback (kategori belum pernah diatur di Tokol): catalog tetap mengirim category_slugs = [],
  // jadi cocokkan lewat peta products.category agar chip hasil fallback tidak kosong (A2).
  if (source !== "fallback" && (source === "db" || product.categorySlugs !== undefined)) {
    return (product.categorySlugs ?? []).some((s) => s.toLowerCase() === target);
  }
  const fb = mapCategoryFallback(product.category);
  return fb.slug === target || fb.name.toLowerCase() === target || product.category.trim().toLowerCase() === target;
}

export function colorMatchesFilter(
  variantColor: string,
  filterValue: string,
  colorSwatches: TaxonomyColor[] = [],
): boolean {
  const target = filterValue.trim().toLowerCase();
  if (!target) return true;
  const sw = resolveColorSwatch(variantColor, colorSwatches);
  if (sw.family && sw.family.trim().toLowerCase() === target) return true;
  return variantColor.trim().toLowerCase() === target || sw.label.trim().toLowerCase() === target;
}

export function productMatchesMaterial(
  product: Product,
  materialSlugOrText: string,
  materials: TaxonomyMaterial[] = [],
): boolean {
  const target = materialSlugOrText.trim().toLowerCase();
  if (!target) return true;
  const isKnownSlug = materials.some((m) => m.slug.toLowerCase() === target);
  if (product.materialSlug) {
    if (product.materialSlug.toLowerCase() === target) return true;
    if (isKnownSlug) return false;
  }
  return (product.material ?? "").toLowerCase().includes(target);
}

export function deriveCategoriesFromProducts(products: Product[]): TaxonomyCategory[] {
  const map = new Map<string, TaxonomyCategory>();
  for (const p of products) {
    if (!p.category) continue;
    const fb = mapCategoryFallback(p.category);
    const existing = map.get(fb.slug);
    if (!existing) {
      map.set(fb.slug, {
        id: fb.slug,
        slug: fb.slug,
        name: fb.name,
        description: null,
        imageUrl: p.images[0] ?? null,
        bannerUrl: null,
        position: fb.position,
        showInMenu: true,
        seoTitle: null,
        seoDescription: null,
        productCount: 1,
      });
    } else {
      existing.productCount += 1;
      if (!existing.imageUrl && p.images[0]) existing.imageUrl = p.images[0];
    }
  }
  return Array.from(map.values()).sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
}
