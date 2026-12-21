"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCart } from "@/components/cart/cart-context";
import { useWishlist } from "@/lib/wishlist";

export function MobileBottomNav({ slot3 = "lookbook" }: { slot3?: "lookbook" | "wishlist" | "try_on" }) {
  const pathname = usePathname() ?? "/";
  const { count, setOpen } = useCart();
  const wishlist = useWishlist();
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);

  const shouldHideRoute =
    pathname.startsWith("/checkout") ||
    pathname.startsWith("/pesanan") ||
    pathname.startsWith("/produk/");

  useEffect(() => {
    if (shouldHideRoute) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const onScroll = () => {
      const y = window.scrollY;
      if (y > 80 && y > lastY.current + 8) {
        setHidden(true);
      } else if (y < lastY.current - 8 || y <= 40) {
        setHidden(false);
      }
      lastY.current = y;
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [shouldHideRoute]);

  if (shouldHideRoute) return null;

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <nav
      aria-label="Navigasi cepat seluler"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      className={`fixed inset-x-3 bottom-3 z-30 rounded-2xl border border-line bg-ivory/92 px-2 py-1.5 shadow-[0_10px_30px_rgba(28,25,23,0.12)] backdrop-blur-md transition-transform duration-300 lg:hidden ${
        hidden ? "translate-y-[140%]" : "translate-y-0"
      }`}
    >
      <div className="grid grid-cols-5 items-center">
        <NavItem href="/" label="Beranda" active={isActive("/")}>
          <path d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1h-5v-6h-5v6h-5a1 1 0 0 1-1-1z" />
        </NavItem>

        <NavItem href="/koleksi" label="Koleksi" active={isActive("/koleksi")}>
          <rect x="4" y="4" width="6.5" height="6.5" rx="1.2" />
          <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2" />
          <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2" />
          <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2" />
        </NavItem>

        {slot3 === "wishlist" ? (
          <NavItem href="/wishlist" label="Wishlist" active={isActive("/wishlist")} badge={wishlist.length}>
            <path d="M12 20.3s-7-4.5-9.2-8.4C1.2 9 2.7 5.5 6 5.1c2-.2 3.7.8 4.6 2.1h2.8c.9-1.3 2.6-2.3 4.6-2.1 3.3.4 4.8 3.9 3.2 6.8-2.2 3.9-9.2 8.4-9.2 8.4Z" />
          </NavItem>
        ) : slot3 === "try_on" ? (
          <NavItem href="/try-on" label="Fitting" active={isActive("/try-on")}>
            <path d="M12 3l2.2 4.8L19 10l-4.8 2.2L12 17l-2.2-4.8L5 10l4.8-2.2z" />
          </NavItem>
        ) : (
          <NavItem href="/lookbook" label="Lookbook" active={isActive("/lookbook")}>
            <rect x="4" y="4" width="7" height="16" rx="1" />
            <rect x="13" y="4" width="7" height="16" rx="1" />
          </NavItem>
        )}

        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`Tas belanja, ${count} barang`}
          className="relative flex flex-col items-center justify-center gap-0.5 py-1 text-muted transition hover:text-ink"
        >
          <span className="relative">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M5 8h14l-1.2 12H6.2z" />
              <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
            </svg>
            {count > 0 && (
              <span className="absolute -right-2 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] font-semibold text-white">
                {count}
              </span>
            )}
          </span>
          <span className="text-[11px] leading-none">Tas</span>
        </button>

        <NavItem href="/akun" label="Akun" active={isActive("/akun")}>
          <circle cx="12" cy="8.5" r="3.6" />
          <path d="M5 20c1.4-3.4 4-4.8 7-4.8s5.6 1.4 7 4.8" />
        </NavItem>
      </div>
    </nav>
  );
}

function NavItem({
  href,
  label,
  active,
  badge,
  children,
}: {
  href: string;
  label: string;
  active: boolean;
  badge?: number;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex flex-col items-center justify-center gap-0.5 py-1 transition ${
        active ? "font-medium text-ink" : "text-muted hover:text-ink"
      }`}
    >
      <span className="relative">
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5">
          {children}
        </svg>
        {badge !== undefined && badge > 0 && (
          <span className="absolute -right-2 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] font-semibold text-white">
            {badge}
          </span>
        )}
      </span>
      <span className="text-[11px] leading-none">{label}</span>
      <span className={`mt-0.5 size-1 rounded-full ${active ? "bg-gold" : "bg-transparent"}`} />
    </Link>
  );
}
