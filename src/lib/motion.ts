export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Terbangkan salinan foto produk ke ikon keranjang yang sedang terlihat ([data-cart-target]).
 * Selesai seketika bila tidak ada foto/ikon, atau pengunjung memilih gerakan minimal.
 */
export async function flyToCart(source: Element | null | undefined): Promise<void> {
  const img = source instanceof HTMLImageElement ? source : source?.querySelector("img");
  const target = [...document.querySelectorAll("[data-cart-target]")].find((el) => el.getClientRects().length > 0);
  if (!img || !target || prefersReducedMotion() || !("animate" in img)) return;

  const from = img.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  // Mulai dari kotak kecil di tengah foto, bukan foto penuh, supaya gerakannya ringan.
  const size = Math.min(160, from.width * 0.5);
  const left = from.left + from.width / 2 - size / 2;
  const visibleTop = Math.max(from.top, 0);
  const visibleBottom = Math.min(from.bottom, window.innerHeight);
  const top = (visibleBottom > visibleTop ? (visibleTop + visibleBottom) / 2 : window.innerHeight / 2) - size / 2;

  const ghost = document.createElement("div");
  ghost.setAttribute("aria-hidden", "true");
  Object.assign(ghost.style, {
    position: "fixed", left: `${left}px`, top: `${top}px`, width: `${size}px`, height: `${size}px`,
    zIndex: "60", pointerEvents: "none", borderRadius: "16px", overflow: "hidden", willChange: "transform, opacity",
  });
  const copy = document.createElement("img");
  copy.src = img.currentSrc || img.src;
  copy.alt = "";
  Object.assign(copy.style, { width: "100%", height: "100%", objectFit: "cover", objectPosition: "center top" });
  ghost.append(copy);
  document.body.append(ghost);

  const dx = to.left + to.width / 2 - (left + size / 2);
  const dy = to.top + to.height / 2 - (top + size / 2);
  try {
    await ghost.animate(
      [
        { transform: "translate(0, 0) scale(.92)", opacity: 0 },
        { transform: "translate(0, 0) scale(1)", opacity: 1, offset: 0.22, easing: "cubic-bezier(.6, 0, .2, 1)" },
        { transform: `translate(${dx}px, ${dy}px) scale(.12)`, opacity: 0.4 },
      ],
      { duration: 780, easing: "ease-out" },
    ).finished;
  } catch {
    /* animasi dibatalkan: lanjut saja */
  } finally {
    ghost.remove();
  }
}
