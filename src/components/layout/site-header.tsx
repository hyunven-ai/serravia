"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/components/cart/cart-context";

import { DEFAULT_SETTINGS, type BrandingSettings } from "@/lib/site-settings-defaults";

const NAV = [
  { href: "/koleksi", label: "Koleksi" },
  { href: "/try-on", label: "AI Fitting Room" },
  { href: "/lookbook", label: "Lookbook" },
  { href: "/tentang", label: "Tentang" },
];

export function SiteHeader({
  announcement = DEFAULT_SETTINGS.branding.announcement,
}: {
  announcement?: BrandingSettings["announcement"];
}) {
  const { count, setOpen } = useCart();
  const [menu, setMenu] = useState(false);

  return (
    <>
      {announcement.enabled && announcement.text && (
        announcement.href ? (
          <Link
            href={announcement.href}
            className="block bg-ink px-4 py-2.5 text-center text-[13px] text-[#E9E4DA] transition hover:text-ivory"
          >
            {announcement.text}
          </Link>
        ) : (
          <div className="bg-ink px-4 py-2.5 text-center text-[13px] text-[#E9E4DA]">
            {announcement.text}
          </div>
        )
      )}
      <header className="sticky top-0 z-30 border-b border-line bg-ivory/90 backdrop-blur-md">
        <div className="mx-auto grid h-[72px] max-w-[1320px] grid-cols-[auto_1fr_auto] items-center px-[clamp(16px,4vw,48px)] lg:grid-cols-[1fr_auto_1fr]">
          <nav aria-label="Utama" className="hidden gap-7 text-sm lg:flex">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="text-muted transition hover:text-ink">
                {n.label}
              </Link>
            ))}
          </nav>
          <button className="grid size-11 place-items-center rounded-full hover:bg-stone lg:hidden" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          </button>

          <Link href="/" className="flex items-center gap-3 justify-self-center" aria-label="Serravia beranda">
            <Image src="/brand/serravia-mark@2x.webp" alt="" width={27} height={40} priority className="h-10 w-auto" />
            <Image src="/brand/serravia-wordmark@2x.webp" alt="SERRAVIA" width={126} height={18} priority className="hidden h-[18px] w-auto sm:block" />
          </Link>

          <div className="flex justify-end gap-1">
            <Link href="/akun" className="grid size-11 place-items-center rounded-full hover:bg-stone" aria-label="Akun">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="12" cy="8.5" r="3.8" /><path d="M4.5 20c1.4-3.6 4.2-5.2 7.5-5.2s6.1 1.6 7.5 5.2" /></svg>
            </Link>
            <button onClick={() => setOpen(true)} className="relative grid size-11 place-items-center rounded-full hover:bg-stone" aria-label={`Keranjang, ${count} barang`}>
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M5 8h14l-1.2 12H6.2z" /><path d="M9 8V6.5a3 3 0 0 1 6 0V8" /></svg>
              {count > 0 && (
                <span className="absolute right-1 top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-gold px-1 text-[11px] text-white">{count}</span>
              )}
            </button>
          </div>
        </div>
        {menu && (
          <nav aria-label="Menu seluler" className="border-t border-line bg-ivory px-4 pb-4 lg:hidden">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} onClick={() => setMenu(false)} className="block border-b border-line py-4 font-serif text-2xl">
                {n.label}
              </Link>
            ))}
          </nav>
        )}
      </header>
    </>
  );
}
