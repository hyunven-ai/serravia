"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { canOptimize } from "@/lib/image-src";
import { prefersReducedMotion } from "@/lib/motion";
import { useProductSelection } from "./product-selection";

const STAGE_SIZES = "(max-width: 1024px) 100vw, 55vw";

/**
 * Galeri produk. Slide pertama mengikuti warna yang dipilih; sisanya sesuai urutan foto di Tokol.
 * Foto yang lebih lebar dari bingkai (biasanya berisi teks) ditampilkan utuh. Foto model yang lebih
 * tinggi mengisi bingkai dari atas; versi utuhnya terlihat saat foto dibuka.
 */
export function ProductGallery({
  name,
  images,
  ratios,
  stageRatio,
}: {
  name: string;
  images: string[];
  /** Rasio asli per foto (termasuk foto warna); tidak ada = belum diketahui. */
  ratios: Record<string, number>;
  stageRatio: number;
}) {
  const { color, colorPhoto, peekPhoto } = useProductSelection();
  const track = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState(0);
  const [zoomIndex, setZoomIndex] = useState<number | null>(null);

  const lead = colorPhoto ?? images[0];
  const slides = lead ? [lead, ...images.filter((src) => src !== lead)] : [];

  const goTo = (index: number) => {
    const el = track.current;
    el?.scrollTo({ left: index * el.clientWidth, behavior: prefersReducedMotion() ? "instant" : "smooth" });
  };

  // Pilih warna saat sedang melihat foto lain: kembali ke slide pertama, tempat foto warna itu tampil.
  useEffect(() => {
    if (colorPhoto) track.current?.scrollTo({ left: 0, behavior: prefersReducedMotion() ? "instant" : "smooth" });
  }, [colorPhoto]);

  useEffect(() => {
    if (zoomIndex !== null && !dialog.current?.open) dialog.current?.showModal();
  }, [zoomIndex]);

  if (!lead) return <div className="w-full rounded-2xl bg-stone" style={{ aspectRatio: stageRatio }} />;

  const altOf = (index: number) =>
    index === 0 ? (colorPhoto ? `${name}, warna ${color}` : name) : `${name}, foto ${index + 1}`;
  const fit = (src: string) => (ratios[src] && ratios[src] >= stageRatio ? "object-contain" : "object-cover object-top");

  return (
    <div className="min-w-0">
      <div className="group/stage relative overflow-hidden rounded-2xl bg-stone">
        <div
          ref={track}
          tabIndex={0}
          role="group"
          aria-label={`Foto ${name}`}
          onScroll={(e) => setActive(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
          onKeyDown={(e) => {
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            e.preventDefault();
            goTo(active + (e.key === "ArrowRight" ? 1 : -1));
          }}
          className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
        >
          {slides.map((src, i) => (
            <button
              key={i === 0 ? "lead" : src}
              type="button"
              tabIndex={i === active ? 0 : -1}
              onClick={() => setZoomIndex(i)}
              aria-label={`Perbesar ${altOf(i)}`}
              data-fly-source={i === active ? "" : undefined}
              className="relative w-full shrink-0 cursor-zoom-in snap-center snap-always"
              style={{ aspectRatio: stageRatio }}
            >
              {i === 0 ? (
                <Crossfade src={src} alt={altOf(0)} fit={fit} />
              ) : (
                <Image src={src} alt={altOf(i)} fill sizes={STAGE_SIZES} unoptimized={!canOptimize(src)} className={fit(src)} />
              )}
            </button>
          ))}
        </div>

        {slides.length > 1 && (
          <>
            <StageArrow side="left" hidden={active === 0} onClick={() => goTo(active - 1)} />
            <StageArrow side="right" hidden={active >= slides.length - 1} onClick={() => goTo(active + 1)} />
            <span aria-hidden className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-ivory/90 px-2.5 py-1 text-xs tabular-nums text-ink lg:hidden">
              {active + 1} / {slides.length}
            </span>
          </>
        )}
      </div>

      {slides.length > 1 && (
        <div className="no-scrollbar mt-3 flex gap-2.5 overflow-x-auto pb-1">
          {slides.map((src, i) => (
            <button
              key={src}
              type="button"
              onClick={() => goTo(i)}
              aria-label={`Lihat foto ${i + 1}`}
              aria-current={i === active}
              className="group/thumb w-16 shrink-0 sm:w-[76px]"
            >
              <span className="relative block aspect-square overflow-hidden rounded-lg bg-stone">
                <Image src={src} alt="" fill sizes="80px" unoptimized={!canOptimize(src)}
                  className="object-cover object-top opacity-70 transition-opacity duration-300 group-hover/thumb:opacity-100 group-aria-[current=true]/thumb:opacity-100" />
              </span>
              <span className="mt-1.5 block h-px origin-left scale-x-0 bg-ink transition-transform duration-500 ease-editorial group-aria-[current=true]/thumb:scale-x-100" />
            </button>
          ))}
        </div>
      )}

      {peekPhoto && peekPhoto !== lead && (
        <div aria-hidden className="pointer-events-none absolute size-0 overflow-hidden">
          <Image key={peekPhoto} src={peekPhoto} alt="" width={900} height={900} loading="eager" sizes={STAGE_SIZES} unoptimized={!canOptimize(peekPhoto)} />
        </div>
      )}

      <dialog
        ref={dialog}
        aria-label={`Foto ${name} ukuran besar`}
        onClose={() => setZoomIndex(null)}
        className="soft-dialog m-0 h-dvh max-h-none w-screen max-w-none bg-ivory"
      >
        {zoomIndex !== null && slides[zoomIndex] && (
          <Lightbox
            key={zoomIndex}
            src={slides[zoomIndex]}
            alt={altOf(zoomIndex)}
            position={`${zoomIndex + 1} / ${slides.length}`}
            onPrev={zoomIndex > 0 ? () => setZoomIndex(zoomIndex - 1) : undefined}
            onNext={zoomIndex < slides.length - 1 ? () => setZoomIndex(zoomIndex + 1) : undefined}
            onClose={() => dialog.current?.close()}
          />
        )}
      </dialog>
    </div>
  );
}

/** Foto baru memudar masuk di atas foto lama setelah selesai dimuat, jadi tidak pernah berkedip kosong. */
function Crossfade({ src, alt, fit }: { src: string; alt: string; fit: (src: string) => string }) {
  const [layers, setLayers] = useState([src]);
  const [loaded, setLoaded] = useState<string[]>([src]);
  if (layers.at(-1) !== src) {
    setLayers([...layers.filter((l) => l !== src), src].slice(-3));
    setLoaded(loaded.filter((l) => l !== src));
  }
  return layers.map((layer, i) => {
    const top = i === layers.length - 1;
    return (
      <span
        key={layer}
        onTransitionEnd={() => top && setLayers([layer])}
        className={`absolute inset-0 bg-stone transition-opacity duration-700 ease-editorial ${loaded.includes(layer) ? "opacity-100" : "opacity-0"}`}
      >
        <Image
          src={layer}
          alt={top ? alt : ""}
          fill
          priority={i === 0}
          loading={i === 0 ? undefined : "eager"}
          sizes={STAGE_SIZES}
          unoptimized={!canOptimize(layer)}
          onLoad={() => setLoaded((prev) => (prev.includes(layer) ? prev : [...prev, layer]))}
          className={fit(layer)}
        />
      </span>
    );
  });
}

function StageArrow({ side, hidden, onClick }: { side: "left" | "right"; hidden: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={hidden}
      aria-label={side === "left" ? "Foto sebelumnya" : "Foto berikutnya"}
      className={`absolute top-1/2 hidden size-11 -translate-y-1/2 place-items-center rounded-full bg-ivory/90 opacity-0 transition-opacity duration-300 focus-visible:opacity-100 group-hover/stage:opacity-100 disabled:!opacity-0 lg:grid ${side === "left" ? "left-4" : "right-4"}`}
    >
      <Chevron side={side} />
    </button>
  );
}

function Chevron({ side }: { side: "left" | "right" }) {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d={side === "left" ? "m14.5 6-6 6 6 6" : "m9.5 6 6 6-6 6"} />
    </svg>
  );
}

const ZOOM = 2.4;

/** Foto layar penuh. Ketuk untuk memperbesar di titik itu, lalu geser untuk melihat detail. */
function Lightbox({
  src,
  alt,
  position,
  onPrev,
  onNext,
  onClose,
}: {
  src: string;
  alt: string;
  position: string;
  onPrev?: () => void;
  onNext?: () => void;
  onClose: () => void;
}) {
  const area = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState<{ x: number; y: number } | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  // Setelah diperbesar, posisikan supaya titik yang diketuk ada di tengah layar.
  useEffect(() => {
    const el = area.current;
    if (!el || !focus) return;
    el.scrollTo({
      left: focus.x * el.scrollWidth - el.clientWidth / 2,
      top: focus.y * el.scrollHeight - el.clientHeight / 2,
      behavior: "instant",
    });
  }, [focus]);

  return (
    <div
      className="flex h-full flex-col"
      onKeyDown={(e) => {
        if (focus) return;
        if (e.key === "ArrowLeft") onPrev?.();
        if (e.key === "ArrowRight") onNext?.();
      }}
    >
      <div className="flex items-center justify-between px-4 py-3 sm:px-6">
        <span className="text-sm tabular-nums text-muted">{position}</span>
        <button type="button" onClick={onClose} aria-label="Tutup foto" className="grid size-11 place-items-center rounded-full transition-colors hover:bg-stone">
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </div>
      <div
        ref={area}
        className="no-scrollbar min-h-0 flex-1 overflow-auto overscroll-contain"
        onTouchStart={(e) => {
          touch.current = e.touches.length === 1 && !focus ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
        }}
        onTouchEnd={(e) => {
          if (!touch.current) return;
          const dx = e.changedTouches[0].clientX - touch.current.x;
          const dy = e.changedTouches[0].clientY - touch.current.y;
          touch.current = null;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx > 0 ? onPrev : onNext)?.();
        }}
      >
        <button
          type="button"
          aria-label={focus ? "Kecilkan foto" : "Perbesar foto"}
          onClick={(e) => {
            if (focus) return setFocus(null);
            const r = e.currentTarget.getBoundingClientRect();
            // detail 0 = ditekan lewat keyboard, perbesar di tengah.
            setFocus(e.detail === 0 ? { x: 0.5, y: 0.5 } : { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
          }}
          className={`relative block ${focus ? "cursor-zoom-out" : "cursor-zoom-in"}`}
          style={{ width: `${(focus ? ZOOM : 1) * 100}%`, height: `${(focus ? ZOOM : 1) * 100}%` }}
        >
          <Image src={src} alt={alt} fill loading="eager" sizes="(max-width: 1024px) 200vw, 120vw" unoptimized={!canOptimize(src)} className="animate-fade object-contain" />
        </button>
      </div>
      <div className="flex h-16 items-center justify-center gap-3">
        <button type="button" onClick={onPrev} disabled={!onPrev} aria-label="Foto sebelumnya" className="grid size-11 place-items-center rounded-full border border-line disabled:opacity-30"><Chevron side="left" /></button>
        <button type="button" onClick={onNext} disabled={!onNext} aria-label="Foto berikutnya" className="grid size-11 place-items-center rounded-full border border-line disabled:opacity-30"><Chevron side="right" /></button>
      </div>
    </div>
  );
}
