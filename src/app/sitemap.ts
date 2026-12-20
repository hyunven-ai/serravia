import type { MetadataRoute } from "next";
import { getCatalog } from "@/lib/catalog";

const base = process.env.NEXT_PUBLIC_SITE_URL ?? "https://serravia.id";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const products = await getCatalog();
  return [
    { url: base, priority: 1 },
    { url: `${base}/koleksi`, priority: 0.9 },
    { url: `${base}/lookbook`, priority: 0.8 },
    { url: `${base}/try-on`, priority: 0.7 },
    { url: `${base}/tentang`, priority: 0.4 },
    { url: `${base}/bantuan`, priority: 0.4 },
    ...products.map((p) => ({ url: `${base}/produk/${p.slug}`, priority: 0.8 })),
  ];
}
