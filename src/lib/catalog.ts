import { cacheLife, cacheTag } from "next/cache";
import { getPublicSupabase } from "./supabase/public";
import { SAMPLE_CATALOG } from "./sample-catalog";
import type { Product, Variant } from "./types";

/** Tag cache katalog. /api/revalidate memanggil revalidateTag(CATALOG_TAG). */
export const CATALOG_TAG = "catalog";

type CatalogRow = {
  product_id: string;
  slug: string;
  name: string;
  subtitle: string | null;
  category: string;
  story: string;
  material: string | null;
  care: string | null;
  fit_notes: string | null;
  badges: string[] | null;
  image_urls: string[] | null;
  price_from: number | string | null;
  compare_at_price: number | string | null;
  total_available: number;
  try_on_enabled: boolean;
  seo_title: string | null;
  seo_description: string | null;
  category_slugs?: string[] | null;
  primary_category_slug?: string | null;
  category_positions?: Record<string, number> | null;
  material_slug?: string | null;
  material_name?: string | null;
  variants: { variant_id: string; sku: string; name: string; attributes: Record<string, string> | null; image_url: string | null; price: number | string }[] | null;
};

type StockRow = { variant_id: string; available: number };

function toProduct(r: CatalogRow, stock: Map<string, number>): Product {
  const variants: Variant[] = (r.variants ?? []).map((v) => ({
    id: v.variant_id,
    sku: v.sku,
    name: v.name,
    attributes: v.attributes ?? {},
    imageUrl: v.image_url,
    price: Number(v.price),
    available: stock.get(v.variant_id) ?? 0,
  }));
  return {
    id: r.product_id,
    slug: r.slug,
    name: r.name,
    subtitle: r.subtitle,
    category: r.category,
    story: r.story,
    material: r.material,
    care: r.care,
    fitNotes: r.fit_notes,
    badges: r.badges ?? [],
    images: r.image_urls ?? [],
    priceFrom: Number(r.price_from ?? 0),
    compareAtPrice: r.compare_at_price == null ? null : Number(r.compare_at_price),
    totalAvailable: r.total_available,
    tryOnEnabled: r.try_on_enabled,
    variants,
    seoTitle: r.seo_title,
    seoDescription: r.seo_description,
    categorySlugs: r.category_slugs ?? undefined,
    primaryCategorySlug: r.primary_category_slug ?? undefined,
    categoryPositions: r.category_positions ?? undefined,
    materialSlug: r.material_slug ?? undefined,
    materialName: r.material_name ?? undefined,
  };
}

/** Semua produk yang dipublikasikan di Tokol (atau data contoh bila belum terhubung). */
export async function getCatalog(): Promise<Product[]> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");

  const sb = getPublicSupabase();
  if (!sb) return SAMPLE_CATALOG;

  const [{ data: rows, error }, { data: stock, error: stockError }] = await Promise.all([
    sb.from("storefront_catalog").select("*").order("sort_order").order("published_at", { ascending: false }),
    sb.from("storefront_variant_stock").select("variant_id, available"),
  ]);
  if (error || stockError) {
    console.error("[catalog] gagal membaca Supabase:", error?.message ?? stockError?.message);
    return [];
  }
  const stockMap = new Map((stock as StockRow[]).map((s) => [s.variant_id, s.available]));
  return (rows as CatalogRow[]).map((r) => toProduct(r, stockMap));
}

export async function getProduct(slug: string): Promise<Product | undefined> {
  return (await getCatalog()).find((p) => p.slug === slug);
}

export function isSampleCatalog() {
  return !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
}
