import type { Metadata } from "next";
import Link from "next/link";
import { fillPlaceholders, getReturnPolicyPage } from "@/lib/storefront-pages";

export const metadata: Metadata = { title: "Bantuan", description: "Panduan ukuran, pengiriman, pembayaran, dan retur Serravia." };

const SIZES = [
  ["XS", "78–82", "60–64", "86–90"],
  ["S", "82–86", "64–68", "90–94"],
  ["M", "86–90", "68–72", "94–98"],
  ["L", "90–96", "72–78", "98–104"],
  ["XL", "96–102", "78–84", "104–110"],
];

export default async function BantuanPage() {
  const { page, policy, contact } = await getReturnPolicyPage();
  return (
    <section className="mx-auto max-w-[860px] px-[clamp(16px,4vw,48px)] py-[clamp(48px,7vw,96px)]">
      <h1 className="mb-10 font-serif text-[clamp(40px,5.5vw,72px)] leading-[1.02]">Bantuan</h1>

      <h2 id="ukuran" className="mb-3 font-serif text-3xl">Panduan ukuran</h2>
      <p className="mb-4 text-muted">Ukuran badan dalam sentimeter. Tabel ini contoh awal; ukuran per produk mengikuti size chart di halaman produk.</p>
      <div className="mb-12 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-line">{["Ukuran", "Dada", "Pinggang", "Pinggul"].map((h) => <th key={h} className="py-2 font-medium">{h}</th>)}</tr></thead>
          <tbody>{SIZES.map((r) => <tr key={r[0]} className="border-b border-line">{r.map((c, i) => <td key={i} className="py-2">{c}</td>)}</tr>)}</tbody>
        </table>
      </div>

      <h2 id="pengiriman" className="mb-3 font-serif text-3xl">Pengiriman</h2>
      <p className="mb-12 text-muted">Pesanan dikirim dari Jakarta Utara. Ongkos kirim dan pilihan kurir dihitung otomatis saat checkout berdasarkan kecamatan tujuan dan berat paket.</p>

      <h2 id="pembayaran" className="mb-3 font-serif text-3xl">Pembayaran</h2>
      <p className="mb-12 text-muted">Pembayaran dengan QRIS (semua aplikasi bank dan e-wallet) atau transfer bank. Pesanan diproses setelah pembayaran terkonfirmasi.</p>

      <h2 id="retur" className="mb-3 font-serif text-3xl">Pengembalian dan penukaran</h2>
      <p className="text-muted">
        {fillPlaceholders(page.summary, policy, contact, "plain")}{" "}
        <Link href="/kebijakan-pengembalian" className="text-ink underline underline-offset-4 hover:text-gold">Baca kebijakan pengembalian</Link>
      </p>
    </section>
  );
}
