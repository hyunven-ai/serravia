const SUPABASE_HOST = (() => {
  try {
    return process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname : null;
  } catch {
    return null;
  }
})();

/**
 * next/image hanya mengoptimasi gambar lokal (/images/...) dan Supabase Storage publik (lihat next.config.ts).
 * Foto dari host lain (mis. URL yang ditempel admin di Tokol) tetap tampil, tapi tanpa optimasi.
 */
export function canOptimize(src: string): boolean {
  if (src.startsWith("/")) return true;
  try {
    const u = new URL(src);
    return u.protocol === "https:" && u.hostname === SUPABASE_HOST && u.pathname.startsWith("/storage/v1/object/public/");
  } catch {
    return false;
  }
}
