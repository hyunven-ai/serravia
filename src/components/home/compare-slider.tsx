"use client";

import Image from "next/image";
import { useState } from "react";

/** Slider sebelum/sesudah untuk memperkenalkan AI Fitting Room. */
export function CompareSlider({ before, after }: { before: string; after: string }) {
  const [v, setV] = useState(50);
  return (
    <div className="relative min-h-[420px] overflow-hidden bg-[#2A2522] lg:min-h-[520px]">
      <Image src={before} alt="Foto pelanggan sebelum try-on" fill sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover" />
      <Image src={after} alt="Contoh hasil try-on" fill sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover" style={{ clipPath: `inset(0 0 0 ${v}%)` }} />
      <div className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-ivory" style={{ left: `${v}%` }}>
        <span className="absolute left-1/2 top-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-ivory text-ink">⟷</span>
      </div>
      <span className="absolute bottom-4 left-4 z-10 rounded-full bg-ink/70 px-2.5 py-1 text-xs text-white">Foto Anda</span>
      <span className="absolute bottom-4 right-4 z-10 rounded-full bg-ink/70 px-2.5 py-1 text-xs text-white">Hasil AI (contoh)</span>
      <input type="range" min={0} max={100} value={v} onChange={(e) => setV(Number(e.target.value))}
        aria-label="Geser untuk membandingkan sebelum dan sesudah" className="absolute inset-0 z-20 h-full w-full cursor-ew-resize opacity-0" />
    </div>
  );
}
