"use client";

import { useMemo, useState } from "react";
import type { Product } from "@/lib/types";
import { ProductCard } from "./product-card";

const SORTS = {
  baru: { label: "Terbaru", fn: () => 0 },
  murah: { label: "Harga terendah", fn: (a: Product, b: Product) => a.priceFrom - b.priceFrom },
  mahal: { label: "Harga tertinggi", fn: (a: Product, b: Product) => b.priceFrom - a.priceFrom },
} as const;

export function ProductGrid({ products }: { products: Product[] }) {
  const [cat, setCat] = useState("Semua");
  const [sort, setSort] = useState<keyof typeof SORTS>("baru");
  const [onlyAi, setOnlyAi] = useState(false);
  const cats = useMemo(() => ["Semua", ...new Set(products.map((p) => p.category))], [products]);
  const shown = products
    .filter((p) => (cat === "Semua" || p.category === cat) && (!onlyAi || p.tryOnEnabled))
    .toSorted(SORTS[sort].fn);

  return (
    <>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter kategori">
          {cats.map((c) => (
            <button key={c} aria-pressed={c === cat} onClick={() => setCat(c)}
              className="h-10 rounded-full border border-line px-4.5 text-sm aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-ivory">
              {c}
            </button>
          ))}
          <button aria-pressed={onlyAi} onClick={() => setOnlyAi((v) => !v)}
            className="h-10 rounded-full border border-line px-4.5 text-sm aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-[#F2D9A8]">
            ✦ Bisa dicoba AI
          </button>
        </div>
        <label className="flex items-center gap-2 text-sm text-muted">
          Urutkan
          <select value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)}
            className="h-10 rounded-full border border-line bg-transparent px-3 text-base text-ink sm:text-sm">
            {Object.entries(SORTS).map(([k, s]) => (
              <option key={k} value={k}>{s.label}</option>
            ))}
          </select>
        </label>
      </div>
      {shown.length === 0 ? (
        <p className="py-16 text-center text-muted">Belum ada produk untuk filter ini.</p>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:gap-x-6">
          {shown.map((p, i) => (
            <ProductCard key={p.id} product={p} priority={i < 3} />
          ))}
        </div>
      )}
    </>
  );
}
