import Image from "next/image";
import { canOptimize } from "@/lib/image-src";
import { resolveColorSwatch, type TaxonomyColor } from "@/lib/taxonomy-shared";

/**
 * Isi bulatan warna, otomatis untuk nama warna apa pun:
 * 1. warna dari Tokol atau nama yang persis dikenal,
 * 2. potongan kain dari foto varian,
 * 3. nama yang mirip (mis. "Abu Muda" memakai abu),
 * 4. huruf awal nama warna.
 */
export function ColorDot({
  name,
  photo,
  colorSwatches,
  className = "",
}: {
  name: string;
  photo?: string | null;
  colorSwatches?: TaxonomyColor[];
  className?: string;
}) {
  const { hex, exact } = resolveColorSwatch(name, colorSwatches);
  const usePhoto = Boolean(photo) && !(hex && exact);

  return (
    <span
      aria-hidden
      className={`relative grid place-items-center overflow-hidden rounded-full bg-stone text-[11px] font-medium text-ink ${className}`}
      style={!usePhoto && hex ? { backgroundColor: hex } : undefined}
    >
      {usePhoto && photo ? (
        // Titik 62% x 55% jatuh di bagian badan baju, baik foto biasa maupun foto dengan panel teks di kiri.
        <Image
          src={photo}
          alt=""
          fill
          sizes="300px"
          unoptimized={!canOptimize(photo)}
          className="scale-[10] object-cover"
          style={{ transformOrigin: "62% 55%" }}
        />
      ) : (
        !hex && name.trim().charAt(0).toUpperCase()
      )}
      <span className="absolute inset-0 rounded-full shadow-[inset_0_0_0_1px_rgb(28_25_23/0.14)]" />
    </span>
  );
}
