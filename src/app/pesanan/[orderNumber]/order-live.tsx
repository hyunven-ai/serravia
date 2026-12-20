"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Selama menunggu pembayaran, cek status tiap 15 detik dan muat ulang halaman bila berubah. */
export function OrderLive({ orderNumber, token, active }: { orderNumber: string; token: string; active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const id = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`/api/orders/${orderNumber}?t=${token}`, { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as { status: string; payment: string | null };
        if (json.status !== "PENDING" || json.payment !== "PENDING") router.refresh();
      } catch {
        /* coba lagi di putaran berikutnya */
      }
    }, 15_000);
    return () => clearInterval(id);
  }, [active, orderNumber, token, router]);
  return null;
}
