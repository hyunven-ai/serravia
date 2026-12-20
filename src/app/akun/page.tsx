import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Akun", robots: { index: false } };

export default function AkunPage() {
  return (
    <section className="mx-auto max-w-[720px] px-4 py-24 text-center">
      <h1 className="mb-4 font-serif text-5xl">Akun pelanggan</h1>
      <p className="mb-8 text-muted">Masuk dengan email untuk melihat pesanan, alamat, wishlist, dan riwayat try-on. Fitur ini aktif bersama checkout.</p>
      <Link href="/koleksi" className="inline-flex h-13 items-center rounded-full bg-ink px-7 text-ivory">Lanjut belanja</Link>
    </section>
  );
}
