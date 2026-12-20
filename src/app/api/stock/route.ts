import { NextResponse, type NextRequest } from "next/server";
import { connection } from "next/server";
import { getPublicSupabase } from "@/lib/supabase/public";
import { SAMPLE_CATALOG } from "@/lib/sample-catalog";

/** Stok live per varian untuk satu produk (tidak di-cache). GET /api/stock?product=<uuid> */
export async function GET(req: NextRequest) {
  await connection();
  const productId = req.nextUrl.searchParams.get("product");
  if (!productId) return NextResponse.json({ error: "product wajib diisi" }, { status: 400 });

  const sb = getPublicSupabase();
  if (!sb) {
    const p = SAMPLE_CATALOG.find((x) => x.id === productId);
    return NextResponse.json({ stock: Object.fromEntries((p?.variants ?? []).map((v) => [v.id, v.available])) });
  }
  const { data, error } = await sb.from("storefront_variant_stock").select("variant_id, available").eq("product_id", productId);
  if (error) return NextResponse.json({ error: "Gagal membaca stok" }, { status: 502 });
  return NextResponse.json(
    { stock: Object.fromEntries(data.map((r) => [r.variant_id, r.available])) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
