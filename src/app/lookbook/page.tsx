import type { Metadata } from "next";
import Link from "next/link";
import { LookRunway } from "@/components/looks/look-runway";
import { getLooks } from "@/lib/looks";

export const metadata: Metadata = {
  title: "Lookbook",
  description: "Lookbook Serravia: look yang ditata dari kepala sampai kaki. Ketuk busana untuk melihatnya, lalu lengkapi look dengan harga bundel.",
};

export default async function LookbookPage() {
  const looks = await getLooks();
  if (looks.length === 0) {
    return (
      <section className="mx-auto max-w-[900px] px-6 py-24 text-center">
        <h1 className="mb-4 font-serif text-5xl">Lookbook</h1>
        <p className="mb-8 text-muted">Lookbook Chapter 01 segera hadir.</p>
        <Link href="/koleksi" className="inline-flex h-13 items-center rounded-full bg-ink px-7 text-ivory">Lihat koleksi</Link>
      </section>
    );
  }
  return (
    <>
      <h1 className="sr-only">Lookbook Serravia</h1>
      <LookRunway looks={looks} heading="Lookbook Chapter 01" full />
    </>
  );
}
