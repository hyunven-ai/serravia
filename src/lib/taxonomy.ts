import { cacheLife, cacheTag } from "next/cache";
import { getCatalog } from "./catalog";
import { getPublicSupabase } from "./supabase/public";
import {
  DEFAULT_MATERIALS,
  DEFAULT_SIZE_ORDER,
  deriveCategoriesFromProducts,
  type TaxonomyCategory,
  type TaxonomyColor,
  type TaxonomyData,
  type TaxonomyMaterial,
} from "./taxonomy-shared";

export const TAXONOMY_TAG = "taxonomy";

export * from "./taxonomy-shared";

interface CategoryPublicRow {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  image_url: string | null;
  banner_url: string | null;
  position: number;
  show_in_menu: boolean;
  seo_title: string | null;
  seo_description: string | null;
  product_count: number;
}

interface MaterialPublicRow {
  slug: string;
  name: string;
  description: string | null;
  care: string | null;
  image_url: string | null;
  product_count: number;
}

interface TaxonomyPublicRow {
  materials: MaterialPublicRow[] | null;
  colors: TaxonomyColor[] | null;
  sizes: { value: string; position: number }[] | null;
  categories_configured?: boolean | null;
}

/**
 * Membaca kategori website, material, kamus warna, dan urutan ukuran dari Supabase,
 * dengan fallback otomatis dari katalog hanya bila view error atau kategori belum pernah dikonfigurasi.
 */
export async function getTaxonomy(): Promise<TaxonomyData> {
  "use cache";
  cacheTag(TAXONOMY_TAG);
  cacheLife("hours");

  const sb = getPublicSupabase();
  if (!sb) {
    const products = await getCatalog();
    return {
      source: "fallback",
      categories: deriveCategoriesFromProducts(products),
      materials: DEFAULT_MATERIALS,
      colors: [],
      sizes: DEFAULT_SIZE_ORDER,
    };
  }

  const [catRes, taxRes] = await Promise.all([
    sb.from("storefront_categories_public").select("*").order("position").order("name"),
    sb.from("storefront_taxonomy_public").select("*").limit(1).maybeSingle(),
  ]);

  const taxRow = !taxRes.error ? (taxRes.data as TaxonomyPublicRow | null) : null;
  const categoriesConfigured = taxRow?.categories_configured;

  let source: "db" | "fallback" = "db";
  let categories: TaxonomyCategory[] = [];

  if (!catRes.error && Array.isArray(catRes.data) && (catRes.data.length > 0 || categoriesConfigured === true)) {
    categories = (catRes.data as CategoryPublicRow[]).map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      description: c.description,
      imageUrl: c.image_url,
      bannerUrl: c.banner_url,
      position: c.position,
      showInMenu: c.show_in_menu,
      seoTitle: c.seo_title,
      seoDescription: c.seo_description,
      productCount: c.product_count ?? 0,
    }));
  } else {
    source = "fallback";
    const products = await getCatalog();
    categories = deriveCategoriesFromProducts(products);
  }

  const materials: TaxonomyMaterial[] =
    !taxRes.error && Array.isArray(taxRow?.materials)
      ? taxRow.materials.map((m) => ({
          slug: m.slug,
          name: m.name,
          description: m.description,
          care: m.care,
          imageUrl: m.image_url,
          productCount: m.product_count ?? 0,
        }))
      : source === "fallback"
        ? DEFAULT_MATERIALS
        : [];

  const colors: TaxonomyColor[] = Array.isArray(taxRow?.colors) ? taxRow.colors : [];
  const dbSizes = Array.isArray(taxRow?.sizes)
    ? [...taxRow.sizes].sort((a, b) => a.position - b.position).map((s) => s.value)
    : [];

  return {
    source,
    categories,
    materials,
    colors,
    sizes: dbSizes.length > 0 ? dbSizes : DEFAULT_SIZE_ORDER,
  };
}
