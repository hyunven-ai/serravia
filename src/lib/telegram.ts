import "server-only";
import { getServiceSupabase } from "./supabase/server";
import { rupiah } from "./format";

/**
 * Notifikasi pesanan website ke Telegram admin.
 * Env (hanya server): TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID (boleh beberapa, pisahkan koma),
 * TOKOL_ADMIN_URL (opsional, untuk tombol "Buka di Tokol").
 */
const TIMEOUT_MS = 8_000;
const MAX_ATTEMPTS = 3;
const MAX_RETRY_WAIT_MS = 10_000;
/** Batas teks Telegram 4096 karakter; daftar barang dipotong per baris agar tag HTML tetap utuh. */
const MAX_ITEMS_LENGTH = 2_500;

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Button = { text: string; url: string };

/** Kirim satu pesan dengan coba ulang. Pesan error tidak pernah memuat token bot. */
async function sendMessage(token: string, chatId: string, html: string, buttons: Button[]): Promise<void> {
  const body = JSON.stringify({
    chat_id: chatId,
    text: html,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...(buttons.length ? { reply_markup: { inline_keyboard: [buttons] } } : {}),
  });

  let reason = "";
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let waitMs = attempt * 1_000;
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.ok) return;
      const json = (await res.json().catch(() => null)) as {
        description?: string;
        parameters?: { retry_after?: number };
      } | null;
      reason = `HTTP ${res.status} ${json?.description ?? ""}`.trim();
      // 4xx selain 429 berarti token/chat ID/isi salah: mengulang tidak membantu.
      if (res.status < 500 && res.status !== 429) break;
      if (json?.parameters?.retry_after) waitMs = json.parameters.retry_after * 1_000;
    } catch (e) {
      reason = e instanceof Error ? e.name : "gangguan jaringan";
    }
    if (attempt < MAX_ATTEMPTS) await sleep(Math.min(waitMs, MAX_RETRY_WAIT_MS));
  }
  throw new Error(reason);
}

function whatsappNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
}

function adminUrl(): string | null {
  try {
    const url = new URL("/website/pembayaran", process.env.TOKOL_ADMIN_URL);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

async function buildOrderMessage(orderNumber: string): Promise<{ html: string; buttons: Button[] }> {
  const sb = getServiceSupabase();
  if (!sb) throw new Error("database belum terhubung");

  const { data: order, error } = await sb
    .from("orders")
    .select("id, customer_name, courier, gross_amount")
    .eq("order_number", orderNumber)
    .eq("marketplace", "website")
    .single();
  if (error) throw new Error(`gagal membaca pesanan: ${error.message}`);

  const [items, detail, payment] = await Promise.all([
    sb.from("order_items").select("product_name, variant_name, quantity").eq("order_id", order.id),
    sb.from("storefront_order_details").select("phone, shipping_address, notes").eq("order_id", order.id).single(),
    sb
      .from("payments")
      .select("amount, expires_at")
      .eq("order_id", order.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const failed = items.error ?? detail.error ?? payment.error;
  if (failed) throw new Error(`gagal membaca rincian pesanan: ${failed.message}`);

  const rows = items.data ?? [];
  const lines: string[] = [];
  let length = 0;
  for (const i of rows) {
    const variant = i.variant_name ? ` (${i.variant_name})` : "";
    const line = `• ${i.quantity}× ${escapeHtml(`${i.product_name}${variant}`.slice(0, 200))}`;
    if (length + line.length > MAX_ITEMS_LENGTH) break;
    lines.push(line);
    length += line.length;
  }
  if (lines.length < rows.length) lines.push(`• dan ${rows.length - lines.length} barang lainnya`);

  const phone = String(detail.data?.phone ?? "");
  const destination = ((detail.data?.shipping_address ?? {}) as { label?: string }).label ?? "";
  const notes = String(detail.data?.notes ?? "");
  const expiresAt = payment.data?.expires_at
    ? new Date(payment.data.expires_at).toLocaleString("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  const html = [
    "🛍️ <b>Pesanan baru dari serravia.id</b>",
    `<code>${escapeHtml(orderNumber)}</code>`,
    "",
    ...lines,
    "",
    `Total: <b>${rupiah(Number(payment.data?.amount ?? order.gross_amount))}</b>`,
    `Status: menunggu pembayaran${expiresAt ? ` sampai ${expiresAt} WIB` : ""}`,
    "",
    `Pembeli: ${escapeHtml(order.customer_name ?? "-")}`,
    `Tujuan: ${escapeHtml(destination.slice(0, 200) || "-")}`,
    `Kurir: ${escapeHtml(order.courier ?? "-")}`,
    ...(notes ? [`Catatan: ${escapeHtml(notes.slice(0, 500))}`] : []),
  ].join("\n");

  const buttons: Button[] = [];
  const admin = adminUrl();
  if (admin) buttons.push({ text: "Buka di Tokol", url: admin });
  if (phone) buttons.push({ text: "WhatsApp pembeli", url: `https://wa.me/${whatsappNumber(phone)}` });
  return { html, buttons };
}

/**
 * Beri tahu admin ada pesanan baru. Tidak pernah melempar error: pesanan sudah tersimpan,
 * jadi gangguan Telegram hanya dicatat di log server.
 */
export async function notifyNewOrder(orderNumber: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatIds = (process.env.TELEGRAM_CHAT_ID ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!token || chatIds.length === 0) return;

  try {
    const { html, buttons } = await buildOrderMessage(orderNumber);
    const results = await Promise.allSettled(chatIds.map((id) => sendMessage(token, id, html, buttons)));
    for (const r of results) {
      if (r.status === "rejected") {
        console.error(`[telegram] Notifikasi ${orderNumber} gagal: ${(r.reason as Error).message}`);
      }
    }
  } catch (e) {
    console.error(`[telegram] Notifikasi ${orderNumber} gagal: ${e instanceof Error ? e.message : "error"}`);
  }
}
