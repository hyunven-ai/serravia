"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { getConsent, setConsent } from "@/lib/analytics";

function subscribeConsent(callback: () => void) {
  window.addEventListener("serravia:consent", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("serravia:consent", callback);
    window.removeEventListener("storage", callback);
  };
}

export function ConsentBanner({ hasOptionalIntegrations }: { hasOptionalIntegrations: boolean }) {
  const consent = useSyncExternalStore(
    subscribeConsent,
    () => (hasOptionalIntegrations ? getConsent() : "granted"),
    () => "granted", // SSR: jangan tampilkan banner sebelum hidrasi
  );

  const visible = hasOptionalIntegrations && consent === null;

  useEffect(() => {
    if (!visible) return;
    document.body.style.paddingBottom = "76px";
    return () => {
      document.body.style.paddingBottom = "";
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="Persetujuan cookie"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-ink px-4 py-3.5 text-ivory shadow-lg"
    >
      <div className="mx-auto flex max-w-[1320px] flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-xs leading-relaxed text-[#E9E4DA]">
          Serravia memakai cookie analitik &amp; pemasaran opsional untuk meningkatkan pengalaman belanja Anda.{" "}
          <Link href="/kebijakan-privasi" className="underline hover:text-gold">
            Kebijakan privasi
          </Link>
          .
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setConsent("denied")}
            className="rounded-full border border-white/25 px-4 py-1.5 text-xs font-medium text-[#E9E4DA] transition hover:border-white/50"
          >
            Tolak
          </button>
          <button
            type="button"
            onClick={() => setConsent("granted")}
            className="rounded-full bg-gold px-4 py-1.5 text-xs font-medium text-white transition hover:opacity-90"
          >
            Terima
          </button>
        </div>
      </div>
    </div>
  );
}
