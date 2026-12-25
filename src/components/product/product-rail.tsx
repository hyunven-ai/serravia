"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import type { Product } from "@/lib/types";
import { ProductCard } from "./product-card";

/** Rel produk geser horizontal dengan filter kategori dan tombol panah. */
export function ProductRail({
  products,
  title,
  description,
  href,
}: {
  products: Product[];
  title: string;
  description?: string;
  href?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [cat, setCat] = useState("Semua");
  const cats = useMemo(() => ["Semua", ...new Set(products.map((p) => p.category))], [products]);
  const shown = cat === "Semua" ? products : products.filter((p) => p.category === cat);
  const scroll = (dir: number) => ref.current?.scrollBy({ left: ref.current.clientWidth * 0.8 * dir, behavior: "smooth" });

  return (
    <div>
      <div className="reveal mb-8 flex flex-wrap items-end justify-between gap-6">
        <div>
          <h2 className="font-serif text-[clamp(34px,4.4vw,56px)] leading-[1.05]">{title}</h2>
          {description && <p className="mt-2 max-w-[34em] text-muted">{description}</p>}
        </div>
        <div className="flex items-center gap-2">
          {href && (
            <Link href={href} className="mr-2 text-xs font-medium text-ink underline underline-offset-4 hover:text-gold sm:text-sm">
              Lihat semua
            </Link>
          )}
          <button onClick={() => scroll(-1)} className="grid size-12 place-items-center rounded-full border border-line hover:border-ink" aria-label="Sebelumnya">←</button>
          <button onClick={() => scroll(1)} className="grid size-12 place-items-center rounded-full border border-line hover:border-ink" aria-label="Berikutnya">→</button>
        </div>
      </div>
      <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Filter kategori">
        {cats.map((c) => (
          <button key={c} aria-pressed={c === cat} onClick={() => setCat(c)}
            className="h-10 rounded-full border border-line px-4.5 text-sm aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-ivory">
            {c}
          </button>
        ))}
      </div>
      <div className="reveal">
      <div ref={ref} className="rail auto-cols-[72vw] sm:auto-cols-[clamp(240px,27vw,360px)]" tabIndex={0} aria-label={title}
        onKeyDown={(e) => { if (e.key === "ArrowRight") scroll(1); if (e.key === "ArrowLeft") scroll(-1); }}>
        {shown.map((p, i) => (
          <ProductCard key={p.id} product={p} priority={i < 2} />
        ))}
      </div>
      </div>
    </div>
  );
}
