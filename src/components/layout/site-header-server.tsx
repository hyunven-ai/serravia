import { getCatalog } from "@/lib/catalog";
import { getSiteSettings } from "@/lib/site-settings";
import { getTaxonomy } from "@/lib/taxonomy";
import { SiteHeader } from "./site-header";

export async function SiteHeaderServer() {
  const [{ branding, navigation }, products, taxonomy] = await Promise.all([
    getSiteSettings(),
    getCatalog(),
    getTaxonomy(),
  ]);
  return (
    <SiteHeader
      announcement={branding.announcement}
      navigation={navigation}
      products={products}
      categories={taxonomy.categories}
      materials={taxonomy.materials}
    />
  );
}
