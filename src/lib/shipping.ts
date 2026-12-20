import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import origin from "../../config/shipping-origin.json";
import { getServiceSupabase } from "./supabase/server";

/**
 * Cek ongkir lewat RajaOngkir (Komerce) — https://rajaongkir.com/docs
 *   GET  /destination/domestic-destination?search=   -> cari kelurahan/kecamatan/kode pos
 *   POST /calculate/domestic-cost                     -> tarif per kurir & layanan
 * Header: key: <RAJAONGKIR_API_KEY>
 *
 * Hemat kuota (paket gratis ±100 hit/hari):
 *   - pencarian tujuan di-cache 7 hari per kata kunci,
 *   - tarif di-cache 24 jam di tabel shipping_rate_cache per (asal, tujuan, berat dibulatkan ke kg).
 */

export type Destination = {
  id: string;
  label: string;
  subdistrict: string;
  district: string;
  city: string;
  province: string;
  zip: string;
};

export type ShippingRate = {
  courier: string; // kode, mis. "jne"
  courierName: string;
  service: string; // mis. "REG"
  description: string;
  cost: number;
  etd: string;
};

export class ShippingError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

const BASE = (process.env.RAJAONGKIR_BASE_URL ?? "https://rajaongkir.komerce.id/api/v1").replace(/\/+$/, "");
export const COURIERS: string[] = origin.kurir_default;

function apiKey(): string {
  const key = process.env.RAJAONGKIR_API_KEY?.trim();
  if (!key) throw new ShippingError("Cek ongkir belum aktif (RAJAONGKIR_API_KEY belum diisi).", 503);
  return key;
}

export function isShippingConfigured() {
  return Boolean(process.env.RAJAONGKIR_API_KEY?.trim());
}

type ApiResponse<T> = { meta?: { message?: string; code?: number; status?: string }; data?: T | null };

async function call<T>(path: string, init?: RequestInit): Promise<T | null> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { key: apiKey(), accept: "application/json", ...(init?.headers ?? {}) },
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
  } catch (e) {
    if (e instanceof ShippingError) throw e;
    throw new ShippingError("Layanan cek ongkir tidak bisa dihubungi. Coba lagi sebentar.");
  }
  const json = (await res.json().catch(() => ({}))) as ApiResponse<T>;
  if (res.status === 404) return null; // "data not found"
  if (!res.ok) {
    const msg = json.meta?.message ?? `HTTP ${res.status}`;
    throw new ShippingError(`Cek ongkir gagal: ${msg}`);
  }
  return json.data ?? null;
}

type RawDestination = {
  id: number | string;
  label: string;
  subdistrict_name?: string;
  district_name?: string;
  city_name?: string;
  province_name?: string;
  zip_code?: string;
};

async function searchDestinationsUncached(q: string): Promise<Destination[]> {
  const params = new URLSearchParams({ search: q, limit: "15", offset: "0" });
  const data = await call<RawDestination[]>(`/destination/domestic-destination?${params}`);
  return (data ?? []).map((d) => ({
    id: String(d.id),
    label: d.label,
    subdistrict: d.subdistrict_name ?? "",
    district: d.district_name ?? "",
    city: d.city_name ?? "",
    province: d.province_name ?? "",
    zip: d.zip_code ?? "",
  }));
}

/** Cari tujuan (kelurahan, kecamatan, kota, atau kode pos). Di-cache 7 hari per kata kunci. */
export async function searchDestinations(query: string): Promise<Destination[]> {
  "use cache";
  cacheTag("shipping-destinations");
  cacheLife("weeks");
  return searchDestinationsUncached(query.trim().toLowerCase());
}

let originIdMemo: string | null = null;

/** ID asal pengiriman (Sunter Agung, Tanjung Priok 14350). Pakai RAJAONGKIR_ORIGIN_ID bila diisi. */
export async function getOriginId(): Promise<string> {
  const fromEnv = process.env.RAJAONGKIR_ORIGIN_ID?.trim() || (origin.origin.district_id ? String(origin.origin.district_id) : "");
  if (fromEnv) return fromEnv;
  if (originIdMemo) return originIdMemo;
  const list = await searchDestinations(origin.origin.kode_pos);
  const kel = origin.origin.kelurahan.toLowerCase();
  const match =
    list.find((d) => d.subdistrict.toLowerCase().includes(kel) && d.zip === origin.origin.kode_pos) ??
    list.find((d) => d.subdistrict.toLowerCase().includes(kel)) ??
    list.find((d) => d.zip === origin.origin.kode_pos);
  if (!match) throw new ShippingError("Alamat asal pengiriman tidak ditemukan. Isi RAJAONGKIR_ORIGIN_ID.", 503);
  originIdMemo = match.id;
  return match.id;
}

/** Berat untuk tarif: dibulatkan ke atas per 1 kg (kurir menagih per kg), minimal 1 kg. */
export function billableWeight(grams: number) {
  return Math.max(1000, Math.ceil(grams / 1000) * 1000);
}

/**
 * Layanan yang tidak cocok untuk paket pakaian (frozen, dokumen, kargo/truk, motor) disembunyikan.
 * Disaring saat ditampilkan, jadi berlaku juga untuk tarif yang sudah tersimpan di cache.
 */
const HIDDEN_SERVICE = /frozen|dokumen|document|cargo|kargo|truck|trucking|jtr|motor|super ?speed|\bsps\b|\bbig\b/i;
export function isParcelService(r: Pick<ShippingRate, "service" | "description">): boolean {
  return !HIDDEN_SERVICE.test(`${r.service} ${r.description}`);
}

type RawRate = { name?: string; code?: string; service?: string; description?: string; cost?: number | string; etd?: string };

/** Tarif semua kurir default untuk tujuan & berat tertentu (cache 24 jam di database). */
export async function getRates(destinationId: string, weightGrams: number): Promise<ShippingRate[]> {
  if (!/^\d{1,10}$/.test(destinationId)) throw new ShippingError("Tujuan pengiriman tidak valid.", 400);
  const weight = billableWeight(weightGrams);
  const originId = await getOriginId();
  const couriers = COURIERS.join(":");
  const sb = getServiceSupabase();
  const ttlHours = Number(origin.cache_jam) || 24;

  if (sb) {
    const { data } = await sb
      .from("shipping_rate_cache")
      .select("rates, fetched_at")
      .eq("provider", "rajaongkir")
      .eq("origin_code", originId)
      .eq("destination_code", destinationId)
      .eq("weight_grams", weight)
      .eq("couriers", couriers)
      .maybeSingle();
    if (data && Date.now() - new Date(data.fetched_at).getTime() < ttlHours * 3600_000) {
      return (data.rates as ShippingRate[]).filter(isParcelService);
    }
  }

  const body = new URLSearchParams({
    origin: originId,
    destination: destinationId,
    weight: String(weight),
    courier: couriers,
    price: "lowest",
  });
  const raw = await call<RawRate[]>("/calculate/domestic-cost", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  const rates: ShippingRate[] = (raw ?? [])
    .map((r) => ({
      courier: String(r.code ?? "").toLowerCase(),
      courierName: r.name ?? String(r.code ?? "").toUpperCase(),
      service: r.service ?? "",
      description: r.description ?? "",
      cost: Math.round(Number(r.cost ?? 0)),
      etd: (r.etd ?? "").replace(/\s*(hari|day|days)\s*/i, "").trim(),
    }))
    .filter((r) => r.courier && r.service && r.cost > 0)
    .sort((a, b) => a.cost - b.cost);

  if (sb) {
    await sb.from("shipping_rate_cache").upsert(
      {
        provider: "rajaongkir",
        origin_code: originId,
        destination_code: destinationId,
        weight_grams: weight,
        couriers,
        rates,
        fetched_at: new Date().toISOString(),
      },
      { onConflict: "provider,origin_code,destination_code,weight_grams,couriers" },
    );
  }
  return rates.filter(isParcelService);
}
