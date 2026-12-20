import type { Metadata } from "next";

export const metadata: Metadata = { title: "Syarat dan ketentuan" };

export default function SyaratPage() {
  return (
    <section className="mx-auto max-w-[760px] px-4 py-20">
      <h1 className="mb-6 font-serif text-5xl">Syarat dan ketentuan</h1>
      <p className="text-muted">Draf disusun sebelum peluncuran: pemesanan, pembayaran, pengiriman, retur, dan penggunaan AI try-on.</p>
    </section>
  );
}
