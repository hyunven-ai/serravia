import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { CATALOG_TAG } from "@/lib/catalog";
import { expireOrders } from "@/lib/orders";
import { getServiceSupabase } from "@/lib/supabase/server";

/**
 * Batalkan pesanan yang lewat batas bayar dan kembalikan stoknya,
 * sekaligus membersihkan event analitik yang lebih lama dari 180 hari (UU PDP).
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  const given = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  if (!secret || given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) {
    return NextResponse.json({ error: "Tidak diizinkan" }, { status: 401 });
  }
  const expired = await expireOrders();
  if (expired > 0) revalidateTag(CATALOG_TAG, "max");

  let purgedEvents = 0;
  const supabase = getServiceSupabase();
  if (supabase) {
    const { data } = await supabase.rpc("storefront_purge_events", { p_days: 180 });
    if (typeof data === "number") purgedEvents = data;
  }

  return NextResponse.json({ expired, purgedEvents });
}
