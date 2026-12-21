import type { Product, Variant } from "./types";

/**
 * Aturan tampilan harga (dipakai kartu produk, halaman produk, keranjang, look, checkout).
 * Harga yang dibayar selalu dihitung database (storefront_effective_price); di sini hanya
 * memutuskan harga coret & badge persen yang ditampilkan.
 */
export type PriceDisplay = {
  /** Harga yang dibayar. */
  price: number;
  /** Harga dicoret, atau null bila tidak ada / tidak lebih tinggi dari harga. */
  compareAt: number | null;
  /** Persen hemat dibulatkan ke bawah; null bila di bawah 5% (badge disembunyikan). */
  percent: number | null;
};

/** Badge persen hanya tampil mulai 5%, dibulatkan ke bawah (19,9% -> "-19%"). */
export const MIN_BADGE_PERCENT = 5;

export function savingsPercent(price: number, compareAt: number | null): number | null {
  if (!compareAt || compareAt <= price || compareAt <= 0) return null;
  const pct = Math.floor(((compareAt - price) / compareAt) * 100);
  return pct >= MIN_BADGE_PERCENT ? pct : null;
}

/**
 * Harga satu varian (atau varian termurah bila tidak dipilih).
 * - Diskon terjadwal aktif: harga normal Tokol dicoret.
 * - Tanpa diskon: harga coret dari Tokol, hanya bila lebih tinggi dari harga.
 */
export function priceDisplay(product: Pick<Product, "priceFrom" | "compareAtPrice" | "variants">, variant?: Variant | null): PriceDisplay {
  const v =
    variant ??
    product.variants.reduce<Variant | null>((min, cur) => (!min || cur.price < min.price ? cur : min), null);
  const price = v?.price ?? product.priceFrom;
  const base = v?.basePrice ?? price;
  let compareAt: number | null = null;
  if (base > price) compareAt = base;
  else if (product.compareAtPrice && product.compareAtPrice > price) compareAt = product.compareAtPrice;
  return { price, compareAt, percent: savingsPercent(price, compareAt) };
}

/* ------------------------------------------------------------------ */
/* Gratis ongkir                                                       */
/* ------------------------------------------------------------------ */

/** Hasil storefront_free_shipping() untuk subtotal keranjang (lihat migrasi 009). */
export type FreeShippingQuote = {
  enabled: boolean;
  active: boolean;
  minSubtotal: number;
  /** 0 = tanpa batas. */
  maxSubsidy: number;
  excludedServices: string[];
  eligible: boolean;
  remaining: number;
};

export function parseFreeShipping(raw: unknown): FreeShippingQuote | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  return {
    enabled: Boolean(r.enabled),
    active: Boolean(r.active),
    minSubtotal: Number(r.min_subtotal ?? r.minSubtotal ?? 0) || 0,
    maxSubsidy: Number(r.max_subsidy ?? r.maxSubsidy ?? 0) || 0,
    excludedServices: Array.isArray(r.excluded_services ?? r.excludedServices)
      ? ((r.excluded_services ?? r.excludedServices) as unknown[]).map((x) => String(x).trim().toLowerCase())
      : [],
    eligible: Boolean(r.eligible),
    remaining: Number(r.remaining ?? 0) || 0,
  };
}

export function isServiceExcluded(fs: FreeShippingQuote, courier: string, service: string) {
  const c = courier.toLowerCase();
  return fs.excludedServices.includes(c) || fs.excludedServices.includes(`${c}:${service.toLowerCase()}`);
}

/** Potongan ongkir untuk satu tarif (tampilan; checkout menghitung ulang di database). */
export function shippingSubsidy(fs: FreeShippingQuote | null, cost: number, courier: string, service: string): number {
  if (!fs || !fs.eligible || cost <= 0 || isServiceExcluded(fs, courier, service)) return 0;
  return fs.maxSubsidy === 0 ? cost : Math.min(cost, fs.maxSubsidy);
}

/** Jawaban POST /api/cart/quote. */
export type CartQuoteResponse = {
  /** true bila harga per baris berasal dari database (bukan dari browser). */
  priced: boolean;
  lines: { variantId: string; price: number; basePrice: number }[];
  subtotal: number;
  discount: number;
  looks: { title: string; amount: number; percent: number; sets: number }[];
  freeShipping: FreeShippingQuote | null;
};

/** Hitung ulang kelayakan gratis ongkir untuk subtotal terbaru (subtotal setelah diskon & look). */
export function freeShippingFor(fs: FreeShippingQuote | null, netSubtotal: number): FreeShippingQuote | null {
  if (!fs || !fs.active) return fs;
  const remaining = Math.max(fs.minSubtotal - netSubtotal, 0);
  return { ...fs, remaining, eligible: remaining === 0 };
}

/** Harga satu baris keranjang: harga normal (diskon) atau harga coret manual. */
export function cartLinePrice(item: { price: number; basePrice?: number; compareAt?: number | null }): PriceDisplay {
  const base = item.basePrice ?? item.price;
  const compareAt = base > item.price ? base : item.compareAt && item.compareAt > item.price ? item.compareAt : null;
  return { price: item.price, compareAt, percent: savingsPercent(item.price, compareAt) };
}
