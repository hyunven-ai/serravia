import { cacheLife, cacheTag } from "next/cache";
import { getSiteSettings } from "./site-settings";
import {
  DEFAULT_RETURN_PAGE,
  RETURN_POLICY_SLUG,
  returnPolicySchema,
  type PageContact,
  type ReturnPolicy,
} from "./storefront-pages-shared";
import { getPublicSupabase } from "./supabase/public";

export * from "./storefront-pages-shared";

/** Tag cache halaman konten. /api/revalidate memanggil revalidateTag(PAGES_TAG). */
export const PAGES_TAG = "pages";

export interface StorefrontPage {
  slug: string;
  title: string;
  summary: string;
  body: string;
  seoTitle: string;
  seoDescription: string;
  updatedAt: string;
  policy: unknown;
}

/** Teks bawaan, dipakai bila migrasi 010 belum dijalankan atau halaman tidak ditayangkan. */
const DEFAULT_PAGES: Record<string, StorefrontPage> = {
  [RETURN_POLICY_SLUG]: { ...DEFAULT_RETURN_PAGE, slug: RETURN_POLICY_SLUG, updatedAt: "2026-12-23T00:00:00+07:00" },
};

/** Tabel/view belum ada (migrasi 010 belum dijalankan). */
const MISSING_TABLE = new Set(["42P01", "PGRST205"]);

/**
 * Halaman konten dari Tokol (view storefront_pages_public). Bila tidak ada, pakai teks bawaan;
 * null hanya untuk slug tanpa teks bawaan. Halaman lain (mis. syarat) cukup memanggil fungsi ini.
 */
export async function getStorefrontPage(slug: string): Promise<StorefrontPage | null> {
  "use cache";
  cacheTag(PAGES_TAG);

  const fallback = DEFAULT_PAGES[slug] ?? null;
  const supabase = getPublicSupabase();
  if (!supabase) {
    cacheLife("hours");
    return fallback;
  }

  const { data, error } = await supabase.from("storefront_pages_public").select("*").eq("slug", slug).limit(1).maybeSingle();
  if (error && !MISSING_TABLE.has(error.code)) {
    // Gangguan sementara: jangan simpan teks bawaan berjam-jam menggantikan teks dari Tokol.
    cacheLife("minutes");
    return fallback;
  }
  cacheLife("hours");
  if (!data) return fallback;
  return {
    slug,
    title: data.title,
    summary: data.summary ?? "",
    body: data.body_markdown,
    seoTitle: data.seo_title ?? "",
    seoDescription: data.seo_description ?? "",
    updatedAt: data.updated_at,
    policy: data.policy,
  };
}

/** Kebijakan pengembalian siap tampil: angka tervalidasi dan kontak toko. */
export async function getReturnPolicyPage(): Promise<{ page: StorefrontPage; policy: ReturnPolicy; contact: PageContact }> {
  const [page, { branding }] = await Promise.all([getStorefrontPage(RETURN_POLICY_SLUG), getSiteSettings()]);
  const parsed = returnPolicySchema.safeParse(page?.policy ?? {});
  return {
    page: page ?? DEFAULT_PAGES[RETURN_POLICY_SLUG],
    policy: parsed.success ? parsed.data : DEFAULT_RETURN_PAGE.policy,
    contact: {
      whatsapp: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || branding.contact.whatsapp,
      email: branding.contact.email,
    },
  };
}
