import { getSiteSettings } from "@/lib/site-settings";
import { SiteFooter } from "./site-footer";

export async function SiteFooterServer() {
  const { branding } = await getSiteSettings();
  return <SiteFooter footer={branding.footer} contact={branding.contact} />;
}
