"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { attr, type Product } from "@/lib/types";
import { track } from "@/lib/analytics";
import {
  colorMatchesFilter,
  deriveCategoriesFromProducts,
  productMatchesCategory,
  productMatchesMaterial,
  resolveColorSwatch,
  sortColors,
  sortSizes,
  type TaxonomyData,
} from "@/lib/taxonomy-shared";
import { ProductCard } from "./product-card";
import { FilterSheet, type FilterState } from "./filter-sheet";

const SORTS = {
  pilihan: { label: "Pilihan Serravia", fn: () => 0 },
  baru: { label: "Terbaru", fn: () => 0 },
  murah: { label: "Harga terendah", fn: (a: Product, b: Product) => a.priceFrom - b.priceFrom },
  mahal: { label: "Harga tertinggi", fn: (a: Product, b: Product) => b.priceFrom - a.priceFrom },
} as const;

export function ProductGrid({
  products,
  taxonomy,
  lockedCategorySlug,
}: {
  products: Product[];
  taxonomy?: TaxonomyData;
  lockedCategorySlug?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [sheetOpen, setSheetOpen] = useState(false);

  const cat = lockedCategorySlug || searchParams.get("kategori") || "Semua";
  const material = searchParams.get("material") || "";
  const query = (searchParams.get("q") || "").trim().toLowerCase();
  const defaultSort: keyof typeof SORTS = lockedCategorySlug ? "pilihan" : "baru";
  const sort = (searchParams.get("urut") as keyof typeof SORTS) || defaultSort;
  const filter: FilterState = useMemo(
    () => ({
      size: searchParams.get("ukuran") || "",
      color: searchParams.get("warna") || "",
      priceRange: (searchParams.get("harga") as FilterState["priceRange"]) || "",
      onlyAvailable: searchParams.get("stok") === "1",
    }),
    [searchParams],
  );

  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (!v || v === "Semua") next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const cats = useMemo(() => {
    const list = taxonomy ? taxonomy.categories : deriveCategoriesFromProducts(products);
    return [{ slug: "Semua", name: "Semua" }, ...list.map((c) => ({ slug: c.slug, name: c.name }))];
  }, [taxonomy, products]);

  const { allSizes, availableSizes, colors } = useMemo(() => {
    const sizeSet = new Set<string>();
    const availSizeSet = new Set<string>();
    const colorSet = new Set<string>();

    for (const p of products) {
      if (cat !== "Semua" && !productMatchesCategory(p, cat, taxonomy?.source)) continue;
      for (const v of p.variants) {
        const s = attr(v, "Ukuran");
        const c = attr(v, "Warna");
        if (s) {
          sizeSet.add(s);
          if (v.available > 0) availSizeSet.add(s);
        }
        if (c) colorSet.add(c);
      }
    }

    const orderedRawColors = sortColors(colorSet, taxonomy?.colors);
    // Kelompokkan warna berdasarkan family bila terisi (A9)
    const groupedColors: string[] = [];
    const seenGroups = new Set<string>();
    for (const c of orderedRawColors) {
      const sw = resolveColorSwatch(c, taxonomy?.colors);
      const key = sw.family?.trim() || c;
      if (!seenGroups.has(key.toLowerCase())) {
        seenGroups.add(key.toLowerCase());
        groupedColors.push(key);
      }
    }

    return {
      allSizes: sortSizes(sizeSet, taxonomy?.sizes),
      availableSizes: availSizeSet,
      colors: groupedColors,
    };
  }, [products, cat, taxonomy]);

  // Jumlah per material dihitung dari produk di kategori aktif, agar chip tidak mengarah ke 0 hasil.
  const materialChips = useMemo(() => {
    const inCat = products.filter((p) => cat === "Semua" || productMatchesCategory(p, cat, taxonomy?.source));
    return (taxonomy?.materials ?? [])
      .map((m) => ({
        slug: m.slug,
        name: m.name,
        count: inCat.filter((p) => productMatchesMaterial(p, m.slug, taxonomy?.materials)).length,
      }))
      .filter((m) => m.count > 0);
  }, [products, cat, taxonomy]);

  const shown = useMemo(() => {
    const filtered = products.filter((p) => {
      if (cat !== "Semua" && !productMatchesCategory(p, cat, taxonomy?.source)) return false;
      if (material && !productMatchesMaterial(p, material, taxonomy?.materials)) return false;
      if (query) {
        const hay = `${p.name} ${p.category} ${p.material ?? ""} ${p.story}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      if (filter.onlyAvailable && p.totalAvailable <= 0) return false;
      if (filter.priceRange === "under300" && p.priceFrom >= 300_000) return false;
      if (filter.priceRange === "300to600" && (p.priceFrom < 300_000 || p.priceFrom > 600_000)) return false;
      if (filter.priceRange === "over600" && p.priceFrom <= 600_000) return false;
      if (filter.size) {
        const hasSize = p.variants.some((v) => attr(v, "Ukuran") === filter.size && v.available > 0);
        if (!hasSize) return false;
      }
      if (filter.color) {
        const hasColor = p.variants.some((v) => {
          const c = attr(v, "Warna");
          return c ? colorMatchesFilter(c, filter.color, taxonomy?.colors) : false;
        });
        if (!hasColor) return false;
      }
      return true;
    });

    if (sort === "pilihan" && lockedCategorySlug) {
      return filtered.toSorted(
        (a, b) =>
          (a.categoryPositions?.[lockedCategorySlug] ?? 9999) -
          (b.categoryPositions?.[lockedCategorySlug] ?? 9999),
      );
    }
    return filtered.toSorted((SORTS[sort] ?? SORTS.baru).fn);
  }, [products, cat, material, query, filter, sort, taxonomy, lockedCategorySlug]);

  const activeFilterCount =
    (filter.size ? 1 : 0) +
    (filter.color ? 1 : 0) +
    (filter.priceRange ? 1 : 0) +
    (filter.onlyAvailable ? 1 : 0);

  const applyFilter = (next: FilterState) => {
    updateParams({
      ukuran: next.size || null,
      warna: next.color || null,
      harga: next.priceRange || null,
      stok: next.onlyAvailable ? "1" : null,
    });
    track("filter_apply", {
      props: {
        kategori: cat,
        ukuran: next.size || undefined,
        warna: next.color || undefined,
      },
    });
  };

  return (
    <>
      {/* Chip kategori horizontal sticky di bawah header */}
      <div className="sticky top-16 z-20 -mx-[clamp(16px,4vw,48px)] border-b border-line bg-ivory/95 px-[clamp(16px,4vw,48px)] py-3.5 backdrop-blur-md lg:top-[72px]">
        {!lockedCategorySlug && (
          <div className="no-scrollbar flex gap-2 overflow-x-auto py-0.5" role="group" aria-label="Filter kategori">
            {cats.map((c) => {
              const isSelected =
                c.slug === "Semua"
                  ? cat === "Semua"
                  : c.slug.toLowerCase() === cat.toLowerCase() || c.name.toLowerCase() === cat.toLowerCase();
              return (
                <button
                  key={c.slug}
                  aria-pressed={isSelected}
                  onClick={() => updateParams({ kategori: c.slug === "Semua" ? null : c.slug })}
                  className="h-9 shrink-0 rounded-full border border-line px-4 text-xs font-medium transition aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-ivory sm:text-sm"
                >
                  {c.name}
                </button>
              );
            })}
          </div>
        )}

        {/* Baris Filter, Urutkan, Chip aktif & Jumlah hasil */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-white px-3 font-medium text-ink hover:border-ink"
            >
              <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M4 6h16M7 12h10M10 18h4" />
              </svg>
              Filter{activeFilterCount > 0 ? ` · ${activeFilterCount}` : ""}
            </button>

            <label className="inline-flex h-8 items-center rounded-full border border-line bg-white px-3 font-medium text-ink">
              <span className="sr-only">Urutkan</span>
              <select
                value={sort}
                onChange={(e) => updateParams({ urut: e.target.value === defaultSort ? null : e.target.value })}
                className="bg-transparent outline-none"
              >
                {Object.entries(SORTS)
                  .filter(([k]) => (lockedCategorySlug ? true : k !== "pilihan"))
                  .map(([k, s]) => (
                    <option key={k} value={k}>
                      {s.label}
                    </option>
                  ))}
              </select>
            </label>

            {filter.size && (
              <button
                type="button"
                onClick={() => updateParams({ ukuran: null })}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-stone px-3 text-ink"
              >
                Ukuran {filter.size} ×
              </button>
            )}
            {filter.color && (
              <button
                type="button"
                onClick={() => updateParams({ warna: null })}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-stone px-3 text-ink"
              >
                {filter.color} ×
              </button>
            )}
            {material && (
              <button
                type="button"
                onClick={() => updateParams({ material: null })}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-stone px-3 text-ink"
              >
                Material: {taxonomy?.materials.find((m) => m.slug === material)?.name ?? material} ×
              </button>
            )}
            {materialChips.map((m) => {
              const active = material.toLowerCase() === m.slug.toLowerCase();
              return (
                <button
                  key={m.slug}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateParams({ material: active ? null : m.slug })}
                  className="inline-flex h-8 items-center rounded-full border border-line bg-white px-3 text-ink transition aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-ivory"
                >
                  {m.name} ({m.count})
                </button>
              );
            })}
            {query && (
              <button
                type="button"
                onClick={() => updateParams({ q: null })}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-stone px-3 text-ink"
              >
                “{query}” ×
              </button>
            )}
          </div>

          <span className="text-muted">{shown.length} busana</span>
        </div>
      </div>

      <div className="pt-6">
        {shown.length === 0 ? (
          <div className="py-16 text-center">
            <p className="mb-4 text-muted">Belum ada busana untuk filter ini.</p>
            <button
              type="button"
              onClick={() =>
                updateParams({ kategori: null, ukuran: null, warna: null, harga: null, stok: null, material: null, q: null })
              }
              className="rounded-full border border-ink px-5 py-2 text-xs font-medium"
            >
              Reset semua filter
            </button>
          </div>
        ) : (
          <div className="reveal-grid grid grid-cols-2 gap-x-3.5 gap-y-8 md:grid-cols-3 lg:gap-x-6 lg:gap-y-10">
            {shown.map((p, i) => (
              <ProductCard key={p.id} product={p} priority={i < 4} colorSwatches={taxonomy?.colors} sizeOrder={taxonomy?.sizes} />
            ))}
          </div>
        )}
      </div>

      <FilterSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        value={filter}
        onChange={applyFilter}
        onReset={() => {
          updateParams({ ukuran: null, warna: null, harga: null, stok: null });
          setSheetOpen(false);
        }}
        availableSizes={availableSizes}
        allSizes={allSizes}
        colors={colors}
        colorSwatches={taxonomy?.colors}
        resultCount={shown.length}
      />
    </>
  );
}
