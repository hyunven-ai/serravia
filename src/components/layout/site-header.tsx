"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/components/cart/cart-context";
import {
  DEFAULT_NAVIGATION,
  DEFAULT_SETTINGS,
  isSafeHref,
  type BrandingSettings,
  type NavigationSettings,
} from "@/lib/site-settings-defaults";
import type { TaxonomyCategory, TaxonomyMaterial } from "@/lib/taxonomy-shared";
import type { Product } from "@/lib/types";
import { useWishlist } from "@/lib/wishlist";
import { track } from "@/lib/analytics";
import { CategoryMenu } from "./category-menu";

export function SiteHeader({
  announcement = DEFAULT_SETTINGS.branding.announcement,
  navigation = DEFAULT_NAVIGATION,
  products = [],
  categories = [],
  materials = [],
}: {
  announcement?: BrandingSettings["announcement"];
  navigation?: NavigationSettings;
  products?: Product[];
  categories?: TaxonomyCategory[];
  materials?: TaxonomyMaterial[];
}) {
  const { count, setOpen } = useCart();
  const wishlist = useWishlist();
  const [menuOpen, setMenuOpen] = useState(false);
  const [focusSearch, setFocusSearch] = useState(false);

  const openMenu = (withSearch: boolean) => {
    setFocusSearch(withSearch);
    setMenuOpen(true);
    track("category_menu_open", { props: { source: withSearch ? "search" : "hamburger" } });
  };

  return (
    <>
      {announcement.enabled && announcement.text && (
        announcement.href ? (
          <Link
            href={announcement.href}
            className="block bg-ink px-4 py-2 text-center text-[12px] text-[#E9E4DA] transition hover:text-ivory sm:py-2.5 sm:text-[13px]"
          >
            {announcement.text}
          </Link>
        ) : (
          <div className="bg-ink px-4 py-2 text-center text-[12px] text-[#E9E4DA] sm:py-2.5 sm:text-[13px]">
            {announcement.text}
          </div>
        )
      )}
      <header className="sticky top-0 z-30 border-b border-line bg-ivory/90 backdrop-blur-md">
        <div className="mx-auto grid h-16 max-w-[1320px] grid-cols-[auto_1fr_auto] items-center px-[clamp(16px,4vw,48px)] lg:h-[72px] lg:grid-cols-[1fr_auto_1fr]">
          <nav aria-label="Utama" className="hidden gap-7 text-sm lg:flex">
            {navigation.headerDesktop
              .filter((n) => n.href && isSafeHref(n.href))
              .map((n) => (
                <Link key={`${n.href}-${n.label}`} href={n.href} className="text-muted transition hover:text-ink">
                  {n.label}
                </Link>
              ))}
          </nav>

          <button
            type="button"
            className="grid size-10 place-items-center rounded-full hover:bg-stone lg:hidden"
            aria-label="Menu kategori"
            aria-expanded={menuOpen}
            onClick={() => openMenu(false)}
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>

          <Link href="/" className="flex items-center gap-2 justify-self-center sm:gap-3" aria-label="Serravia beranda">
            <Image src="/brand/serravia-mark@2x.webp" alt="" width={27} height={40} priority className="h-9 w-auto lg:h-10" />
            <Image src="/brand/serravia-wordmark@2x.webp" alt="SERRAVIA" width={126} height={18} priority className="h-[16px] w-auto lg:h-[18px]" />
          </Link>

          <div className="flex items-center justify-end gap-0.5 sm:gap-1">
            <button
              type="button"
              onClick={() => openMenu(true)}
              className="grid size-10 place-items-center rounded-full hover:bg-stone"
              aria-label="Cari produk"
            >
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
            </button>

            <Link href="/wishlist" className="relative grid size-10 place-items-center rounded-full hover:bg-stone max-[359px]:hidden" aria-label={`Wishlist, ${wishlist.length} barang`}>
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M12 20.3s-7-4.5-9.2-8.4C1.2 9 2.7 5.5 6 5.1c2-.2 3.7.8 4.6 2.1h2.8c.9-1.3 2.6-2.3 4.6-2.1 3.3.4 4.8 3.9 3.2 6.8-2.2 3.9-9.2 8.4-9.2 8.4Z" />
              </svg>
              {wishlist.length > 0 && (
                <span className="absolute right-1.5 top-2 size-2 rounded-full bg-gold" />
              )}
            </Link>

            <Link href="/akun" className="hidden size-10 place-items-center rounded-full hover:bg-stone lg:grid" aria-label="Akun">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5">
                <circle cx="12" cy="8.5" r="3.8" />
                <path d="M4.5 20c1.4-3.6 4.2-5.2 7.5-5.2s6.1 1.6 7.5 5.2" />
              </svg>
            </Link>

            <button
              type="button"
              onClick={() => setOpen(true)}
              data-cart-target
              className="relative grid size-10 place-items-center rounded-full hover:bg-stone"
              aria-label={`Keranjang, ${count} barang`}
            >
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M5 8h14l-1.2 12H6.2z" />
                <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
              </svg>
              {count > 0 && (
                <span key={count} className="animate-badge absolute right-1 top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-gold px-1 text-[11px] text-white">
                  {count}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      <CategoryMenu
        open={menuOpen}
        focusSearch={focusSearch}
        onClose={() => setMenuOpen(false)}
        products={products}
        categories={categories}
        materials={materials}
        menuConfig={navigation.menu}
      />
    </>
  );
}
