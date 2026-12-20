import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { cartItemsSchema, CheckoutError, ratesForCart } from "@/lib/orders";
import { ShippingError } from "@/lib/shipping";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const Body = z.object({ destinationId: z.string().regex(/^\d{1,10}$/), items: cartItemsSchema });

/** POST /api/shipping/rates — tarif semua kurir untuk isi keranjang ke tujuan tertentu. */
export async function POST(req: NextRequest) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Data tidak valid" }, { status: 400 });
  if (!rateLimit(`rates:${clientIp(req.headers)}`, 20, 60_000)) {
    return NextResponse.json({ error: "Terlalu banyak permintaan. Tunggu sebentar." }, { status: 429 });
  }
  try {
    const { weight, rates } = await ratesForCart(parsed.data.destinationId, parsed.data.items);
    return NextResponse.json({ weight, rates });
  } catch (e) {
    const status = e instanceof ShippingError || e instanceof CheckoutError ? e.status : 500;
    if (status === 500) console.error(e);
    return NextResponse.json({ error: e instanceof Error && status !== 500 ? e.message : "Gagal menghitung ongkir" }, { status });
  }
}
