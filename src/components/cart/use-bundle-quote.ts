"use client";

import { useEffect, useMemo, useState } from "react";
import type { CartItem } from "./cart-context";

export type BundleQuote = { discount: number; looks: { title: string; amount: number; percent: number; sets: number }[] };

/** Ambil potongan "Lengkapi look" untuk isi keranjang (dijeda 300 ms setiap keranjang berubah). */
export function useBundleQuote(items: CartItem[]): BundleQuote {
  const [quote, setQuote] = useState<BundleQuote>({ discount: 0, looks: [] });
  const key = useMemo(() => items.map((i) => `${i.variantId}x${i.qty}`).join(","), [items]);
  const payload = useMemo(() => items.map((i) => ({ variantId: i.variantId, slug: i.slug, qty: i.qty, price: i.price })), [items]);

  useEffect(() => {
    if (payload.length < 2) return;
    let alive = true;
    const t = setTimeout(() => {
      fetch("/api/cart/quote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ items: payload }) })
        .then((r) => r.json())
        .then((d: BundleQuote) => alive && setQuote({ discount: Number(d.discount) || 0, looks: d.looks ?? [] }))
        .catch(() => alive && setQuote({ discount: 0, looks: [] }));
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [key, payload]);

  // Kurang dari 2 item tidak mungkin membentuk look.
  return payload.length < 2 ? { discount: 0, looks: [] } : quote;
}
