"use client";

import { useSyncExternalStore } from "react";
import { track } from "@/lib/analytics";

const WISHLIST_KEY = "serravia_wishlist_v1";
const EMPTY: string[] = [];
let cachedRaw: string | null = null;
let cachedIds: string[] = EMPTY;

function readSnapshot(): string[] {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = localStorage.getItem(WISHLIST_KEY);
    if (raw === cachedRaw) return cachedIds;
    cachedRaw = raw;
    if (!raw) {
      cachedIds = EMPTY;
      return EMPTY;
    }
    const parsed = JSON.parse(raw);
    cachedIds = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : EMPTY;
    return cachedIds;
  } catch {
    return EMPTY;
  }
}

function subscribe(callback: () => void) {
  window.addEventListener("serravia:wishlist", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("serravia:wishlist", callback);
    window.removeEventListener("storage", callback);
  };
}

export function toggleWishlist(productId: string, meta?: { name?: string; value?: number }) {
  if (typeof window === "undefined") return;
  const current = readSnapshot();
  const exists = current.includes(productId);
  const next = exists ? current.filter((id) => id !== productId) : [...current, productId];
  try {
    localStorage.setItem(WISHLIST_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event("serravia:wishlist"));
    if (!exists) {
      track("add_to_wishlist", {
        product_id: productId,
        value: meta?.value,
        props: meta?.name ? { name: meta.name } : undefined,
      });
    }
  } catch {
    // ignore storage errors
  }
}

export function useWishlist(): string[] {
  return useSyncExternalStore(subscribe, readSnapshot, () => EMPTY);
}
