import Link from "next/link";

export default function NotFound() {
  return (
    <section className="mx-auto max-w-[640px] px-4 py-28 text-center">
      <h1 className="mb-4 font-serif text-5xl">Halaman tidak ditemukan</h1>
      <p className="mb-8 text-muted">Produk mungkin sudah tidak tersedia.</p>
      <Link href="/koleksi" className="inline-flex h-13 items-center rounded-full bg-ink px-7 text-ivory">Lihat koleksi</Link>
    </section>
  );
}
