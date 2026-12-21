import { getSiteSettings } from "@/lib/site-settings";
import { MobileBottomNav } from "./mobile-bottom-nav";

export async function MobileBottomNavServer() {
  const { navigation } = await getSiteSettings();
  return <MobileBottomNav slot3={navigation.bottomNav.slot3} />;
}
