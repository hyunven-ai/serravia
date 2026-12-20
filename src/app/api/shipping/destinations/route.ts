import { NextResponse, connection, type NextRequest } from "next/server";
import { searchDestinations, ShippingError } from "@/lib/shipping";
import { clientIp, rateLimit } from "@/lib/rate-limit";

/** GET /api/shipping/destinations?q=sunter — cari kelurahan/kecamatan/kode pos tujuan. */
export async function GET(req: NextRequest) {
  await connection();
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  if (q.length < 3) return NextResponse.json({ items: [] });
  if (q.length > 60) return NextResponse.json({ error: "Kata kunci terlalu panjang" }, { status: 400 });
  if (!rateLimit(`dest:${clientIp(req.headers)}`, 40, 60_000)) {
    return NextResponse.json({ error: "Terlalu banyak pencarian. Tunggu sebentar." }, { status: 429 });
  }
  try {
    return NextResponse.json({ items: await searchDestinations(q) });
  } catch (e) {
    const status = e instanceof ShippingError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Gagal mencari tujuan" }, { status });
  }
}
