import { cacheLife, cacheTag } from "next/cache";
import { getPublicSupabase } from "./supabase/public";
import {
  DEFAULT_SETTINGS,
  SETTINGS_TAG,
  mergeWithDefaults,
  type SiteSettings,
} from "./site-settings-defaults";

export * from "./site-settings-defaults";

/** Membaca pengaturan situs dari Supabase dengan fallback aman. */
export async function getSiteSettings(): Promise<SiteSettings> {
  "use cache";
  cacheTag(SETTINGS_TAG);
  cacheLife("hours");

  const supabase = getPublicSupabase();
  if (!supabase) return DEFAULT_SETTINGS;

  try {
    const { data, error } = await supabase
      .from("storefront_settings_public")
      // "*" supaya kolom promotions (009) ikut terbaca bila sudah ada, tanpa error bila belum.
      .select("*")
      .limit(1)
      .maybeSingle();

    if (error || !data) return DEFAULT_SETTINGS;
    return mergeWithDefaults({
      branding: data.branding,
      seo: data.seo,
      integrations: data.integrations,
      navigation: data.navigation,
      promotions: (data as { promotions?: unknown }).promotions,
    });
  } catch {
    return DEFAULT_SETTINGS;
  }
}
