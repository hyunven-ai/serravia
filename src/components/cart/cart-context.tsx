"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { track } from "@/lib/analytics";
import { flyToCart } from "@/lib/motion";

export type CartItem = {
  variantId: string;
  slug: string;
  name: string;
  variantName: string;
  /** Harga yang dibayar per unit (disinkronkan dari /api/cart/quote). */
  price: number;
  /** Harga normal sebelum diskon (untuk harga coret). */
  basePrice?: number;
  /** Harga coret manual dari Tokol (compare_at_price), ditampilkan bila lebih tinggi dari harga. */
  compareAt?: number | null;
  image: string;
  qty: number;
};

type CartState = {
  items: CartItem[];
  count: number;
  subtotal: number;
  open: boolean;
  setOpen: (open: boolean) => void;
  /** flyFrom: foto yang "terbang" ke ikon keranjang sebelum laci keranjang terbuka. */
  add: (item: Omit<CartItem, "qty">, qty?: number, flyFrom?: Element | null) => void;
  setQty: (variantId: string, qty: number) => void;
  /** Kosongkan keranjang (setelah pesanan berhasil dibuat). */
  clear: () => void;
  /** Perbarui harga tersimpan dengan harga terbaru dari database (diskon mulai/berakhir). */
  syncPrices: (lines: { variantId: string; price: number; basePrice: number }[]) => void;
};

const STORAGE_KEY = "serravia_cart_v1";
const CartContext = createContext<CartState | null>(null);

/**
 * Keranjang sementara disimpan di browser (localStorage).
 * Saat checkout, harga dan stok dicek ulang di database (storefront_place_order).
 */
export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- memuat state awal dari localStorage setelah hydrate
      if (raw) setItems(JSON.parse(raw) as CartItem[]);
    } catch {
      /* localStorage tidak tersedia: keranjang tetap jalan di memori */
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      /* abaikan */
    }
  }, [items, loaded]);

  const add = useCallback((item: Omit<CartItem, "qty">, qty = 1, flyFrom?: Element | null) => {
    setItems((prev) => {
      const found = prev.find((i) => i.variantId === item.variantId);
      if (found) return prev.map((i) => (i === found ? { ...i, qty: i.qty + qty } : i));
      return [...prev, { ...item, qty }];
    });
    if (flyFrom) void flyToCart(flyFrom).then(() => setOpen(true));
    else setOpen(true);
    track("add_to_cart", {
      variant_id: item.variantId,
      value: item.price * qty,
      quantity: qty,
      props: { name: item.name, variant: item.variantName },
    });
  }, []);

  const setQty = useCallback((variantId: string, qty: number) => {
    if (qty < 1) {
      track("remove_from_cart", { variant_id: variantId });
    }
    setItems((prev) =>
      qty < 1 ? prev.filter((i) => i.variantId !== variantId) : prev.map((i) => (i.variantId === variantId ? { ...i, qty } : i)),
    );
  }, []);

  const setDrawerOpen = useCallback(
    (next: boolean) => {
      setOpen(next);
      if (next) {
        const sub = items.reduce((a, i) => a + i.qty * i.price, 0);
        track("view_cart", { value: sub });
      }
    },
    [items],
  );

  const clear = useCallback(() => setItems([]), []);

  const syncPrices = useCallback((lines: { variantId: string; price: number; basePrice: number }[]) => {
    const byId = new Map(lines.map((l) => [l.variantId, l]));
    setItems((prev) => {
      let changed = false;
      const next = prev.map((i) => {
        const l = byId.get(i.variantId);
        if (!l || (l.price === i.price && l.basePrice === i.basePrice)) return i;
        changed = true;
        return { ...i, price: l.price, basePrice: l.basePrice };
      });
      return changed ? next : prev;
    });
  }, []);

  const value = useMemo<CartState>(
    () => ({
      items,
      count: items.reduce((a, i) => a + i.qty, 0),
      subtotal: items.reduce((a, i) => a + i.qty * i.price, 0),
      open,
      setOpen: setDrawerOpen,
      add,
      setQty,
      clear,
      syncPrices,
    }),
    [items, open, setDrawerOpen, add, setQty, clear, syncPrices],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart harus dipakai di dalam <CartProvider>");
  return ctx;
}
