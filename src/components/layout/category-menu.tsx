"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_NAVIGATION, isSafeHref, type NavigationSettings } from "@/lib/site-settings-defaults";
import {
  DEFAULT_MATERIALS,
  deriveCategoriesFromProducts,
  type TaxonomyCategory,
  type TaxonomyMaterial,
} from "@/lib/taxonomy-shared";
import type { Product } from "@/lib/types";
import { canOptimize } from "@/lib/image-src";
import { useWishlist } from "@/lib/wishlist";

export function CategoryMenu({
  open,
  focusSearch,
  onClose,
  products,
  categories: propCategories,
  materials: propMaterials,
  menuConfig = DEFAULT_NAVIGATION.menu,
}: {
  open: boolean;
  focusSearch?: boolean;
  onClose: () => void;
  products: Product[];
  categories?: TaxonomyCategory[];
  materials?: TaxonomyMaterial[];
  menuConfig?: NavigationSettings["menu"];
}) {
  const router = useRouter();
  const wishlist = useWishlist();
  const [tab, setTab] = useState<"kategori" | "material" | "lookbook">("kategori");
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    if (focusSearch) {
      setTimeout(() => searchRef.current?.focus(), 60);
    }
    return () => window.removeEventListener("keydown", onKey);
  }, [open, focusSearch, onClose]);

  const categories = useMemo(() => {
    const list = propCategories !== undefined ? propCategories : deriveCategoriesFromProducts(products);
    return list
      .filter((c) => c.showInMenu && c.productCount > 0)
      .map((c) => ({
        slug: c.slug,
        name: c.name,
        image: c.imageUrl ?? "/images/hero-editorial.webp",
      }));
  }, [propCategories, products]);

  const materials = useMemo(() => {
    const list = propMaterials !== undefined ? propMaterials : DEFAULT_MATERIALS;
    return list
      .filter((m) => m.productCount > 0)
      .map((m) => ({
        slug: m.slug,
        name: m.name,
        image: m.imageUrl ?? "/images/atelier-textile.webp",
      }));
  }, [propMaterials]);
  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    onClose();
    router.push(q ? `/koleksi?q=${encodeURIComponent(q)}` : "/koleksi");
  };

  return (
    <div
      role="dialog"
      aria-modal={open}
      aria-hidden={!open}
      aria-label="Menu kategori Serravia"
      className={`fixed inset-0 z-50 flex flex-col bg-ivory transition-all duration-300 ease-editorial motion-reduce:transition-none ${
        open ? "visible translate-y-0 opacity-100" : "invisible pointer-events-none translate-y-3 opacity-0"
      }`}
    >
      {/* Top Search + Wishlist + Close */}
      <div className="mx-auto flex w-full max-w-[1320px] items-center gap-2 border-b border-line px-4 py-3">
        <form onSubmit={submitSearch} className="relative flex-1">
          <svg
            viewBox="0 0 24 24"
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari blazer, linen, rok..."
            className="h-10 w-full rounded-full border border-line bg-white/80 pl-10 pr-4 text-sm outline-none focus:border-ink"
          />
        </form>
        <Link
          href="/wishlist"
          onClick={onClose}
          aria-label={`Wishlist (${wishlist.length})`}
          className="relative grid size-10 place-items-center rounded-full hover:bg-stone"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M12 20.3s-7-4.5-9.2-8.4C1.2 9 2.7 5.5 6 5.1c2-.2 3.7.8 4.6 2.1h2.8c.9-1.3 2.6-2.3 4.6-2.1 3.3.4 4.8 3.9 3.2 6.8-2.2 3.9-9.2 8.4-9.2 8.4Z" />
          </svg>
          {wishlist.length > 0 && (
            <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-gold" />
          )}
        </Link>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup menu"
          className="grid size-10 place-items-center rounded-full hover:bg-stone"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>

      {/* Tabs */}
      <div className="mx-auto flex w-full max-w-[1320px] gap-6 border-b border-line px-4 text-sm">
        {(
          [
            ["kategori", "Kategori"],
            ...(menuConfig.showMaterials && materials.length > 0 ? ([["material", "Material"]] as const) : []),
            ["lookbook", "Lookbook"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`border-b-2 py-3 font-medium transition ${
              tab === key ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="mx-auto w-full max-w-[1320px] flex-1 overflow-y-auto px-4 py-6">
        {tab === "kategori" && (
          <div className="space-y-8">
            {menuConfig.showCategoryGrid && categories.length > 0 && (
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
                {categories.map((cat) => (
                  <Link
                    key={cat.slug}
                    href={`/kategori/${cat.slug}`}
                    onClick={onClose}
                    className="group text-center"
                  >
                    <div className="relative aspect-square overflow-hidden rounded-xl bg-card">
                      <Image
                        src={cat.image}
                        alt={cat.name}
                        fill
                        unoptimized={!canOptimize(cat.image)}
                        sizes="(max-width: 640px) 30vw, 180px"
                        className="object-cover transition duration-500 group-hover:scale-105"
                      />
                    </div>
                    <span className="mt-2 block text-xs font-medium text-ink">{cat.name}</span>
                  </Link>
                ))}
              </div>
            )}

            {menuConfig.showMaterials && materials.length > 0 && (
              <div>
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">
                  Belanja per material
                </h3>
                <div className="grid grid-cols-3 gap-3 sm:max-w-md">
                  {materials.map((m) => (
                    <Link
                      key={m.slug}
                      href={`/koleksi?material=${encodeURIComponent(m.slug)}`}
                      onClick={onClose}
                      className="relative flex h-16 items-center justify-center overflow-hidden rounded-xl bg-ink text-ivory"
                    >
                      <Image src={m.image} alt="" fill unoptimized={!canOptimize(m.image)} className="object-cover opacity-55" />
                      <span className="relative font-serif text-lg font-medium">{m.name}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "material" && (
          <div className="grid gap-3 sm:grid-cols-3">
            {materials.map((m) => (
              <Link
                key={m.slug}
                href={`/koleksi?material=${encodeURIComponent(m.slug)}`}
                onClick={onClose}
                className="relative flex h-36 items-end overflow-hidden rounded-2xl bg-ink p-4 text-ivory"
              >
                <Image src={m.image} alt={m.name} fill unoptimized={!canOptimize(m.image)} className="object-cover opacity-65" />
                <span className="relative font-serif text-2xl">{m.name}</span>
              </Link>
            ))}
          </div>
        )}

        {tab === "lookbook" && (
          <div className="space-y-3">
            <Link
              href="/lookbook"
              onClick={onClose}
              className="block rounded-2xl border border-line bg-card p-5 transition hover:border-ink"
            >
              <p className="text-xs font-medium text-gold">CHAPTER 01</p>
              <p className="mt-1 font-serif text-2xl">Lihat Semua Lookbook →</p>
            </Link>
          </div>
        )}

        <div className="mt-8 divide-y divide-line border-t border-line text-sm">
          {menuConfig.links
            .filter((item) => item.href && isSafeHref(item.href))
            .map((item) => (
              <Link
                key={`${item.href}-${item.label}`}
                href={item.href}
                onClick={onClose}
                className="flex items-center justify-between py-3.5 text-ink hover:text-gold"
              >
                <span>{item.label}</span>
                <span className="text-muted">›</span>
              </Link>
            ))}
        </div>
      </div>
    </div>
  );
}
