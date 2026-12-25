"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { useCart } from "@/components/cart/cart-context";
import { priceDisplay } from "@/lib/pricing";
import { resolveColorSwatch, sortColors, sortSizes, type TaxonomyColor } from "@/lib/taxonomy-shared";
import { attr, type Product } from "@/lib/types";
import { canOptimize } from "@/lib/image-src";
import { PriceTag } from "./price-tag";
import { WishlistButton } from "./wishlist-button";

/** Kartu produk: foto 3:4 bersih, wishlist hati, titik warna varian, tambah cepat saat hover. */
export function ProductCard({
  product,
  priority = false,
  colorSwatches = [],
  sizeOrder,
}: {
  product: Product;
  priority?: boolean;
  colorSwatches?: TaxonomyColor[];
  sizeOrder?: string[];
}) {
  const { add } = useCart();
  const photo = useRef<HTMLAnchorElement>(null);
  const firstColor = product.variants.map((v) => attr(v, "Warna")).find(Boolean);
  const quickVariants = product.variants.filter((v) => attr(v, "Warna") === firstColor);
  const orderedSizes = sortSizes(
    quickVariants.map((v) => attr(v, "Ukuran") ?? v.name),
    sizeOrder,
  );
  const quick = [...quickVariants].sort(
    (a, b) => orderedSizes.indexOf(attr(a, "Ukuran") ?? a.name) - orderedSizes.indexOf(attr(b, "Ukuran") ?? b.name),
  );
  const rawColors = [...new Set(product.variants.map((v) => attr(v, "Warna")).filter(Boolean))] as string[];
  const colors = sortColors(rawColors, colorSwatches);
  const dotColors = colors
    .map((c) => ({ value: c, ...resolveColorSwatch(c, colorSwatches) }))
    .filter((c): c is { value: string; hex: string; label: string; family: string | null; position: number } => Boolean(c.hex));
  const [img1, img2] = product.images;
  const topBadge = product.totalAvailable === 0 ? "Habis" : product.badges[0];

  return (
    <article className="group">
      <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-stone">
        <Link ref={photo} href={`/produk/${product.slug}`} aria-label={product.name} className="absolute inset-0">
          {img1 && (
            <Image
              src={img1}
              alt={product.name}
              fill
              unoptimized={!canOptimize(img1)}
              sizes="(max-width: 640px) 48vw, 360px"
              priority={priority}
              className="object-cover transition duration-[1200ms] ease-editorial group-hover:scale-[1.04]"
            />
          )}
          {img2 && (
            <Image
              src={img2}
              alt=""
              fill
              unoptimized={!canOptimize(img2)}
              sizes="(max-width: 640px) 48vw, 360px"
              className="object-cover opacity-0 transition-[opacity,scale] duration-[700ms,1200ms] ease-editorial group-hover:scale-[1.04] group-hover:opacity-100"
            />
          )}
        </Link>

        {/* Maksimal 1 badge halus di kiri atas agar tidak menutupi busana */}
        {topBadge && (
          <span className="pointer-events-none absolute left-2.5 top-2.5 z-10 rounded-full bg-ink/85 px-2.5 py-0.5 text-[10px] font-medium tracking-wider text-ivory uppercase">
            {topBadge}
          </span>
        )}

        {/* Ikon wishlist di kanan atas */}
        <WishlistButton
          productId={product.id}
          name={product.name}
          price={product.priceFrom}
          className="absolute right-2.5 top-2.5 z-10"
        />

        {quick.length > 0 && (
          <div className="absolute inset-x-3 bottom-3 z-10 hidden translate-y-[130%] justify-center gap-1.5 rounded-xl bg-ivory/95 p-2.5 transition-transform duration-400 ease-editorial group-focus-within:translate-y-0 group-hover:translate-y-0 lg:flex">
            {quick.map((v) => (
              <button
                key={v.id}
                disabled={v.available < 1}
                onClick={() =>
                  add(
                    {
                    variantId: v.id,
                    slug: product.slug,
                    name: product.name,
                    variantName: v.name,
                    price: v.price,
                    basePrice: v.basePrice,
                    compareAt: product.compareAtPrice,
                    image: v.imageUrl ?? img1 ?? "",
                    },
                    1,
                    photo.current,
                  )
                }
                className="h-9 min-w-10 rounded-lg border border-line bg-white text-[13px] hover:border-ink disabled:opacity-35"
                aria-label={`Tambah ${product.name} ukuran ${attr(v, "Ukuran")}`}
              >
                {attr(v, "Ukuran") ?? v.name}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="px-0.5 pt-2.5">
        <h3 className="truncate font-serif text-[17px] leading-snug sm:text-xl">
          <Link href={`/produk/${product.slug}`}>{product.name}</Link>
        </h3>
        <p className="mt-0.5 text-[14px] font-medium text-ink">
          <PriceTag value={priceDisplay(product)} />
        </p>
        {dotColors.length > 0 && (
          <div className="mt-1.5 flex items-center gap-1.5" aria-label={`${dotColors.length} pilihan warna`}>
            {dotColors.slice(0, 4).map((c) => (
              <span
                key={c.value}
                title={c.label}
                className="size-3 rounded-full border border-ink/15"
                style={{ backgroundColor: c.hex }}
              />
            ))}
            {dotColors.length > 4 && (
              <span className="text-[11px] text-muted">+{dotColors.length - 4}</span>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
