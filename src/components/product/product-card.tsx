"use client";

import Image from "next/image";
import Link from "next/link";
import { useCart } from "@/components/cart/cart-context";
import { rupiah } from "@/lib/format";
import { attr, type Product } from "@/lib/types";

const SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL"];

/** Kartu produk: foto kedua saat hover, tambah cepat per ukuran (warna pertama). */
export function ProductCard({ product, priority = false }: { product: Product; priority?: boolean }) {
  const { add } = useCart();
  const firstColor = product.variants.map((v) => attr(v, "Warna")).find(Boolean);
  const quick = product.variants
    .filter((v) => attr(v, "Warna") === firstColor)
    .sort((a, b) => SIZE_ORDER.indexOf(attr(a, "Ukuran") ?? "") - SIZE_ORDER.indexOf(attr(b, "Ukuran") ?? ""));
  const colors = [...new Set(product.variants.map((v) => attr(v, "Warna")).filter(Boolean))] as string[];
  const [img1, img2] = product.images;

  return (
    <article className="group">
      <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-stone">
        <Link href={`/produk/${product.slug}`} aria-label={product.name} className="absolute inset-0">
          {img1 && (
            <Image src={img1} alt={product.name} fill sizes="(max-width: 640px) 72vw, 360px" priority={priority}
              className="object-cover transition duration-[1200ms] ease-editorial group-hover:scale-[1.04]" />
          )}
          {img2 && (
            <Image src={img2} alt="" fill sizes="(max-width: 640px) 72vw, 360px"
              className="object-cover opacity-0 transition-opacity duration-700 ease-editorial group-hover:opacity-100" />
          )}
        </Link>
        <div className="pointer-events-none absolute left-3 top-3 z-10 flex gap-1.5">
          {product.badges.map((b) => (
            <span key={b} className="rounded-full bg-ivory/95 px-2.5 py-1 text-xs font-medium">{b}</span>
          ))}
          {product.tryOnEnabled && <span className="rounded-full bg-ink px-2.5 py-1 text-xs font-medium text-[#F2D9A8]">✦ Coba AI</span>}
          {product.totalAvailable === 0 && <span className="rounded-full bg-ivory/95 px-2.5 py-1 text-xs font-medium">Habis</span>}
        </div>
        {quick.length > 0 && (
          <div className="absolute inset-x-3 bottom-3 z-10 flex translate-y-[130%] justify-center gap-1.5 rounded-xl bg-ivory/95 p-2.5 transition-transform duration-400 ease-editorial group-focus-within:translate-y-0 group-hover:translate-y-0">
            {quick.map((v) => (
              <button
                key={v.id}
                disabled={v.available < 1}
                onClick={() => add({ variantId: v.id, slug: product.slug, name: product.name, variantName: v.name, price: v.price, image: img1 ?? "" })}
                className="h-9 min-w-10 rounded-lg border border-line bg-white text-[13px] hover:border-ink disabled:opacity-35"
                aria-label={`Tambah ${product.name} ukuran ${attr(v, "Ukuran")}`}
              >
                {attr(v, "Ukuran") ?? v.name}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex justify-between gap-3 px-1 pt-3.5">
        <div>
          <h3 className="font-serif text-xl leading-tight">
            <Link href={`/produk/${product.slug}`}>{product.name}</Link>
          </h3>
          <p className="text-[13px] text-muted">{product.category}</p>
        </div>
        <p className="whitespace-nowrap text-[15px]">
          {product.compareAtPrice && <s className="mr-1.5 text-[13px] text-muted">{rupiah(product.compareAtPrice)}</s>}
          {rupiah(product.priceFrom)}
        </p>
      </div>
      {colors.length > 1 && <p className="px-1 pt-1 text-[13px] text-muted">{colors.length} warna</p>}
    </article>
  );
}
