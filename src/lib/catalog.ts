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
  size_chart?: { columns?: string[]; rows?: string[][]; image_url?: string | null } | null;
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
  variants:
    | {
        variant_id: string;
        sku: string;
        name: string;
        attributes: Record<string, string> | null;
        image_url: string | null;
        price: number | string;
        /** 009: harga setelah diskon (null bila tidak ada diskon yang berlaku). */
        sale_price?: number | string | null;
      }[]
    | null;
  // 009: diskon terjadwal (tidak ada sebelum migrasi dijalankan)
  sale_percent?: number | string | null;
  sale_starts_at?: string | null;
  sale_ends_at?: string | null;
  sale_active?: boolean | null;
};

type StockRow = { variant_id: string; available: number };

function toProduct(r: CatalogRow, stock: Map<string, number>): Product {
  const variants: Variant[] = (r.variants ?? []).map((v) => {
    const base = Number(v.price);
    const sale = v.sale_price == null ? null : Number(v.sale_price);
    return {
      id: v.variant_id,
      sku: v.sku,
      name: v.name,
      attributes: v.attributes ?? {},
      imageUrl: v.image_url,
      // Harga diskon dihitung database (storefront_effective_price), sama dengan yang ditagih checkout.
      price: sale != null && sale < base ? sale : base,
      basePrice: base,
      available: stock.get(v.variant_id) ?? 0,
    };
  });
  const salePercent = Number(r.sale_percent ?? 0);
  const onSale = Boolean(r.sale_active) && salePercent > 0 && variants.some((v) => v.price < v.basePrice);
  const sizeGuideImage = r.size_chart?.image_url || null;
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
    sizeChart: r.size_chart?.columns?.length && r.size_chart.rows?.length
      ? { columns: r.size_chart.columns, rows: r.size_chart.rows }
      : null,
    sizeGuideImage,
    badges: r.badges ?? [],
    images: (r.image_urls ?? []).filter((src) => src !== sizeGuideImage),
    priceFrom: variants.length ? Math.min(...variants.map((v) => v.price)) : Number(r.price_from ?? 0),
    compareAtPrice: r.compare_at_price == null ? null : Number(r.compare_at_price),
    sale: onSale ? { percent: salePercent, startsAt: r.sale_starts_at ?? null, endsAt: r.sale_ends_at ?? null } : null,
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

  const sb = getPublicSupabase();
  if (!sb) {
    cacheLife("hours");
    return SAMPLE_CATALOG;
  }

  const [{ data: rows, error }, { data: stock, error: stockError }] = await Promise.all([
    sb.from("storefront_catalog").select("*").order("sort_order").order("published_at", { ascending: false }),
    sb.from("storefront_variant_stock").select("variant_id, available"),
  ]);
  if (error || stockError) {
    console.error("[catalog] gagal membaca Supabase:", error?.message ?? stockError?.message);
    cacheLife("minutes");
    return [];
  }
  const stockMap = new Map((stock as StockRow[]).map((s) => [s.variant_id, s.available]));
  const catalogRows = rows as CatalogRow[];

  // Diskon terjadwal mulai/berakhir pada jam tertentu: muat ulang katalog tepat setelah
  // batas terdekat (maks. 1 jam) supaya harga di halaman sama dengan yang ditagih checkout.
  const now = Date.now();
  const nextBoundary = catalogRows
    .flatMap((r) => (Number(r.sale_percent ?? 0) > 0 ? [r.sale_starts_at, r.sale_ends_at] : []))
    .map((t) => (t ? new Date(t).getTime() : NaN))
    .filter((t) => Number.isFinite(t) && t > now)
    .reduce((min, t) => Math.min(min, t), Infinity);
  const untilBoundary = Math.ceil((nextBoundary - now) / 1000) + 5;
  if (untilBoundary < 3600) {
    cacheLife({ revalidate: Math.max(60, untilBoundary), expire: 86400 });
  } else {
    cacheLife("hours");
  }
  return catalogRows.map((r) => toProduct(r, stockMap));
}

export async function getProduct(slug: string): Promise<Product | undefined> {
  return (await getCatalog()).find((p) => p.slug === slug);
}

export function isSampleCatalog() {
  return !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
}
