import type { MetadataRoute } from "next";
import { getSiteSettings } from "@/lib/site-settings";

const base = process.env.NEXT_PUBLIC_SITE_URL ?? "https://serravia.id";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const { seo } = await getSiteSettings();
  if (seo.noindex) {
    return {
      rules: { userAgent: "*", disallow: "/" },
      sitemap: `${base}/sitemap.xml`,
    };
  }
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/keranjang", "/akun"] },
    sitemap: `${base}/sitemap.xml`,
  };
}
