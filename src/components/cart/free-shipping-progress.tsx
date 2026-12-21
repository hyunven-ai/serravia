"use client";

import { rupiah } from "@/lib/format";
import type { FreeShippingQuote } from "@/lib/pricing";

/** "Belanja RpX lagi untuk gratis ongkir" + progress bar. Tidak tampil bila promo tidak aktif. */
export function FreeShippingProgress({ fs, className = "" }: { fs: FreeShippingQuote | null; className?: string }) {
  if (!fs || !fs.active || fs.minSubtotal <= 0) return null;
  const reached = fs.eligible;
  const pct = reached ? 100 : Math.max(4, Math.min(100, ((fs.minSubtotal - fs.remaining) / fs.minSubtotal) * 100));
  const cap = fs.maxSubsidy > 0 ? ` hingga ${rupiah(fs.maxSubsidy)}` : "";
  return (
    <div className={`rounded-xl bg-white/70 px-4 py-3 ${className}`} aria-live="polite">
      <p className="text-[13px]">
        {reached ? (
          <>
            <b className="font-medium">Selamat, Anda dapat gratis ongkir{cap}.</b>
          </>
        ) : (
          <>
            Belanja <b className="font-medium">{rupiah(fs.remaining)}</b> lagi untuk gratis ongkir{cap}.
          </>
        )}
      </p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
        <div className={`h-full rounded-full transition-[width] duration-500 ${reached ? "bg-[#5E8C61]" : "bg-gold"}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
