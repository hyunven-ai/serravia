import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Syarat dan ketentuan" };

export default function SyaratPage() {
  return (
    <section className="mx-auto max-w-[760px] px-4 py-20">
      <h1 className="mb-6 font-serif text-5xl">Syarat dan ketentuan</h1>
      <p className="text-muted">Draf disusun sebelum peluncuran: pemesanan, pembayaran, pengiriman, dan penggunaan AI try-on.</p>
      <p className="mt-4 text-muted">
        Ketentuan tukar dan pengembalian dana ada di{" "}
        <Link href="/kebijakan-pengembalian" className="text-ink underline underline-offset-4 hover:text-gold">Kebijakan Pengembalian</Link>.
      </p>
    </section>
  );
}
