"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCart } from "@/components/cart/cart-context";
import { track } from "@/lib/analytics";
import { rupiah } from "@/lib/format";
import type { Look, LookItem } from "@/lib/looks";
import { canOptimize } from "@/lib/image-src";
import { priceDisplay } from "@/lib/pricing";
import { PriceTag } from "@/components/product/price-tag";

const AUTOPLAY_MS = 6500;

/**
 * Runway "Coba Look-nya": deretan look seperti peragaan busana.
 * Look aktif di tengah, look lain memudar di kiri-kanan. Ketuk titik untuk melihat busana,
 * lalu "Lengkapi look" untuk membeli semuanya sekaligus dengan potongan bundel.
 */
export function LookRunway({ looks, heading = "Coba Look-nya.", full = false }: { looks: Look[]; heading?: string; full?: boolean }) {
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [hovering, setHovering] = useState(false);
  const [panel, setPanel] = useState<{ look: number; focus: string | null } | null>(null);
  const [reduced, setReduced] = useState(false);
  const touchX = useRef<number | null>(null);
  const n = looks.length;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduced(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  const go = useCallback((i: number) => setActive(((i % n) + n) % n), [n]);

  // Putar otomatis; berhenti saat kursor di atas runway, panel terbuka, atau pengguna memilih gerak minimal.
  const autoplay = playing && !hovering && !panel && !reduced && n > 1;
  useEffect(() => {
    if (!autoplay) return;
    const t = setTimeout(() => go(active + 1), AUTOPLAY_MS);
    return () => clearTimeout(t);
  }, [autoplay, active, go]);

  const look = looks[active];
  useEffect(() => {
    if (look?.slug) {
      track("look_view", { look_slug: look.slug });
    }
  }, [look?.slug]);

  if (n === 0) return null;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Lookbook Serravia"
      className={`relative overflow-hidden bg-gradient-to-b from-ivory via-[#f1ede6] to-stone ${full ? "min-h-[calc(100dvh-112px)]" : ""}`}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(active + 1);
        if (e.key === "ArrowLeft") go(active - 1);
      }}
    >
      <div className="relative z-20 mx-auto flex max-w-[1320px] flex-col gap-3 px-[clamp(16px,4vw,48px)] pt-[clamp(32px,5vw,56px)] lg:flex-row lg:items-end lg:justify-between">
        <h2 className="font-serif text-[clamp(40px,5vw,68px)] leading-none">{heading}</h2>
        <p className="max-w-[24em] text-[15px] text-muted lg:text-right">
          {n} look, ditata dari kepala sampai kaki. Ketuk titik untuk melihat busananya.
        </p>
      </div>

      {/* Panggung runway */}
      <div
        className="relative mx-auto mt-4 h-(--stage-h) max-w-[1400px] touch-pan-y select-none [--stage-h:calc(74vw*1.36)] sm:[--stage-h:clamp(420px,62dvh,620px)] lg:mt-6 lg:[--stage-h:clamp(440px,calc(100dvh-370px),780px)]"
        onPointerDown={(e) => (touchX.current = e.clientX)}
        onPointerUp={(e) => {
          if (touchX.current === null) return;
          const dx = e.clientX - touchX.current;
          touchX.current = null;
          if (Math.abs(dx) > 50) go(active + (dx < 0 ? 1 : -1));
        }}
      >
        {looks.map((l, i) => {
          let offset = i - active;
          if (offset > n / 2) offset -= n;
          if (offset < -n / 2) offset += n;
          const abs = Math.abs(offset);
          const isActive = offset === 0;
          return (
            <figure
              key={l.slug}
              aria-hidden={!isActive}
              inert={!isActive}
              className="absolute bottom-0 left-1/2 aspect-[3/4] w-[min(74vw,calc(var(--stage-h)*0.68))] origin-bottom transition-[transform,opacity,filter] duration-700 ease-editorial"
              style={{
                transform: `translateX(calc(-50% + ${offset * 64}%)) scale(${isActive ? 1 : abs === 1 ? 0.8 : 0.64})`,
                opacity: abs > 2 ? 0 : isActive ? 1 : abs === 1 ? 0.55 : 0.25,
                filter: isActive ? "none" : `blur(${abs * 1.5}px) saturate(.8)`,
                zIndex: 10 - abs,
              }}
            >
              <button
                type="button"
                tabIndex={-1}
                onClick={() => (isActive ? setPanel({ look: i, focus: null }) : go(i))}
                className="absolute inset-0 overflow-hidden rounded-[22px] bg-stone shadow-[0_30px_60px_-30px_rgba(28,25,23,.45)]"
                aria-label={isActive ? `Lihat busana ${l.title}` : `Pindah ke look ${l.title}`}
              >
                <Image
                  src={l.image}
                  alt={`Look ${l.title}`}
                  fill
                  sizes="(max-width: 768px) 70vw, 34vw"
                  priority={i === 0}
                  unoptimized={!canOptimize(l.image)}
                  className="object-cover"
                  draggable={false}
                />
              </button>
              {isActive &&
                l.items.map((it, k) => (
                  <button
                    key={it.product.id}
                    type="button"
                    onClick={() => {
                      track("look_open_panel", { look_slug: l.slug });
                      setPanel({ look: i, focus: it.product.id });
                    }}
                    className="group absolute z-10 -translate-x-1/2 -translate-y-1/2"
                    style={{ left: `${it.x}%`, top: `${it.y}%` }}
                    aria-label={`${it.product.name}, ${rupiah(it.product.priceFrom)}`}
                  >
                    <span className="absolute inset-0 animate-ping rounded-full bg-ivory/70 [animation-duration:2.4s] motion-reduce:hidden" />
                    <span className="relative grid size-8 place-items-center rounded-full bg-ivory/95 text-[13px] font-semibold text-ink shadow-lg ring-1 ring-ink/10 transition group-hover:scale-110">
                      {k + 1}
                    </span>
                    <span className="pointer-events-none absolute left-1/2 top-full mt-2 hidden -translate-x-1/2 whitespace-nowrap rounded-full bg-ink px-3 py-1 text-xs text-ivory group-hover:block group-focus-visible:block">
                      {it.product.name} · {rupiah(it.product.priceFrom)}
                    </span>
                  </button>
                ))}
            </figure>
          );
        })}

        {n > 1 && (
          <>
            <button type="button" onClick={() => go(active - 1)} aria-label="Look sebelumnya" className="absolute left-[clamp(8px,3vw,40px)] top-1/2 z-20 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-ivory/90 shadow ring-1 ring-ink/10 hover:bg-ivory">
              ←
            </button>
            <button type="button" onClick={() => go(active + 1)} aria-label="Look berikutnya" className="absolute right-[clamp(8px,3vw,40px)] top-1/2 z-20 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-ivory/90 shadow ring-1 ring-ink/10 hover:bg-ivory">
              →
            </button>
          </>
        )}
      </div>

      {/* Keterangan look aktif + navigasi bawah */}
      <div className="relative z-10 mx-auto max-w-[1320px] px-[clamp(16px,4vw,48px)] pb-[clamp(32px,5vw,56px)] pt-6">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div aria-live="polite">
            <p className="font-serif text-[clamp(26px,3vw,36px)] leading-tight">{look.title}</p>
            {look.subtitle && <p className="text-sm text-muted">{look.subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={() => {
              track("look_open_panel", { look_slug: look.slug });
              setPanel({ look: active, focus: null });
            }}
            className="inline-flex h-12 items-center gap-2 rounded-full bg-ink px-6 text-[15px] text-ivory transition hover:-translate-y-0.5"
          >
            Lengkapi look ({look.items.length} busana)
            {look.discountPercent > 0 && <span className="rounded-full bg-gold px-2 py-0.5 text-xs">−{look.discountPercent}%</span>}
          </button>
        </div>
        <div className="flex items-center gap-4">
          <ol className="grid flex-1 gap-2" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
            {looks.map((l, i) => (
              <li key={l.slug}>
                <button type="button" onClick={() => go(i)} className="group w-full text-left" aria-current={i === active ? "true" : undefined} aria-label={`Look ${i + 1}: ${l.title}`}>
                  <span className="block h-[2px] overflow-hidden bg-ink/15">
                    <span
                      key={`${active}-${autoplay}`}
                      className={`block h-full bg-ink ${i < active ? "w-full" : i === active ? (autoplay ? "w-0 animate-[runway-progress_linear_forwards]" : "w-full") : "w-0"}`}
                      style={i === active && autoplay ? { animationDuration: `${AUTOPLAY_MS}ms` } : undefined}
                    />
                  </span>
                  <span className={`mt-2 hidden truncate text-xs sm:block ${i === active ? "text-ink" : "text-muted group-hover:text-ink"}`}>
                    {String(i + 1).padStart(2, "0")} {l.title}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          {n > 1 && !reduced && (
            <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Jeda putar otomatis" : "Putar otomatis"} className="grid size-9 place-items-center rounded-full ring-1 ring-ink/15 hover:bg-ivory">
              {playing ? "❚❚" : "▶"}
            </button>
          )}
        </div>
      </div>

      {panel && <CompleteLookPanel look={looks[panel.look]} focus={panel.focus} onClose={() => setPanel(null)} />}
    </section>
  );
}

/* ------------------------------------------------------------------ */

function firstAvailable(it: LookItem) {
  const def = it.product.variants.find((v) => v.id === it.defaultVariantId && v.available > 0);
  return def?.id ?? it.product.variants.find((v) => v.available > 0)?.id ?? "";
}

function CompleteLookPanel({ look, focus, onClose }: { look: Look; focus: string | null; onClose: () => void }) {
  const { add, setOpen } = useCart();
  const [choice, setChoice] = useState<Record<string, string>>(() =>
    Object.fromEntries(look.items.map((it) => [it.product.id, firstAvailable(it)])),
  );
  const [added, setAdded] = useState<string | null>(null);
  const focusRef = useRef<HTMLLIElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    (focusRef.current ?? closeRef.current)?.scrollIntoView({ block: "nearest" });
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const lines = useMemo(
    () =>
      look.items.map((it) => {
        const v = it.product.variants.find((x) => x.id === choice[it.product.id]);
        return { it, v };
      }),
    [look, choice],
  );
  const complete = lines.every((l) => l.v && l.v.available > 0);
  const total = lines.reduce((s, l) => s + (l.v?.price ?? l.it.product.priceFrom), 0);
  const discount = look.discountPercent > 0 && look.items.length >= 2 ? Math.round((total * look.discountPercent) / 100) : 0;

  const addOne = (it: LookItem) => {
    const v = it.product.variants.find((x) => x.id === choice[it.product.id]);
    if (!v) return;
    add({ variantId: v.id, slug: it.product.slug, name: it.product.name, variantName: v.name, price: v.price, basePrice: v.basePrice, compareAt: it.product.compareAtPrice, image: v.imageUrl ?? it.product.images[0] ?? look.image });
    setOpen(false);
    setAdded(it.product.id);
  };

  const addAll = () => {
    track("look_add_all", { look_slug: look.slug, value: total - discount, quantity: lines.length });
    for (const { it, v } of lines) {
      if (v) add({ variantId: v.id, slug: it.product.slug, name: it.product.name, variantName: v.name, price: v.price, basePrice: v.basePrice, compareAt: it.product.compareAtPrice, image: v.imageUrl ?? it.product.images[0] ?? look.image });
    }
    onClose();
    setOpen(true);
  };

  return (
    <>
      <div aria-hidden onClick={onClose} className="fixed inset-0 z-40 bg-ink/40" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Lengkapi look ${look.title}`}
        className="fixed inset-x-0 bottom-0 z-50 flex max-h-[88dvh] flex-col rounded-t-[24px] bg-ivory shadow-2xl sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:max-h-none sm:w-[440px] sm:rounded-none"
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-muted">Lengkapi look · {look.items.length} busana</p>
            <h3 className="font-serif text-3xl leading-tight">{look.title}</h3>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Tutup" className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-stone">
            ✕
          </button>
        </div>

        <ol className="flex-1 overflow-auto px-6">
          {lines.map(({ it, v }, k) => {
            const soldOut = it.product.variants.every((x) => x.available <= 0);
            return (
              <li
                key={it.product.id}
                ref={it.product.id === focus ? focusRef : undefined}
                className={`grid grid-cols-[84px_1fr] gap-4 border-b border-line py-5 ${it.product.id === focus ? "bg-card -mx-6 px-6" : ""}`}
              >
                <Link href={`/produk/${it.product.slug}`} className="relative">
                  {it.product.images[0] && (
                    <Image src={it.product.images[0]} unoptimized={!canOptimize(it.product.images[0])} alt="" width={84} height={105} className="h-[105px] w-[84px] rounded-xl object-cover" />
                  )}
                  <span className="absolute left-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-ivory text-xs font-semibold">{k + 1}</span>
                </Link>
                <div className="min-w-0">
                  <Link href={`/produk/${it.product.slug}`} className="block font-medium hover:underline">
                    {it.product.name}
                  </Link>
                  <p className="text-sm">
                    <PriceTag value={priceDisplay(it.product, v)} />
                  </p>
                  {soldOut ? (
                    <p className="mt-2 text-sm text-red-700">Stok habis</p>
                  ) : (
                    <div className="mt-2 flex items-center gap-2">
                      <label className="sr-only" htmlFor={`v-${it.product.id}`}>Pilih varian {it.product.name}</label>
                      <select
                        id={`v-${it.product.id}`}
                        value={choice[it.product.id]}
                        onChange={(e) => setChoice((c) => ({ ...c, [it.product.id]: e.target.value }))}
                        className="h-10 min-w-0 flex-1 rounded-full border border-line bg-white px-3 text-sm"
                      >
                        {it.product.variants.map((x) => (
                          <option key={x.id} value={x.id} disabled={x.available <= 0}>
                            {x.name}
                            {x.available <= 0 ? " (habis)" : x.available <= 3 ? ` (sisa ${x.available})` : ""}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => addOne(it)}
                        aria-label={`Tambah ${it.product.name} ke keranjang`}
                        className="grid size-10 shrink-0 place-items-center rounded-full border border-ink text-lg hover:bg-ink hover:text-ivory"
                      >
                        {added === it.product.id ? "✓" : "+"}
                      </button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        <div className="border-t border-line px-6 py-5">
          <div className="mb-1 flex items-end justify-between">
            <span className="whitespace-nowrap text-sm">
              Beli satu look
              {discount > 0 && <span className="ml-2 whitespace-nowrap rounded-full bg-gold/15 px-2 py-0.5 text-xs text-gold">hemat {look.discountPercent}%</span>}
            </span>
            <span className="text-right">
              {discount > 0 && <s className="mr-2 text-sm text-muted">{rupiah(total)}</s>}
              <b className="text-lg font-medium">{rupiah(total - discount)}</b>
            </span>
          </div>
          {discount > 0 && <p className="mb-4 text-xs text-muted">Potongan otomatis di keranjang selama semua busana look ini dibeli.</p>}
          <button
            type="button"
            disabled={!complete}
            onClick={addAll}
            className="flex h-13 w-full items-center justify-center gap-2 rounded-full bg-ink text-ivory transition hover:opacity-90 disabled:opacity-40"
          >
            Tambah semua ke keranjang →
          </button>
          {!complete && <p className="mt-2 text-center text-xs text-muted">Ada busana yang stoknya habis. Tambahkan satu per satu.</p>}
        </div>
      </aside>
    </>
  );
}
