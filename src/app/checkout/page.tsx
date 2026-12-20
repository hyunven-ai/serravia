import type { Metadata } from "next";
import { isSampleCatalog } from "@/lib/catalog";
import { isShippingConfigured } from "@/lib/shipping";
import { CheckoutClient } from "./checkout-client";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default function CheckoutPage() {
  const reason = isSampleCatalog() || !process.env.SUPABASE_SERVICE_ROLE_KEY
    ? "Checkout belum aktif: toko belum terhubung ke database Tokol."
    : !isShippingConfigured()
      ? "Checkout belum aktif: cek ongkir (RajaOngkir) belum diatur."
      : null;
  return (
    <section className="mx-auto max-w-[1100px] px-[clamp(16px,4vw,48px)] py-[clamp(40px,6vw,80px)]">
      <h1 className="mb-8 font-serif text-[clamp(40px,5vw,64px)] leading-[1.02]">Checkout</h1>
      <CheckoutClient disabledReason={reason} />
    </section>
  );
}
