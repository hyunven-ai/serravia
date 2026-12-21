import { cacheLife, cacheTag } from "next/cache";
import { getCatalog } from "./catalog";
import { getPublicSupabase } from "./supabase/public";
import { TAXONOMY_TAG } from "./taxonomy";

export interface StorefrontCollection {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  imageUrl: string | null;
  kind: "manual" | "new_arrivals" | "on_sale" | "best_sellers";
  position: number;
  showOnHome: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  productSlugs: string[];
}

interface CollectionPublicRow {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  image_url: string | null;
  kind: "manual" | "new_arrivals" | "on_sale" | "best_sellers";
  position: number;
  show_on_home: boolean;
  seo_title: string | null;
  seo_description: string | null;
  product_slugs: string[] | null;
}

/**
 * Membaca koleksi kurasi dari view publik storefront_collections_public.
 * Fallback: satu koleksi "Koleksi Perdana" dari katalog aktif bila view belum tersedia/kosong.
 */
export async function getCollections(): Promise<StorefrontCollection[]> {
  "use cache";
  cacheTag(TAXONOMY_TAG);
  cacheLife("hours");

  const sb = getPublicSupabase();
  if (sb) {
    const { data, error } = await sb
      .from("storefront_collections_public")
      .select("*")
      .order("position")
      .order("title");

    if (!error && Array.isArray(data) && data.length > 0) {
      return (data as CollectionPublicRow[]).map((c) => ({
        id: c.id,
        slug: c.slug,
        title: c.title,
        subtitle: c.subtitle,
        imageUrl: c.image_url,
        kind: c.kind,
        position: c.position,
        showOnHome: c.show_on_home,
        seoTitle: c.seo_title,
        seoDescription: c.seo_description,
        productSlugs: c.product_slugs ?? [],
      }));
    }
  }

  const products = await getCatalog();
  return [
    {
      id: "koleksi-perdana",
      slug: "koleksi-perdana",
      title: "Koleksi Perdana",
      subtitle: "Geser untuk melihat semua. Arahkan kursor untuk tampilan kedua dan pilih ukuran langsung dari kartu.",
      imageUrl: null,
      kind: "manual",
      position: 0,
      showOnHome: true,
      seoTitle: null,
      seoDescription: null,
      productSlugs: products.map((p) => p.slug),
    },
  ];
}
