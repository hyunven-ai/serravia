"use client";

import { useEffect, useRef } from "react";
import { resolveColorSwatch, type TaxonomyColor } from "@/lib/taxonomy-shared";

export interface FilterState {
  size: string;
  color: string;
  priceRange: "" | "under300" | "300to600" | "over600";
  onlyAvailable: boolean;
}

export function FilterSheet({
  open,
  onClose,
  value,
  onChange,
  onReset,
  availableSizes,
  allSizes,
  colors,
  colorSwatches = [],
  resultCount,
}: {
  open: boolean;
  onClose: () => void;
  value: FilterState;
  onChange: (next: FilterState) => void;
  onReset: () => void;
  availableSizes: Set<string>;
  allSizes: string[];
  colors: string[];
  colorSwatches?: TaxonomyColor[];
  resultCount: number;
}) {
  const touchStartY = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <>
      <div aria-hidden onClick={onClose} className="fixed inset-0 z-40 bg-ink/40 backdrop-blur-[1px]" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Filter koleksi"
        onTouchStart={(e) => {
          touchStartY.current = e.touches[0]?.clientY ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartY.current === null) return;
          const dy = (e.changedTouches[0]?.clientY ?? 0) - touchStartY.current;
          touchStartY.current = null;
          if (dy > 70) onClose();
        }}
        className="fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-[24px] bg-ivory px-5 pb-7 pt-3 shadow-2xl sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-full sm:max-w-[460px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl"
      >
        {/* Drag Handle */}
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-ink/20 sm:hidden" />

        <div className="mb-5 flex items-center justify-between">
          <h2 className="font-serif text-2xl">Filter</h2>
          <button
            type="button"
            onClick={onReset}
            className="text-xs font-medium text-muted underline underline-offset-4 hover:text-ink"
          >
            Hapus semua
          </button>
        </div>

        <div className="space-y-6">
          {/* Ukuran */}
          {allSizes.length > 0 && (
            <div>
              <p className="mb-2.5 text-xs font-semibold text-ink">Ukuran</p>
              <div className="flex flex-wrap gap-2">
                {allSizes.map((s) => {
                  const hasStock = availableSizes.has(s);
                  const active = value.size === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      disabled={!hasStock && !active}
                      onClick={() => onChange({ ...value, size: active ? "" : s })}
                      className={`h-10 min-w-12 rounded-xl border px-3 text-xs font-medium transition ${
                        active
                          ? "border-ink bg-ink text-ivory"
                          : hasStock
                            ? "border-line bg-white text-ink hover:border-ink"
                            : "border-line/60 bg-transparent text-muted/50 line-through"
                      }`}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Warna */}
          {colors.length > 0 && (
            <div>
              <p className="mb-2.5 text-xs font-semibold text-ink">Warna</p>
              <div className="flex flex-wrap gap-4">
                {colors.map((c) => {
                  const active = value.color === c;
                  const swatch = resolveColorSwatch(c, colorSwatches);
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => onChange({ ...value, color: active ? "" : c })}
                      className="flex flex-col items-center gap-1.5"
                    >
                      <span
                        className={`size-8 rounded-full border transition ${
                          active ? "ring-2 ring-ink ring-offset-2 ring-offset-ivory" : "border-ink/20"
                        }`}
                        style={{ backgroundColor: swatch.hex ?? "#E8E3D9" }}
                      />
                      <span className={`text-[11px] ${active ? "font-semibold text-ink" : "text-muted"}`}>
                        {swatch.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Harga */}
          <div>
            <p className="mb-2.5 text-xs font-semibold text-ink">Harga</p>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["under300", "< Rp300rb"],
                  ["300to600", "Rp300–600rb"],
                  ["over600", "> Rp600rb"],
                ] as const
              ).map(([key, label]) => {
                const active = value.priceRange === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onChange({ ...value, priceRange: active ? "" : key })}
                    className={`h-9 rounded-full border px-3.5 text-xs font-medium transition ${
                      active ? "border-ink bg-ink text-ivory" : "border-line bg-white text-ink hover:border-ink"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hanya yang tersedia */}
          <label className="flex cursor-pointer items-center justify-between border-t border-line pt-4">
            <span className="text-sm text-ink">Hanya yang tersedia</span>
            <input
              type="checkbox"
              checked={value.onlyAvailable}
              onChange={(e) => onChange({ ...value, onlyAvailable: e.target.checked })}
              className="size-5 accent-ink"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 h-12 w-full rounded-full bg-ink text-sm font-medium text-ivory transition hover:opacity-95"
        >
          Tampilkan {resultCount} busana
        </button>
      </aside>
    </>
  );
}
