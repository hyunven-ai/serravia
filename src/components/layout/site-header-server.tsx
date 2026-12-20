import { getSiteSettings } from "@/lib/site-settings";
import { SiteHeader } from "./site-header";

export async function SiteHeaderServer() {
  const { branding } = await getSiteSettings();
  return <SiteHeader announcement={branding.announcement} />;
}
