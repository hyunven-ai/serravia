import { after, NextResponse, type NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { CATALOG_TAG } from "@/lib/catalog";
import { checkoutSchema, CheckoutError, placeOrder } from "@/lib/orders";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { notifyNewOrder } from "@/lib/telegram";

/** POST /api/checkout — buat pesanan (status menunggu pembayaran) dan reservasi stok. */
export async function POST(req: NextRequest) {
  if (!rateLimit(`checkout:${clientIp(req.headers)}`, 6, 10 * 60_000)) {
    return NextResponse.json({ error: "Terlalu banyak percobaan checkout. Coba lagi 10 menit lagi." }, { status: 429 });
  }
  const parsed = checkoutSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json({ error: first?.message ?? "Data tidak valid", field: first?.path.join(".") }, { status: 400 });
  }
  try {
    const order = await placeOrder(parsed.data);
    // Stok berubah: perbarui katalog (jumlah tersedia) di permintaan berikutnya.
    revalidateTag(CATALOG_TAG, "max");
    // Dikirim setelah respons, jadi pembeli tidak menunggu Telegram.
    after(() => notifyNewOrder(order.orderNumber));
    return NextResponse.json(order, { status: 201 });
  } catch (e) {
    if (e instanceof CheckoutError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: "Pesanan gagal dibuat. Coba lagi." }, { status: 500 });
  }
}
