"use client";

export type AnalyticsEventName =
  | "page_view"
  | "view_item"
  | "add_to_cart"
  | "remove_from_cart"
  | "view_cart"
  | "begin_checkout"
  | "add_shipping_info"
  | "place_order"
  | "payment_paid"
  | "look_view"
  | "look_open_panel"
  | "look_add_all"
  | "try_on_start"
  | "chat_open"
  | "add_to_wishlist"
  | "filter_apply"
  | "category_menu_open";

export interface TrackData {
  path?: string;
  product_id?: string;
  variant_id?: string;
  look_slug?: string;
  order_number?: string;
  value?: number;
  quantity?: number;
  props?: Record<string, string | number | boolean | null | undefined>;
  // Tambahan untuk GA4/Pixel
  name?: string;
  sku?: string;
  currency?: string;
}

interface QueuedEvent {
  session_id: string;
  visitor_id?: string;
  event: AnalyticsEventName;
  path?: string;
  product_id?: string;
  variant_id?: string;
  look_slug?: string;
  order_number?: string;
  value?: number;
  quantity?: number;
  props?: Record<string, string | number | boolean>;
  referrer_host?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
}

const SESSION_KEY = "serravia_session_id";
const VISITOR_KEY = "serravia_visitor_id";
const UTM_KEY = "serravia_utm";
const CONSENT_KEY = "serravia_consent";
const CONSENT_TTL_MS = 180 * 24 * 60 * 60 * 1000;

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
    ttq?: { track?: (...args: unknown[]) => void; page?: () => void };
  }
}

function randomUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getConsent(): "granted" | "denied" | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { status?: string; ts?: number };
    if (!parsed.ts || Date.now() - parsed.ts > CONSENT_TTL_MS) {
      localStorage.removeItem(CONSENT_KEY);
      return null;
    }
    if (parsed.status === "granted" || parsed.status === "denied") {
      return parsed.status;
    }
    return null;
  } catch {
    return null;
  }
}

export function setConsent(status: "granted" | "denied") {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ status, ts: Date.now() }));
    if (status === "granted" && !localStorage.getItem(VISITOR_KEY)) {
      localStorage.setItem(VISITOR_KEY, randomUuid());
    }
    if (status === "denied") {
      localStorage.removeItem(VISITOR_KEY);
    }
    window.dispatchEvent(new CustomEvent("serravia:consent", { detail: status }));
  } catch {
    // Abaikan bila storage diblokir
  }
}

function getSessionId(): string {
  try {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = randomUuid();
      sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return randomUuid();
  }
}

function getVisitorId(): string | undefined {
  if (getConsent() !== "granted") return undefined;
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id = randomUuid();
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    return undefined;
  }
}

function getAttribution(): {
  referrer_host?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
} {
  try {
    const cached = sessionStorage.getItem(UTM_KEY);
    if (cached) return JSON.parse(cached);

    const params = new URLSearchParams(window.location.search);
    let referrer_host: string | undefined;
    if (document.referrer) {
      try {
        const refUrl = new URL(document.referrer);
        if (refUrl.hostname !== window.location.hostname) {
          referrer_host = refUrl.hostname.slice(0, 120);
        }
      } catch {
        // ignore invalid referrer
      }
    }

    const attr = {
      referrer_host,
      utm_source: params.get("utm_source")?.slice(0, 80) || undefined,
      utm_medium: params.get("utm_medium")?.slice(0, 80) || undefined,
      utm_campaign: params.get("utm_campaign")?.slice(0, 100) || undefined,
    };
    sessionStorage.setItem(UTM_KEY, JSON.stringify(attr));
    return attr;
  } catch {
    return {};
  }
}

const queue: QueuedEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let listenersBound = false;

function flushQueue() {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (queue.length === 0 || typeof window === "undefined") return;

  const batch = queue.splice(0, 20);
  const body = JSON.stringify(batch);

  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon("/api/events", blob)) return;
    }
    void fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    });
  } catch {
    // Selalu fail-silent agar tidak mengganggu pembeli
  }
}

function ensureFlushListeners() {
  if (listenersBound || typeof window === "undefined") return;
  listenersBound = true;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushQueue();
  });
}

function sanitizeProps(
  props?: Record<string, string | number | boolean | null | undefined>,
): Record<string, string | number | boolean> | undefined {
  if (!props) return undefined;
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(props)) {
    if (v !== undefined && v !== null) out[k] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function forwardToThirdParty(event: AnalyticsEventName, data?: TrackData) {
  if (typeof window === "undefined") return;
  if (typeof navigator !== "undefined" && navigator.doNotTrack === "1") return;
  if (getConsent() !== "granted") return;

  const value = typeof data?.value === "number" ? data.value : undefined;
  const payload = {
    currency: "IDR",
    ...(value !== undefined ? { value } : {}),
    ...(data?.order_number ? { transaction_id: data.order_number } : {}),
  };

  try {
    // GA4
    if (typeof window.gtag === "function") {
      if (event === "view_item") window.gtag("event", "view_item", payload);
      else if (event === "add_to_cart") window.gtag("event", "add_to_cart", payload);
      else if (event === "remove_from_cart") window.gtag("event", "remove_from_cart", payload);
      else if (event === "view_cart") window.gtag("event", "view_cart", payload);
      else if (event === "begin_checkout") window.gtag("event", "begin_checkout", payload);
      else if (event === "add_shipping_info") window.gtag("event", "add_shipping_info", { ...payload, ...data?.props });
      else if (event === "place_order") window.gtag("event", "purchase", payload);
      else if (event !== "page_view") window.gtag("event", event, { ...payload, ...data?.props });
    }

    // Meta Pixel
    if (typeof window.fbq === "function") {
      if (event === "page_view") window.fbq("track", "PageView");
      else if (event === "view_item") window.fbq("track", "ViewContent", payload);
      else if (event === "add_to_cart") window.fbq("track", "AddToCart", payload);
      else if (event === "begin_checkout") window.fbq("track", "InitiateCheckout", payload);
      else if (event === "place_order") window.fbq("track", "Purchase", payload);
      else if (event === "chat_open") window.fbq("track", "Contact");
    }

    // TikTok Pixel
    if (window.ttq) {
      if (event === "page_view") window.ttq.page?.();
      else if (event === "view_item") window.ttq.track?.("ViewContent", payload);
      else if (event === "add_to_cart") window.ttq.track?.("AddToCart", payload);
      else if (event === "begin_checkout") window.ttq.track?.("InitiateCheckout", payload);
      else if (event === "place_order") window.ttq.track?.("CompletePayment", payload);
      else if (event === "chat_open") window.ttq.track?.("Contact");
    }
  } catch {
    // Abaikan error script pihak ketiga
  }
}

export function track(event: AnalyticsEventName, data?: TrackData) {
  if (typeof window === "undefined") return;
  ensureFlushListeners();

  const attr = getAttribution();
  queue.push({
    session_id: getSessionId(),
    visitor_id: getVisitorId(),
    event,
    path: data?.path ?? window.location.pathname,
    product_id: data?.product_id,
    variant_id: data?.variant_id,
    look_slug: data?.look_slug,
    order_number: data?.order_number,
    value: data?.value,
    quantity: data?.quantity,
    props: sanitizeProps(data?.props),
    ...attr,
  });

  if (queue.length >= 20) {
    flushQueue();
  } else if (!flushTimer) {
    flushTimer = setTimeout(flushQueue, 2000);
  }

  forwardToThirdParty(event, data);
}
