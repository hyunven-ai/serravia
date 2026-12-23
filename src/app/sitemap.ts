import type { MetadataRoute } from "next";
import { getCatalog } from "@/lib/catalog";
import { getCollections } from "@/lib/collections";
import { RETURN_POLICY_SLUG, getStorefrontPage } from "@/lib/storefront-pages";
import { getTaxonomy } from "@/lib/taxonomy";

const base = process.env.NEXT_PUBLIC_SITE_URL ?? "https://serravia.id";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, taxonomy, collections, returnPage] = await Promise.all([
    getCatalog(),
    getTaxonomy(),
    getCollections(),
    getStorefrontPage(RETURN_POLICY_SLUG),
  ]);
  return [
    { url: base, priority: 1 },
    { url: `${base}/koleksi`, priority: 0.9 },
    ...taxonomy.categories.map((c) => ({ url: `${base}/kategori/${c.slug}`, priority: 0.85 })),
    ...collections.map((c) => ({ url: `${base}/koleksi/${c.slug}`, priority: 0.85 })),
    { url: `${base}/lookbook`, priority: 0.8 },
    { url: `${base}/try-on`, priority: 0.7 },
    { url: `${base}/tentang`, priority: 0.4 },
    { url: `${base}/bantuan`, priority: 0.4 },
    { url: `${base}/${RETURN_POLICY_SLUG}`, priority: 0.4, ...(returnPage ? { lastModified: returnPage.updatedAt } : {}) },
    ...products.map((p) => ({ url: `${base}/produk/${p.slug}`, priority: 0.8 })),
  ];
}
