"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { useCart } from "@/components/cart/cart-context";
import { QtyControl } from "@/components/cart/qty-control";
import { rupiah } from "@/lib/format";
import { useCartQuote } from "@/components/cart/use-cart-quote";
import { FreeShippingProgress } from "@/components/cart/free-shipping-progress";
import { PriceTag } from "@/components/product/price-tag";
import { cartLinePrice, freeShippingFor } from "@/lib/pricing";
import { track } from "@/lib/analytics";

export function CartPageClient() {
  const { items } = useCart();
  const quote = useCartQuote(items);
  const subtotal = quote.subtotal;
  const net = subtotal - quote.discount;
  const fs = freeShippingFor(quote.freeShipping, net);
  const tracked = useRef(false);

  useEffect(() => {
    if (tracked.current || items.length === 0) return;
    tracked.current = true;
    track("view_cart", { value: subtotal });
  }, [items.length, subtotal]);
  if (items.length === 0)
    return (
      <div className="py-16 text-center">
        <p className="mb-6 text-muted">Keranjang masih kosong.</p>
        <Link href="/koleksi" className="inline-flex h-13 items-center rounded-full bg-ink px-7 text-ivory">Lihat koleksi</Link>
      </div>
    );

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_360px]">
      <div>
        {items.map((i) => (
          <div key={i.variantId} className="grid grid-cols-[96px_1fr_auto] items-center gap-5 border-b border-line py-5">
            <Image src={i.image} alt="" width={96} height={120} className="h-[120px] w-24 rounded-xl object-cover" />
            <div>
              <Link href={`/produk/${i.slug}`} className="font-serif text-xl">{i.name}</Link>
              <p className="text-sm text-muted">{i.variantName}</p>
              <p className="mt-1 text-sm">
                <PriceTag value={cartLinePrice(i)} />
                {i.qty > 1 && <span className="ml-1.5 text-muted">× {i.qty} = {rupiah(i.price * i.qty)}</span>}
              </p>
            </div>
            <QtyControl variantId={i.variantId} qty={i.qty} />
          </div>
        ))}
      </div>
      <aside className="h-fit rounded-2xl bg-card p-6">
        <FreeShippingProgress fs={fs} className="mb-3" />
        <div className="flex justify-between py-2"><span>Subtotal</span><span>{rupiah(subtotal)}</span></div>
        {quote.looks.map((l) => (
          <div key={l.title} className="flex justify-between py-2 text-gold"><span>Lengkapi look: {l.title} (−{l.percent}%)</span><span>−{rupiah(l.amount)}</span></div>
        ))}
        <div className="flex justify-between border-b border-line py-2 text-muted"><span>Ongkos kirim</span><span>{fs?.eligible ? (fs.maxSubsidy > 0 ? `Gratis hingga ${rupiah(fs.maxSubsidy)}` : "Gratis") : "Dihitung saat checkout"}</span></div>
        <div className="flex justify-between py-4 text-lg"><span>Total</span><b className="font-medium">{rupiah(net)}</b></div>
        <Link href="/checkout" className="flex h-13 w-full items-center justify-center rounded-full bg-ink text-ivory transition-opacity hover:opacity-90">
          Lanjut ke checkout
        </Link>
        <p className="mt-3 text-center text-[13px] text-muted">Bayar dengan QRIS (semua e-wallet &amp; m-banking).</p>
      </aside>
    </div>
  );
}
