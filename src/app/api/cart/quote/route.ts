import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getLooks, sampleBundleDiscount } from "@/lib/looks";
import { isSampleCatalog } from "@/lib/catalog";
import { getServiceSupabase } from "@/lib/supabase/server";

const Body = z.object({
  items: z
    .array(z.object({ variantId: z.string().max(80), slug: z.string().max(120), qty: z.number().int().min(1).max(20), price: z.number().min(0) }))
    .max(20),
});

const EMPTY = { discount: 0, looks: [] as unknown[] };

/** POST /api/cart/quote — potongan "Lengkapi look" untuk isi keranjang (hanya tampilan; checkout menghitung ulang). */
export async function POST(req: NextRequest) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || parsed.data.items.length === 0) return NextResponse.json(EMPTY);
  const items = parsed.data.items;

  if (isSampleCatalog()) {
    return NextResponse.json(sampleBundleDiscount(await getLooks(), items));
  }
  const sb = getServiceSupabase();
  if (!sb || items.some((i) => !z.uuid().safeParse(i.variantId).success)) return NextResponse.json(EMPTY);
  const { data, error } = await sb.rpc("storefront_quote_bundle", {
    p_items: items.map((i) => ({ variant_id: i.variantId, quantity: i.qty })),
  });
  if (error || !data) return NextResponse.json(EMPTY);
  const d = data as { discount: number | string; looks: { title: string; amount: number | string; percent: number | string; sets: number }[] };
  return NextResponse.json({
    discount: Number(d.discount) || 0,
    looks: (d.looks ?? []).map((l) => ({ ...l, amount: Number(l.amount), percent: Number(l.percent) })),
  });
}
