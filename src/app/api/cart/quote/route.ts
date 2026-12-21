import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getLooks, sampleBundleDiscount } from "@/lib/looks";
import { isSampleCatalog } from "@/lib/catalog";
import { getServiceSupabase } from "@/lib/supabase/server";
import { parseFreeShipping, type CartQuoteResponse } from "@/lib/pricing";

const Body = z.object({
  items: z
    .array(z.object({ variantId: z.string().max(80), slug: z.string().max(120), qty: z.number().int().min(1).max(20), price: z.number().min(0) }))
    .max(20),
});

type Look = CartQuoteResponse["looks"][number];

function fallback(items: z.infer<typeof Body>["items"], discount = 0, looks: Look[] = []): CartQuoteResponse {
  return {
    priced: false,
    lines: [],
    subtotal: items.reduce((s, i) => s + i.price * i.qty, 0),
    discount,
    looks,
    freeShipping: null,
  };
}

const num = (v: unknown) => Number(v) || 0;
const mapLooks = (looks: unknown): Look[] =>
  ((looks as Look[] | null) ?? []).map((l) => ({ ...l, amount: num(l.amount), percent: num(l.percent) }));

/**
 * POST /api/cart/quote — harga terbaru per baris (diskon terjadwal), potongan "Lengkapi look",
 * dan status gratis ongkir. Hanya untuk tampilan: checkout menghitung ulang di database.
 */
export async function POST(req: NextRequest) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || parsed.data.items.length === 0) return NextResponse.json(fallback([]));
  const items = parsed.data.items;

  if (isSampleCatalog()) {
    const b = sampleBundleDiscount(await getLooks(), items);
    return NextResponse.json(fallback(items, b.discount, b.looks));
  }
  const sb = getServiceSupabase();
  if (!sb || items.some((i) => !z.uuid().safeParse(i.variantId).success)) return NextResponse.json(fallback(items));
  const pItems = items.map((i) => ({ variant_id: i.variantId, quantity: i.qty }));

  // 009: harga, look, dan gratis ongkir sekaligus.
  const quote = await sb.rpc("storefront_quote_cart", { p_items: pItems });
  if (!quote.error && quote.data) {
    const d = quote.data as {
      lines: { variant_id: string; unit_price: number | string; base_price: number | string }[];
      subtotal: number | string;
      discount: number | string;
      looks: unknown;
      free_shipping: unknown;
    };
    const res: CartQuoteResponse = {
      priced: true,
      lines: (d.lines ?? []).map((l) => ({ variantId: l.variant_id, price: num(l.unit_price), basePrice: num(l.base_price) })),
      subtotal: num(d.subtotal),
      discount: num(d.discount),
      looks: mapLooks(d.looks),
      freeShipping: parseFreeShipping(d.free_shipping),
    };
    return NextResponse.json(res);
  }

  // Migrasi 009 belum dijalankan: hanya potongan look (fitur promo mati).
  const bundle = await sb.rpc("storefront_quote_bundle", { p_items: pItems });
  if (bundle.error || !bundle.data) return NextResponse.json(fallback(items));
  const b = bundle.data as { discount: number | string; looks: unknown };
  return NextResponse.json(fallback(items, num(b.discount), mapLooks(b.looks)));
}
