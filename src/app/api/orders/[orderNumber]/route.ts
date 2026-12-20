import { NextResponse, connection, type NextRequest } from "next/server";
import { getOrderForCustomer } from "@/lib/orders";

/** GET /api/orders/SRV-xxxx?t=<token> — status pesanan untuk halaman pembayaran (polling). */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/orders/[orderNumber]">) {
  await connection();
  const { orderNumber } = await ctx.params;
  const token = req.nextUrl.searchParams.get("t") ?? "";
  try {
    const order = await getOrderForCustomer(orderNumber, token);
    if (!order) return NextResponse.json({ error: "Pesanan tidak ditemukan" }, { status: 404 });
    return NextResponse.json(
      { status: order.status, payment: order.payment?.status ?? null, trackingNumber: order.trackingNumber },
      { headers: { "cache-control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ error: "Gagal membaca pesanan" }, { status: 503 });
  }
}
