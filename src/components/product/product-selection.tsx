"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { attr, type Product } from "@/lib/types";

type Selection = {
  /** null = pembeli belum memilih warna, galeri menampilkan foto utama. */
  color: string | null;
  setColor: (color: string) => void;
  /** Warna yang sedang disorot; fotonya dimuat lebih dulu supaya pergantian terasa langsung. */
  setPeek: (color: string) => void;
  colorPhoto: string | null;
  peekPhoto: string | null;
};

const SelectionContext = createContext<Selection | null>(null);

function photoOf(product: Product, color: string | null): string | null {
  if (!color) return null;
  return product.variants.find((v) => attr(v, "Warna") === color && v.imageUrl)?.imageUrl ?? null;
}

/**
 * Warna awal hanya dipilih otomatis bila pasti cocok dengan foto yang tampil:
 * produk satu warna, atau foto utamanya memang foto salah satu warna.
 */
function initialColor(product: Product): string | null {
  const colors = new Set(product.variants.map((v) => attr(v, "Warna")).filter((c): c is string => Boolean(c)));
  if (colors.size === 1) return [...colors][0];
  const main = product.images[0];
  const match = main ? product.variants.find((v) => v.imageUrl === main) : undefined;
  return (match && attr(match, "Warna")) ?? null;
}

/** Warna terpilih, dipakai bersama oleh galeri dan form produk. */
export function ProductSelectionProvider({ product, children }: { product: Product; children: React.ReactNode }) {
  const [color, setColor] = useState<string | null>(() => initialColor(product));
  const [peek, setPeek] = useState<string | null>(null);

  // Pastikan halaman produk selalu mulai dari paling atas setelah Suspense selesai dimuat.
  useEffect(() => {
    if (!window.location.hash) {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  }, [product.id]);

  const value = useMemo(
    () => ({ color, setColor, setPeek, colorPhoto: photoOf(product, color), peekPhoto: photoOf(product, peek) }),
    [product, color, peek],
  );
  return <SelectionContext.Provider value={value}>{children}</SelectionContext.Provider>;
}

export function useProductSelection() {
  const ctx = useContext(SelectionContext);
  if (!ctx) throw new Error("useProductSelection harus dipakai di dalam <ProductSelectionProvider>");
  return ctx;
}
