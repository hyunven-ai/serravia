import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Client service role. HANYA untuk Route Handler / Server Action
 * (waitlist, checkout, try-on). Jangan pernah diimpor dari komponen client.
 */
export function getServiceSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}
