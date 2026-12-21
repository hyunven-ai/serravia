"use client";

import { useEffect, useMemo, useState } from "react";
import type { CartQuoteResponse } from "@/lib/pricing";
import { useCart, type CartItem } from "./cart-context";

export type CartQuote = CartQuoteResponse & { loading: boolean };

const EMPTY: CartQuoteResponse = { priced: false, lines: [], subtotal: 0, discount: 0, looks: [], freeShipping: null };

/**
 * Harga terbaru, potongan "Lengkapi look", dan status gratis ongkir untuk isi keranjang
 * (dijeda 300 ms setiap keranjang berubah). Harga di keranjang ikut diperbarui bila diskon
 * mulai/berakhir. Checkout tetap menghitung ulang semuanya di database.
 */
export function useCartQuote(items: CartItem[]): CartQuote {
  const { syncPrices } = useCart();
  const [quote, setQuote] = useState<CartQuoteResponse | null>(null);
  const [quotedKey, setQuotedKey] = useState("");
  const key = useMemo(() => items.map((i) => `${i.variantId}x${i.qty}`).join(","), [items]);
  const payload = useMemo(
    () => items.map((i) => ({ variantId: i.variantId, slug: i.slug, qty: i.qty, price: i.price })),
    // Hanya kirim ulang saat varian/jumlah berubah, bukan saat harga disinkronkan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );

  useEffect(() => {
    if (payload.length === 0) return;
    let alive = true;
    const t = setTimeout(() => {
      fetch("/api/cart/quote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ items: payload }) })
        .then((r) => r.json())
        .then((d: CartQuoteResponse) => {
          if (!alive) return;
          setQuote({ ...EMPTY, ...d, discount: Number(d.discount) || 0, looks: d.looks ?? [] });
          setQuotedKey(key);
          if (d.priced && d.lines?.length) syncPrices(d.lines);
        })
        .catch(() => {
          if (!alive) return;
          setQuote(null);
          setQuotedKey(key);
        });
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [key, payload, syncPrices]);

  const localSubtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  if (items.length === 0) return { ...EMPTY, loading: false };
  const fresh = quote && quotedKey === key;
  // Subtotal selalu dari isi keranjang (harganya sudah disinkronkan dari database).
  return fresh
    ? { ...quote, subtotal: quote.priced ? quote.subtotal : localSubtotal, loading: false }
    : { ...EMPTY, subtotal: localSubtotal, discount: quote?.discount ?? 0, looks: quote?.looks ?? [], freeShipping: quote?.freeShipping ?? null, loading: true };
}
