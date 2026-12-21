import { rupiah } from "@/lib/format";
import type { PriceDisplay } from "@/lib/pricing";

/** Harga dengan harga coret (bila ada) dan badge persen hemat. */
export function PriceTag({
  value,
  size = "sm",
  showBadge = true,
  className = "",
}: {
  value: PriceDisplay;
  size?: "sm" | "lg";
  showBadge?: boolean;
  className?: string;
}) {
  const lg = size === "lg";
  return (
    <span className={`inline-flex flex-wrap items-baseline gap-x-1.5 ${className}`}>
      <span className={value.compareAt ? "text-[#9A3B2E]" : undefined}>{rupiah(value.price)}</span>
      {value.compareAt && (
        <s className={`font-normal text-muted ${lg ? "text-base" : "text-[12px]"}`} aria-label={`Harga normal ${rupiah(value.compareAt)}`}>
          {rupiah(value.compareAt)}
        </s>
      )}
      {showBadge && value.percent && (
        <span className={`rounded-full bg-[#9A3B2E]/10 px-1.5 font-medium text-[#9A3B2E] ${lg ? "text-[13px]" : "text-[11px]"}`}>
          -{value.percent}%
        </span>
      )}
    </span>
  );
}
