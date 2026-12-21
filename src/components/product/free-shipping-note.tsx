"use client";

import { useEffect, useState } from "react";
import { rupiah } from "@/lib/format";
import type { PromotionsSettings } from "@/lib/site-settings-defaults";

/** Info promo gratis ongkir di halaman produk (periode dicek di browser agar halaman tetap statis). */
export function FreeShippingNote({ fs }: { fs: PromotionsSettings["freeShipping"] }) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const now = Date.now();
    const started = !fs.startsAt || new Date(fs.startsAt).getTime() <= now;
    const notEnded = !fs.endsAt || new Date(fs.endsAt).getTime() > now;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- periode promo bergantung jam browser
    setActive(fs.enabled && started && notEnded);
  }, [fs]);
  if (!active) return null;
  return (
    <span className="mt-2 block text-ink">
      Gratis ongkir{fs.maxSubsidy > 0 ? ` hingga ${rupiah(fs.maxSubsidy)}` : ""} untuk belanja minimal {rupiah(fs.minSubtotal)}.
    </span>
  );
}
