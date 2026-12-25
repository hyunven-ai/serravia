"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useCart } from "@/components/cart/cart-context";
import { track } from "@/lib/analytics";
import { priceDisplay } from "@/lib/pricing";
import { resolveColorSwatch, sortColors, sortSizes, type TaxonomyColor } from "@/lib/taxonomy-shared";
import { attr, type Product, type Variant } from "@/lib/types";
import { PriceTag } from "./price-tag";
import { useProductSelection } from "./product-selection";

/** Pilih warna & ukuran, stok live dari Tokol, tambah ke keranjang. */
export function ProductForm({
  product,
  sizeOrder,
  colorSwatches = [],
  sizeGuide,
}: {
  product: Product;
  sizeOrder?: string[];
  colorSwatches?: TaxonomyColor[];
  /** Tautan panduan ukuran, ditampilkan di bawah pilihan ukuran. */
  sizeGuide?: React.ReactNode;
}) {
  const { add } = useCart();
  const colors = useMemo(() => {
    const raw = [...new Set(product.variants.map((v) => attr(v, "Warna")).filter(Boolean))] as string[];
    return sortColors(raw, colorSwatches);
  }, [product, colorSwatches]);
  const { color, setColor, setPeek, colorPhoto } = useProductSelection();
  const [pickedSize, setPickedSize] = useState<string | null>(null);
  const [live, setLive] = useState<Record<string, number> | null>(null);

  useEffect(() => {
    track("view_item", {
      product_id: product.id,
      value: product.priceFrom,
      props: { name: product.name, slug: product.slug },
    });
  }, [product.id, product.priceFrom, product.name, product.slug]);

  // Stok di halaman ini di-cache; ambil angka terbaru langsung dari Tokol.
  useEffect(() => {
    let alive = true;
    fetch(`/api/stock?product=${encodeURIComponent(product.id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { stock: Record<string, number> } | null) => alive && d && setLive(d.stock))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [product.id]);

  const stockOf = (id: string) => live?.[id] ?? product.variants.find((v) => v.id === id)?.available ?? 0;
  const sizeOf = (v: Variant) => attr(v, "Ukuran") ?? (colors.length ? "Satu ukuran" : v.name);
  const inColor = colors.length && color ? product.variants.filter((v) => attr(v, "Warna") === color) : product.variants;
  const sizes = sortSizes(new Set(inColor.map(sizeOf)), sizeOrder);
  // Hanya ada satu ukuran (mis. All Size): langsung terpilih.
  const size = sizes.length === 1 ? sizes[0] : pickedSize && sizes.includes(pickedSize) ? pickedSize : null;
  const sizeInStock = (s: string) => inColor.some((v) => sizeOf(v) === s && stockOf(v.id) > 0);
  const colorInStock = (c: string) => product.variants.some((v) => attr(v, "Warna") === c && stockOf(v.id) > 0);
  const needsColor = colors.length > 0 && !color;
  const selected = needsColor || !size ? undefined : inColor.find((v) => sizeOf(v) === size);
  const swatches = colors.map((c) => resolveColorSwatch(c, colorSwatches).hex);
  const showDots = swatches.every(Boolean);
  const missing = needsColor ? "warna" : "ukuran";
  const stock = selected ? stockOf(selected.id) : null;

  return (
    <div>
      <p className="text-xl">
        <PriceTag value={priceDisplay(product, selected)} size="lg" />
      </p>
      {product.sale?.endsAt && (
        <p className="mt-1 text-[13px] text-muted">
          Harga promo berlaku sampai{" "}
          {new Date(product.sale.endsAt).toLocaleString("id-ID", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" })} WIB
        </p>
      )}

      {colors.length > 0 && (
        <fieldset className="mt-7">
          <legend className="mb-2.5 text-sm">
            Warna{color ? <>: <b className="font-medium">{color}</b></> : <span className="text-muted"> · {colors.length} pilihan</span>}
          </legend>
          <div className="flex flex-wrap gap-2">
            {colors.map((c, i) => (
              <button
                key={c}
                type="button"
                aria-pressed={c === color}
                onClick={() => setColor(c)}
                onPointerEnter={() => setPeek(c)}
                onFocus={() => setPeek(c)}
                className={`flex h-11 items-center gap-2 rounded-full border border-line px-4 text-sm transition-colors duration-300 hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-ivory ${colorInStock(c) ? "" : "text-muted line-through"}`}
              >
                {showDots && <span aria-hidden className="size-3.5 rounded-full ring-1 ring-ink/15" style={{ backgroundColor: swatches[i] ?? undefined }} />}
                {c}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <fieldset className="mt-6">
        <legend className="mb-2.5 flex w-full justify-between text-sm">
          <span>Ukuran</span>
        </legend>
        <div className="flex flex-wrap gap-2.5">
          {sizes.map((s) => (
            <button key={s} type="button" aria-pressed={s === size} disabled={!sizeInStock(s)} onClick={() => setPickedSize(s)}
              className="h-12 min-w-14 rounded-xl border border-line bg-white px-3 text-sm transition-colors duration-300 hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-ivory disabled:cursor-not-allowed disabled:border-line disabled:bg-card disabled:text-[#B5AEA5] disabled:line-through">
              {s}
            </button>
          ))}
        </div>
        {sizeGuide}
      </fieldset>

      <p className="mt-4 flex items-center gap-2 text-sm" aria-live="polite">
        <span className={`size-2 rounded-full ${stock == null ? "bg-ink/25" : stock === 0 ? "bg-red-700" : "bg-[#5E8C61]"}`} />
        {stock == null ? `Pilih ${missing} untuk melihat stok` : stock === 0 ? "Habis" : stock <= 3 ? `Tersisa ${stock}` : "Stok tersedia"}
      </p>

      <div className="mt-6 grid gap-2.5">
        <button
          disabled={!selected || !stock}
          type="button"
          onClick={() => {
            if (!selected) return;
            add(
              {
                variantId: selected.id,
                slug: product.slug,
                name: product.name,
                variantName: selected.name,
                price: selected.price,
                basePrice: selected.basePrice,
                compareAt: product.compareAtPrice,
                image: selected.imageUrl ?? colorPhoto ?? product.images[0] ?? "",
              },
              1,
              [...document.querySelectorAll("[data-fly-source] img")].at(-1),
            );
          }}
          className="h-13 rounded-full bg-ink text-ivory transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-40"
        >
          {!selected ? `Pilih ${missing}` : stock ? "Tambah ke keranjang" : "Stok habis"}
        </button>
        {product.tryOnEnabled && (
          <Link href={`/try-on?produk=${product.slug}`} className="flex h-13 items-center justify-center rounded-full border border-ink transition hover:-translate-y-0.5">
            ✦ Coba dengan AI
          </Link>
        )}
      </div>
    </div>
  );
}
