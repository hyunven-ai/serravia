import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Client Supabase publik (anon key). Hanya boleh membaca view publik
 * storefront_catalog / storefront_variant_stock dan tabel yang diizinkan RLS.
 * Mengembalikan null bila env belum diisi, sehingga situs memakai data contoh.
 */
export function getPublicSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}
