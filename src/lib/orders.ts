import "server-only";
import { z } from "zod";
import { getServiceSupabase } from "./supabase/server";
import { getRates, ShippingError, type ShippingRate } from "./shipping";

/** Berat default per item bila products.package_weight_grams kosong. */
const DEFAULT_WEIGHT_GRAMS = 500;
const PACKAGING_GRAMS = 100;

export class CheckoutError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export const cartItemsSchema = z
  .array(z.object({ variantId: z.uuid(), qty: z.number().int().min(1).max(20) }))
  .min(1, "Keranjang kosong.")
  .max(20);

export const checkoutSchema = z.object({
  items: cartItemsSchema,
  customer: z.object({
    name: z.string().trim().min(2, "Nama minimal 2 huruf").max(120),
    email: z.email("Email tidak valid").max(160),
    phone: z
      .string()
      .trim()
      .transform((v) => v.replace(/[\s-]/g, ""))
      .pipe(z.string().regex(/^(\+62|62|0)8\d{7,12}$/, "Nomor HP tidak valid (contoh 0812xxxx)")),
  }),
  address: z.object({
    line: z.string().trim().min(10, "Alamat terlalu pendek").max(300),
    destinationId: z.string().regex(/^\d{1,10}$/, "Pilih kelurahan/kecamatan tujuan"),
    destinationLabel: z.string().trim().min(3).max(300),
    zip: z.string().trim().max(10).optional().default(""),
  }),
  shipping: z.object({ courier: z.string().min(2).max(20), service: z.string().min(1).max(40) }),
  notes: z.string().trim().max(500).optional().default(""),
  website: z.string().max(0).optional(), // honeypot anti-bot: harus kosong
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;

function db() {
  const sb = getServiceSupabase();
  if (!sb) throw new CheckoutError("Checkout belum aktif (database belum terhubung).", 503);
  return sb;
}

/** Hitung berat total keranjang dari data Tokol (tidak memercayai data browser). */
export async function cartWeight(items: { variantId: string; qty: number }[]): Promise<number> {
  const ids = [...new Set(items.map((i) => i.variantId))];
  const { data, error } = await db()
    .from("product_variants")
    .select("id, products(package_weight_grams)")
    .in("id", ids);
  if (error) throw new Error(`Gagal membaca berat produk: ${error.message}`);
  const byId = new Map(
    (data ?? []).map((v) => {
      const p = v.products as unknown as { package_weight_grams: number | null } | null;
      return [v.id as string, p?.package_weight_grams || DEFAULT_WEIGHT_GRAMS];
    }),
  );
  return items.reduce((sum, i) => sum + (byId.get(i.variantId) ?? DEFAULT_WEIGHT_GRAMS) * i.qty, PACKAGING_GRAMS);
}

export async function ratesForCart(destinationId: string, items: { variantId: string; qty: number }[]) {
  const weight = await cartWeight(items);
  const rates = await getRates(destinationId, weight);
  return { weight, rates };
}

const RPC_ERRORS: Record<string, string> = {
  WEBSITE_BELUM_AKTIF: "Toko online belum aktif. Silakan coba lagi nanti.",
  GUDANG_UTAMA_BELUM_ADA: "Toko online belum aktif. Silakan coba lagi nanti.",
  KERANJANG_TIDAK_VALID: "Keranjang tidak valid.",
  JUMLAH_TIDAK_VALID: "Jumlah barang tidak valid.",
  KODE_UNIK_PENUH: "Sedang banyak pesanan. Coba lagi beberapa menit lagi.",
  DATA_PEMBELI_KURANG: "Lengkapi nama, email, dan nomor HP.",
  ONGKIR_TIDAK_VALID: "Ongkos kirim tidak valid. Pilih ulang kurir.",
};

function translateRpcError(message: string): CheckoutError {
  const [code, a, b] = message.split(":");
  if (code === "STOK_TIDAK_CUKUP") {
    return new CheckoutError(`Stok ${a} tidak cukup (tersisa ${b ?? 0}). Kurangi jumlahnya lalu coba lagi.`, 409);
  }
  if (code === "PRODUK_TIDAK_TERSEDIA") {
    return new CheckoutError("Ada produk di keranjang yang sudah tidak tersedia. Hapus lalu coba lagi.", 409);
  }
  return new CheckoutError(RPC_ERRORS[code] ?? "Pesanan gagal dibuat. Coba lagi.", RPC_ERRORS[code] ? 409 : 500);
}

export type PlacedOrder = { orderNumber: string; accessToken: string; total: number };

export async function placeOrder(input: CheckoutInput): Promise<PlacedOrder> {
  // Bersihkan pesanan kedaluwarsa dulu supaya stoknya kembali tersedia.
  await expireOrders().catch(() => 0);

  let rate: ShippingRate | undefined;
  let weight: number;
  try {
    const r = await ratesForCart(input.address.destinationId, input.items);
    weight = r.weight;
    rate = r.rates.find((x) => x.courier === input.shipping.courier && x.service === input.shipping.service);
  } catch (e) {
    if (e instanceof ShippingError) throw new CheckoutError(e.message, e.status);
    throw e;
  }
  if (!rate) throw new CheckoutError("Layanan kurir yang dipilih tidak tersedia lagi. Pilih ulang kurir.", 409);

  const ttl = Number(process.env.PAYMENT_TTL_MINUTES) || 720;
  const { data, error } = await db().rpc("storefront_place_order", {
    p_input: {
      organization_id: process.env.SERRAVIA_ORG_ID || null,
      items: input.items.map((i) => ({ variant_id: i.variantId, quantity: i.qty })),
      customer: input.customer,
      address: {
        line: input.address.line,
        destination_id: input.address.destinationId,
        label: input.address.destinationLabel,
        zip: input.address.zip,
        recipient: input.customer.name,
        phone: input.customer.phone,
      },
      shipping: { courier: rate.courier, service: rate.service, cost: rate.cost, etd: rate.etd, name: rate.courierName },
      weight_grams: weight,
      notes: input.notes,
      provider: "manual_qris",
      ttl_minutes: ttl,
    },
  });
  if (error) throw translateRpcError(error.message);
  const r = data as { order_number: string; access_token: string; total: number | string };
  return { orderNumber: r.order_number, accessToken: r.access_token, total: Number(r.total) };
}

export async function expireOrders(): Promise<number> {
  const { data, error } = await db().rpc("storefront_expire_orders");
  if (error) throw new Error(error.message);
  return Number(data ?? 0);
}

export type OrderView = {
  orderNumber: string;
  status: "PENDING" | "PAID" | "PACKED" | "SHIPPED" | "DELIVERED" | "COMPLETED" | "CANCELLED" | "RETURNED";
  orderedAt: string;
  customerName: string;
  email: string;
  phone: string;
  address: { line: string; label: string; zip?: string };
  courier: string;
  trackingNumber: string | null;
  /** cost = ongkir asli kurir; discount = subsidi gratis ongkir (009). */
  shipping: { courier: string; service: string; etd: string | null; cost: number; discount: number };
  subtotal: number;
  discount: number;
  total: number;
  items: { name: string; variant: string | null; qty: number; price: number }[];
  payment: { status: "PENDING" | "PAID" | "EXPIRED" | "FAILED" | "REFUNDED"; amount: number; uniqueCode: number | null; expiresAt: string | null; paidAt: string | null } | null;
};

/** Pesanan untuk pembeli: hanya bisa dibuka dengan nomor pesanan + token rahasia dari tautan. */
export async function getOrderForCustomer(orderNumber: string, token: string): Promise<OrderView | null> {
  if (!/^SRV-\d{6}-[A-Z0-9]{5}$/.test(orderNumber) || !/^[a-f0-9]{64}$/.test(token)) return null;
  const sb = db();
  const cols =
    "order_id, email, phone, customer_name, shipping_address, shipping_service, shipping_courier, shipping_etd, shipping_cost, discount_amount, subtotal, orders!inner(order_number, status, ordered_at, courier, tracking_number, gross_amount)";
  const query = (select: string) =>
    sb.from("storefront_order_details").select(select).eq("access_token", token).eq("orders.order_number", orderNumber).maybeSingle();
  // shipping_discount ada sejak migrasi 009; sebelum itu baca tanpa kolom tersebut.
  let res = await query(`${cols}, shipping_discount`);
  if (res.error) res = await query(cols);
  const detail = res.data as unknown as
    | {
        order_id: string;
        email: string;
        phone: string;
        customer_name: string | null;
        shipping_address: unknown;
        shipping_service: string | null;
        shipping_courier: string | null;
        shipping_etd: string | null;
        shipping_cost: number | string;
        shipping_discount?: number | string | null;
        discount_amount: number | string | null;
        subtotal: number | string;
        orders: unknown;
      }
    | null;
  if (!detail) return null;

  // Batalkan otomatis jika sudah lewat batas bayar, sebelum ditampilkan.
  await expireOrders().catch(() => 0);

  const [{ data: order }, { data: items }, { data: pay }] = await Promise.all([
    sb.from("orders").select("status, courier, tracking_number").eq("id", detail.order_id).single(),
    sb.from("order_items").select("product_name, variant_name, quantity, unit_price").eq("order_id", detail.order_id),
    sb
      .from("payments")
      .select("status, amount, unique_code, expires_at, paid_at")
      .eq("order_id", detail.order_id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const o = detail.orders as unknown as { order_number: string; status: OrderView["status"]; ordered_at: string; gross_amount: number | string };
  const addr = (detail.shipping_address ?? {}) as { line?: string; label?: string; zip?: string };

  return {
    orderNumber: o.order_number,
    status: (order?.status ?? o.status) as OrderView["status"],
    orderedAt: o.ordered_at,
    customerName: detail.customer_name ?? "",
    email: detail.email,
    phone: detail.phone,
    address: { line: addr.line ?? "", label: addr.label ?? "", zip: addr.zip },
    courier: order?.courier ?? "",
    trackingNumber: order?.tracking_number ?? null,
    shipping: {
      courier: detail.shipping_courier ?? "",
      service: detail.shipping_service ?? "",
      etd: detail.shipping_etd,
      cost: Number(detail.shipping_cost),
      discount: Number(detail.shipping_discount ?? 0),
    },
    subtotal: Number(detail.subtotal),
    discount: Number(detail.discount_amount ?? 0),
    total: Number(o.gross_amount),
    items: (items ?? []).map((i) => ({ name: i.product_name, variant: i.variant_name, qty: i.quantity, price: Number(i.unit_price) })),
    payment: pay
      ? {
          status: pay.status,
          amount: Number(pay.amount),
          uniqueCode: pay.unique_code,
          expiresAt: pay.expires_at,
          paidAt: pay.paid_at,
        }
      : null,
  };
}
