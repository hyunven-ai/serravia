"use client";

import { useCart } from "./cart-context";

export function QtyControl({ variantId, qty }: { variantId: string; qty: number }) {
  const { setQty } = useCart();
  return (
    <div className="flex items-center rounded-full border border-line">
      <button className="size-9" onClick={() => setQty(variantId, qty - 1)} aria-label="Kurangi jumlah">
        −
      </button>
      <span className="min-w-5 text-center text-sm">{qty}</span>
      <button className="size-9" onClick={() => setQty(variantId, qty + 1)} aria-label="Tambah jumlah">
        +
      </button>
    </div>
  );
}
