import type { Metadata } from "next";
import Image from "next/image";
import { getSiteSettings } from "@/lib/site-settings";
import { canOptimize } from "@/lib/image-src";

export async function generateMetadata(): Promise<Metadata> {
  const { branding } = await getSiteSettings();
  return {
    title: "Tentang",
    description: branding.about.paragraphs[0]?.slice(0, 155) ?? "Cerita Serravia, rumah mode kontemporer dengan siluet tenang.",
    alternates: { canonical: "/tentang" },
  };
}

export default async function TentangPage() {
  const { branding } = await getSiteSettings();
  const { about } = branding;

  return (
    <section className="mx-auto grid max-w-[1320px] items-center gap-12 px-[clamp(16px,4vw,48px)] py-[clamp(48px,7vw,96px)] lg:grid-cols-2">
      <div>
        <p className="mb-3 text-[13px] font-medium text-gold">{about.eyebrow}</p>
        <h1 className="mb-6 font-serif text-[clamp(40px,5.5vw,72px)] leading-[1.02]">{about.title}</h1>
        {about.paragraphs.map((p, idx) => (
          <p key={idx} className={idx < about.paragraphs.length - 1 ? "mb-4 text-[17px] text-muted" : "text-[17px] text-muted"}>
            {p}
          </p>
        ))}
      </div>
      <Image
        src={about.imageUrl}
        alt={about.imageAlt}
        width={864}
        height={1152}
        unoptimized={!canOptimize(about.imageUrl)}
        className="aspect-[4/5] w-full rounded-3xl object-cover"
      />
    </section>
  );
}
