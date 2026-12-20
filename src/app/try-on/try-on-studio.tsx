"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { track } from "@/lib/analytics";
import type { Product } from "@/lib/types";

/**
 * Antarmuka AI Fitting Room. Tahap 6 menyambungkan tombol "Lihat hasil" ke /api/try-on
 * (fal.ai FASHN). Untuk sekarang: pilih produk, unggah foto, izin — lalu info segera hadir.
 */
export function TryOnStudio({ products }: { products: Product[] }) {
  const params = useSearchParams();
  const [slug, setSlug] = useState(params.get("produk") ?? products[0]?.slug);
  const [photo, setPhoto] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const product = products.find((p) => p.slug === slug) ?? products[0];

  if (!product) return <p className="text-muted">Belum ada produk yang bisa dicoba.</p>;

  return (
    <div className="grid overflow-hidden rounded-3xl bg-card lg:grid-cols-2">
      <div className="relative min-h-[420px] bg-stone">
        {product.images[0] && <Image src={product.images[0]} alt={product.name} fill sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover" />}
      </div>
      <div className="flex flex-col gap-5 p-[clamp(24px,4vw,48px)]">
        <label className="grid gap-2 text-sm">
          Busana yang dicoba
          <select value={product.slug} onChange={(e) => { setSlug(e.target.value); setSubmitted(false); }}
            className="h-12 rounded-xl border border-line bg-white px-3 text-base">
            {products.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
          </select>
        </label>

        <label className="cursor-pointer rounded-2xl border-[1.5px] border-dashed border-ink/30 p-7 text-center transition hover:border-gold hover:bg-white">
          <input type="file" accept="image/*" capture="user" className="sr-only"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) setPhoto(URL.createObjectURL(f)); }} />
          <b className="font-medium">{photo ? "Ganti foto" : "Unggah atau ambil foto badan"}</b>
          <br />
          <span className="text-[13px] text-muted">Berdiri tegak menghadap kamera, seluruh badan terlihat.</span>
        </label>
        {photo && (
          // eslint-disable-next-line @next/next/no-img-element -- pratinjau blob lokal
          <img src={photo} alt="Foto Anda" className="h-40 w-auto self-start rounded-xl object-cover" />
        )}

        <label className="flex items-start gap-2.5 text-sm text-muted">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-5 accent-ink" />
          Saya setuju foto saya diproses AI untuk try-on dan dihapus otomatis setelah 24 jam.
        </label>

        <button
          disabled={!photo || !consent}
          onClick={() => {
            track("try_on_start", { product_id: product.id, props: { slug: product.slug } });
            setSubmitted(true);
          }}
          className="h-13 rounded-full bg-ink text-ivory transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-40"
        >
          Lihat hasil
        </button>
        {submitted && (
          <p role="status" className="rounded-xl bg-white p-4 text-sm">
            Mesin AI try-on sedang disiapkan dan akan aktif saat peluncuran. Sementara itu, lihat detail{" "}
            <Link href={`/produk/${product.slug}`} className="underline">{product.name}</Link>.
          </p>
        )}
      </div>
    </div>
  );
}
