import type { Metadata } from "next";
import { Suspense } from "react";
import { getCatalog } from "@/lib/catalog";
import { TryOnStudio } from "./try-on-studio";

export const metadata: Metadata = {
  title: "AI Fitting Room",
  description: "Coba busana Serravia langsung di foto Anda dengan AI sebelum membeli.",
};

export default async function TryOnPage() {
  const products = (await getCatalog()).filter((p) => p.tryOnEnabled);
  return (
    <section className="mx-auto max-w-[1320px] px-[clamp(16px,4vw,48px)] py-[clamp(48px,7vw,96px)]">
      <p className="mb-3 text-[13px] font-medium text-gold">AI Fitting Room</p>
      <h1 className="mb-4 font-serif text-[clamp(40px,5.5vw,72px)] leading-[1.02]">Coba sebelum membeli.</h1>
      <p className="mb-10 max-w-[38em] text-muted">
        Pilih busana, unggah satu foto badan, lalu lihat hasilnya. Foto Anda hanya dipakai untuk try-on dan dihapus otomatis setelah 24 jam.
      </p>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl bg-card" />}>
        <TryOnStudio products={products} />
      </Suspense>
    </section>
  );
}
