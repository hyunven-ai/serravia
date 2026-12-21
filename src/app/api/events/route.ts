import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getServiceSupabase } from "@/lib/supabase/server";

const EVENT_NAMES = [
  "page_view",
  "view_item",
  "add_to_cart",
  "remove_from_cart",
  "view_cart",
  "begin_checkout",
  "add_shipping_info",
  "place_order",
  "payment_paid",
  "look_view",
  "look_open_panel",
  "look_add_all",
  "try_on_start",
  "chat_open",
  "add_to_wishlist",
  "filter_apply",
  "category_menu_open",
] as const;

const eventSchema = z.object({
  session_id: z.uuid(),
  visitor_id: z.uuid().optional(),
  event: z.enum(EVENT_NAMES),
  path: z.string().max(240).optional(),
  product_id: z.uuid().optional(),
  variant_id: z.uuid().optional(),
  look_slug: z.string().max(100).optional(),
  order_number: z.string().max(60).optional(),
  value: z.number().finite().min(0).max(1_000_000_000).optional(),
  quantity: z.number().int().min(1).max(999).optional(),
  props: z
    .record(z.string().max(40), z.union([z.string().max(200), z.number().finite(), z.boolean()]))
    .optional()
    .refine((p) => !p || JSON.stringify(p).length <= 2048, "props terlalu besar"),
  referrer_host: z.string().max(120).optional(),
  utm_source: z.string().max(80).optional(),
  utm_medium: z.string().max(80).optional(),
  utm_campaign: z.string().max(100).optional(),
});

const batchSchema = z.array(eventSchema).min(1).max(20);

const BOT_RE = /bot|crawler|spider|headless|slurp|bingpreview|lighthouse/i;

function detectDevice(ua: string): "mobile" | "tablet" | "desktop" {
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua)) return "tablet";
  if (/mobile|iphone|ipod|android.*mobile|windows phone/i.test(ua)) return "mobile";
  return "desktop";
}

async function resolveOrgId(supabase: NonNullable<ReturnType<typeof getServiceSupabase>>): Promise<string | null> {
  if (process.env.SERRAVIA_ORG_ID) return process.env.SERRAVIA_ORG_ID;
  const { data } = await supabase
    .from("marketplace_connections")
    .select("organization_id")
    .eq("provider", "website")
    .eq("status", "CONNECTED")
    .limit(1)
    .maybeSingle();
  return data?.organization_id ?? null;
}

export async function POST(req: NextRequest) {
  try {
    const ua = req.headers.get("user-agent") ?? "";
    if (BOT_RE.test(ua)) {
      return new NextResponse(null, { status: 204 });
    }

    const ip = clientIp(req.headers);
    if (!rateLimit(`events:${ip}`, 120, 60_000)) {
      return new NextResponse(null, { status: 204 });
    }

    const raw = await req.json().catch(() => null);
    const parsed = batchSchema.safeParse(raw);
    if (!parsed.success) {
      return new NextResponse(null, { status: 204 });
    }

    const supabase = getServiceSupabase();
    if (!supabase) {
      return new NextResponse(null, { status: 204 });
    }

    const orgId = await resolveOrgId(supabase);
    if (!orgId) {
      return new NextResponse(null, { status: 204 });
    }

    const device = detectDevice(ua);
    const rows = parsed.data.map((ev) => ({
      organization_id: orgId,
      session_id: ev.session_id,
      visitor_id: ev.visitor_id ?? null,
      event: ev.event,
      path: ev.path ?? null,
      product_id: ev.product_id ?? null,
      variant_id: ev.variant_id ?? null,
      look_slug: ev.look_slug ?? null,
      order_number: ev.order_number ?? null,
      value: ev.value ?? null,
      quantity: ev.quantity ?? null,
      props: ev.props ?? {},
      referrer_host: ev.referrer_host ?? null,
      utm_source: ev.utm_source ?? null,
      utm_medium: ev.utm_medium ?? null,
      utm_campaign: ev.utm_campaign ?? null,
      device,
    }));

    await supabase.from("storefront_events").insert(rows);
  } catch {
    // Selalu kembalikan 204 agar tidak mengganggu pengalaman pembeli
  }

  return new NextResponse(null, { status: 204 });
}
