"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useCart } from "@/components/cart/cart-context";
import { track } from "@/lib/analytics";
import { priceDisplay } from "@/lib/pricing";
import { sortColors, sortSizes, type TaxonomyColor } from "@/lib/taxonomy-shared";
import { attr, type Product } from "@/lib/types";
import { PriceTag } from "./price-tag";

/** Pilih warna & ukuran, stok live dari Tokol, tambah ke keranjang. */
export function ProductForm({
  product,
  sizeOrder,
  colorSwatches = [],
}: {
  product: Product;
  sizeOrder?: string[];
  colorSwatches?: TaxonomyColor[];
}) {
  const { add } = useCart();
  const colors = useMemo(() => {
    const raw = [...new Set(product.variants.map((v) => attr(v, "Warna")).filter(Boolean))] as string[];
    return sortColors(raw, colorSwatches);
  }, [product, colorSwatches]);
  const [color, setColor] = useState(colors[0]);
  const [variantId, setVariantId] = useState<string | null>(product.variants.length === 1 ? product.variants[0].id : null);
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
  const sizes = useMemo(() => {
    const filtered = product.variants.filter((v) => !colors.length || attr(v, "Warna") === color);
    const ordered = sortSizes(
      filtered.map((v) => attr(v, "Ukuran") ?? v.name),
      sizeOrder,
    );
    return [...filtered].sort(
      (a, b) => ordered.indexOf(attr(a, "Ukuran") ?? a.name) - ordered.indexOf(attr(b, "Ukuran") ?? b.name),
    );
  }, [product.variants, colors.length, color, sizeOrder]);
  const selected = product.variants.find((v) => v.id === variantId);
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
            Warna: <b className="font-medium">{color}</b>
          </legend>
          <div className="flex flex-wrap gap-2">
            {colors.map((c) => (
              <button key={c} aria-pressed={c === color} onClick={() => { setColor(c); setVariantId(null); }}
                className="h-11 rounded-full border border-line px-4 text-sm aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-ivory">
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
          {sizes.map((v) => (
            <button key={v.id} aria-pressed={v.id === variantId} disabled={stockOf(v.id) < 1} onClick={() => setVariantId(v.id)}
              className="h-12 min-w-14 rounded-xl border border-line bg-white px-3 text-sm aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-ivory disabled:cursor-not-allowed disabled:bg-card disabled:text-[#B5AEA5] disabled:line-through">
              {attr(v, "Ukuran") ?? v.name}
            </button>
          ))}
        </div>
        <Link href="/bantuan#ukuran" className="mt-3 inline-block text-sm text-muted underline">Panduan ukuran</Link>
      </fieldset>

      <p className="mt-4 flex items-center gap-2 text-sm" aria-live="polite">
        <span className={`size-2 rounded-full ${stock === 0 ? "bg-red-700" : "bg-[#5E8C61]"}`} />
        {stock == null ? "Pilih ukuran untuk melihat stok" : stock === 0 ? "Habis" : stock <= 3 ? `Tersisa ${stock}` : "Stok tersedia"}
      </p>

      <div className="mt-6 grid gap-2.5">
        <button
          disabled={!selected || !stock}
          onClick={() => selected && add({ variantId: selected.id, slug: product.slug, name: product.name, variantName: selected.name, price: selected.price, basePrice: selected.basePrice, compareAt: product.compareAtPrice, image: product.images[0] ?? "" })}
          className="h-13 rounded-full bg-ink text-ivory transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-40"
        >
          {selected ? "Tambah ke keranjang" : "Pilih ukuran"}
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
