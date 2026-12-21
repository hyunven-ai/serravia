"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect } from "react";
import { rupiah } from "@/lib/format";
import { useCart } from "./cart-context";
import { QtyControl } from "./qty-control";
import { useCartQuote } from "./use-cart-quote";
import { FreeShippingProgress } from "./free-shipping-progress";
import { PriceTag } from "@/components/product/price-tag";
import { cartLinePrice, freeShippingFor } from "@/lib/pricing";

export function CartDrawer() {
  const { items, open, setOpen } = useCart();
  const quote = useCartQuote(items);
  const net = quote.subtotal - quote.discount;
  const fs = freeShippingFor(quote.freeShipping, net);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  return (
    <>
      <div
        aria-hidden
        onClick={() => setOpen(false)}
        className={`fixed inset-0 z-40 bg-ink/45 transition-opacity duration-300 ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
      />
      <aside
        aria-label="Keranjang"
        aria-hidden={!open}
        inert={!open}
        className={`fixed inset-y-0 right-0 z-50 flex w-full max-w-[440px] flex-col bg-ivory transition-transform duration-500 ease-editorial ${open ? "translate-x-0" : "translate-x-full"}`}
      >
        <div className="flex items-center justify-between border-b border-line px-6 py-5">
          <h2 className="font-serif text-3xl">Keranjang</h2>
          <button onClick={() => setOpen(false)} className="grid size-11 place-items-center rounded-full hover:bg-stone" aria-label="Tutup keranjang">
            ✕
          </button>
        </div>
        <div className="flex-1 overflow-auto px-6">
          {items.length === 0 ? (
            <p className="py-16 text-center text-muted">Keranjang masih kosong.</p>
          ) : (
            items.map((i) => (
              <div key={i.variantId} className="grid grid-cols-[80px_1fr_auto] items-center gap-4 border-b border-line py-4">
                <Image src={i.image} alt="" width={80} height={100} className="h-[100px] w-20 rounded-lg object-cover" />
                <div>
                  <Link href={`/produk/${i.slug}`} onClick={() => setOpen(false)} className="font-medium hover:underline">
                    {i.name}
                  </Link>
                  <p className="text-sm text-muted">{i.variantName}</p>
                  <p className="text-sm">
                    <PriceTag value={cartLinePrice(i)} showBadge={false} />
                  </p>
                </div>
                <QtyControl variantId={i.variantId} qty={i.qty} />
              </div>
            ))
          )}
        </div>
        <div className="border-t border-line px-6 py-5">
          <FreeShippingProgress fs={fs} className="mb-4" />
          {quote.discount > 0 && (
            <div className="mb-2 flex justify-between text-sm text-gold">
              <span>Hemat {quote.looks.map((l) => l.title).join(", ")}</span>
              <span>−{rupiah(quote.discount)}</span>
            </div>
          )}
          <div className="mb-4 flex justify-between">
            <span>Subtotal</span>
            <b className="font-medium">{rupiah(net)}</b>
          </div>
          <Link
            href="/keranjang"
            onClick={() => setOpen(false)}
            className="flex h-13 items-center justify-center rounded-full bg-ink text-ivory transition hover:-translate-y-0.5"
          >
            Lihat keranjang &amp; checkout
          </Link>
          <p className="mt-3 text-center text-sm text-muted">Bayar dengan QRIS atau transfer bank</p>
        </div>
      </aside>
    </>
  );
}
