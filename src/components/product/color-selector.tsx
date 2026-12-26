"use client";

import { useMemo, useState } from "react";
import { resolveColorSwatch, sortColors, type TaxonomyColor } from "@/lib/taxonomy-shared";
import { attr, type Product } from "@/lib/types";
import { useProductSelection } from "./product-selection";

/**
 * Pemilih warna produk. Pilihan selalu turun ke baris berikutnya supaya semua warna terlihat.
 * - "mobile": tepat di bawah galeri foto, untuk layar satu kolom (md:hidden).
 * - "desktop": di dalam form produk, di samping foto, mulai dari tablet (hidden md:block).
 */
export function ColorSelector({
  product,
  colorSwatches = [],
  variant,
  liveStock,
}: {
  product: Product;
  colorSwatches?: TaxonomyColor[];
  variant: "mobile" | "desktop";
  liveStock?: Record<string, number> | null;
}) {
  const { color, setColor, setPeek } = useProductSelection();
  // Nama warna yang sedang disorot, supaya bulatan yang mirip bisa dibedakan sebelum diklik.
  const [hovered, setHovered] = useState<string | null>(null);

  const colors = useMemo(() => {
    const raw = [...new Set(product.variants.map((v) => attr(v, "Warna")).filter(Boolean))] as string[];
    return sortColors(raw, colorSwatches);
  }, [product, colorSwatches]);

  if (colors.length === 0) return null;

  const swatches = colors.map((c) => resolveColorSwatch(c, colorSwatches).hex);
  // Bila ada warna yang belum punya kode warna, semua tampil sebagai tombol bernama.
  const showDots = swatches.every(Boolean);
  const shownName = hovered ?? color;
  const colorInStock = (c: string) =>
    product.variants.some((v) => attr(v, "Warna") === c && (liveStock?.[v.id] ?? v.available) > 0);

  const isMobile = variant === "mobile";

  return (
    <fieldset className={isMobile ? "mt-5 min-w-0 md:hidden" : "mt-7 hidden min-w-0 md:block"}>
      <legend className={showDots ? "mb-1.5 text-sm" : "mb-2.5 text-sm"}>
        Warna{shownName ? <>: <b className="font-medium">{shownName}</b></> : <span className="text-muted"> · {colors.length} pilihan</span>}
      </legend>
      <div className={showDots ? "-mx-1.5 flex flex-wrap" : "flex flex-wrap gap-2"}>
        {colors.map((c, i) => {
          const soldOut = !colorInStock(c);
          const shared = {
            type: "button" as const,
            "aria-pressed": c === color,
            onClick: () => setColor(c),
            onFocus: () => setPeek(c),
            onPointerEnter: (e: React.PointerEvent) => {
              setPeek(c);
              if (e.pointerType === "mouse") setHovered(c);
            },
            onPointerLeave: () => setHovered(null),
          };
          return showDots ? (
            <button
              key={c}
              {...shared}
              title={c}
              aria-label={soldOut ? `${c}, habis` : c}
              className="group/dot grid h-11 max-w-11 flex-[1_0_34px] place-items-center rounded-full lg:flex-[0_0_44px]"
            >
              <span className="relative grid size-[34px] place-items-center rounded-full border border-transparent transition-colors duration-300 group-hover/dot:border-ink/30 group-aria-[pressed=true]/dot:border-ink lg:size-[38px]">
                <span
                  aria-hidden
                  className="size-[26px] rounded-full shadow-[inset_0_0_0_1px_rgb(28_25_23/0.14)] lg:size-[30px]"
                  style={{ backgroundColor: swatches[i] ?? undefined }}
                />
                {soldOut && <span aria-hidden className="absolute h-px w-full -rotate-45 bg-ink/70 ring-1 ring-ivory" />}
              </span>
            </button>
          ) : (
            <button
              key={c}
              {...shared}
              className={`h-11 rounded-full border border-line px-4 text-sm transition-colors duration-300 hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-ivory ${soldOut ? "text-muted line-through" : ""}`}
            >
              {c}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
