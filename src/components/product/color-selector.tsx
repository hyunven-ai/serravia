"use client";

import { useMemo, useState } from "react";
import { sortColors, type TaxonomyColor } from "@/lib/taxonomy-shared";
import { attr, type Product } from "@/lib/types";
import { ColorDot } from "./color-dot";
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

  const shownName = hovered ?? color;
  const photoOf = (c: string) => product.variants.find((v) => attr(v, "Warna") === c && v.imageUrl)?.imageUrl;
  const colorInStock = (c: string) =>
    product.variants.some((v) => attr(v, "Warna") === c && (liveStock?.[v.id] ?? v.available) > 0);

  const isMobile = variant === "mobile";

  return (
    <fieldset className={isMobile ? "mt-5 min-w-0 md:hidden" : "mt-7 hidden min-w-0 md:block"}>
      <legend className="mb-1.5 text-sm">
        Warna{shownName ? <>: <b className="font-medium">{shownName}</b></> : <span className="text-muted"> · {colors.length} pilihan</span>}
      </legend>
      <div className="-mx-1.5 flex flex-wrap">
        {colors.map((c) => {
          const soldOut = !colorInStock(c);
          return (
            <button
              key={c}
              type="button"
              title={c}
              aria-label={soldOut ? `${c}, habis` : c}
              aria-pressed={c === color}
              onClick={() => setColor(c)}
              onFocus={() => setPeek(c)}
              onPointerEnter={(e) => {
                setPeek(c);
                if (e.pointerType === "mouse") setHovered(c);
              }}
              onPointerLeave={() => setHovered(null)}
              className="group/dot grid h-11 max-w-11 flex-[1_0_34px] place-items-center rounded-full lg:flex-[0_0_44px]"
            >
              <span className="relative grid size-[34px] place-items-center rounded-full border border-transparent transition-colors duration-300 group-hover/dot:border-ink/30 group-aria-[pressed=true]/dot:border-ink lg:size-[38px]">
                <ColorDot
                  name={c}
                  photo={photoOf(c)}
                  colorSwatches={colorSwatches}
                  className="size-[26px] lg:size-[30px]"
                />
                {soldOut && <span aria-hidden className="absolute h-px w-full -rotate-45 bg-ink/70 ring-1 ring-ivory" />}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
