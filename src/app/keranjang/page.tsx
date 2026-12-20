import type { Metadata } from "next";
import { CartPageClient } from "./cart-page-client";

export const metadata: Metadata = { title: "Keranjang", robots: { index: false } };

export default function KeranjangPage() {
  return (
    <section className="mx-auto max-w-[1100px] px-[clamp(16px,4vw,48px)] py-[clamp(48px,7vw,96px)]">
      <h1 className="mb-10 font-serif text-[clamp(40px,5vw,64px)] leading-[1.02]">Keranjang</h1>
      <CartPageClient />
    </section>
  );
}
