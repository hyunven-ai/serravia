import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import QRCode from "qrcode";
import { getOrderForCustomer, type OrderView } from "@/lib/orders";
import { isValidQris, qrisMerchantName, toDynamicQris } from "@/lib/qris";
import { rupiah } from "@/lib/format";
import { OrderLive } from "./order-live";

export const metadata: Metadata = { title: "Status pesanan", robots: { index: false, follow: false } };

export default function OrderPage(props: PageProps<"/pesanan/[orderNumber]">) {
  return (
    <section className="mx-auto max-w-[980px] px-[clamp(16px,4vw,48px)] py-[clamp(40px,6vw,80px)]">
      <Suspense fallback={<p className="text-muted">Memuat pesanan…</p>}>
        <OrderContent {...props} />
      </Suspense>
    </section>
  );
}

async function OrderContent({ params, searchParams }: PageProps<"/pesanan/[orderNumber]">) {
  const { orderNumber } = await params;
  const sp = await searchParams;
  const token = typeof sp.t === "string" ? sp.t : "";
  let order: OrderView | null = null;
  try {
    order = await getOrderForCustomer(orderNumber, token);
  } catch {
    order = null;
  }
  if (!order) {
    return (
      <div className="py-10 text-center">
        <h1 className="mb-4 font-serif text-4xl">Pesanan tidak ditemukan</h1>
        <p className="mb-8 text-muted">Buka tautan lengkap dari halaman checkout atau email Anda.</p>
        <Link href="/" className="inline-flex h-13 items-center rounded-full bg-ink px-7 text-ivory">Kembali ke beranda</Link>
      </div>
    );
  }

  const pay = order.payment;
  const waiting = order.status === "PENDING" && pay?.status === "PENDING";
  const staticQris = process.env.QRIS_STATIC_PAYLOAD?.trim() ?? "";
  const qrisReady = staticQris !== "" && isValidQris(staticQris);
  let qrSvg: string | null = null;
  if (waiting && qrisReady && pay) {
    qrSvg = await QRCode.toString(toDynamicQris(staticQris, Math.round(pay.amount)), {
      type: "svg",
      errorCorrectionLevel: "M",
      margin: 1,
      color: { dark: "#1c1917", light: "#ffffff" },
    });
  }
  const merchant = qrisReady ? qrisMerchantName(staticQris) : null;
  const wa = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.replace(/\D/g, "");
  const waText = encodeURIComponent(
    `Halo Serravia, saya sudah membayar pesanan ${order.orderNumber} sebesar ${pay ? rupiah(pay.amount) : ""}. Berikut bukti pembayarannya.`,
  );

  return (
    <div>
      <OrderLive orderNumber={order.orderNumber} token={token} active={waiting} />
      <p className="mb-2 text-[13px] uppercase tracking-[0.2em] text-muted">Pesanan {order.orderNumber}</p>
      <h1 className="mb-8 font-serif text-[clamp(36px,5vw,56px)] leading-[1.05]">{headline(order)}</h1>

      <div className="grid gap-10 lg:grid-cols-[1fr_340px]">
        <div className="space-y-8">
          {waiting && pay && (
            <div className="rounded-3xl bg-white p-[clamp(20px,4vw,36px)] shadow-[0_1px_0_rgba(28,25,23,.06)]">
              <p className="text-sm text-muted">Total yang harus dibayar (harus sama persis)</p>
              <p className="mt-1 font-serif text-[clamp(40px,6vw,60px)] leading-none">
                {rupiah(pay.amount).slice(0, -3)}
                <span className="text-gold">{rupiah(pay.amount).slice(-3)}</span>
              </p>
              <p className="mt-2 text-[13px] text-muted">
                Nominal sudah termasuk <b className="text-gold">kode unik Rp{pay.uniqueCode}</b> supaya pembayaran Anda langsung kami kenali.
                Jangan dibulatkan.
              </p>

              {qrSvg ? (
                <div className="mt-6 grid items-center gap-6 sm:grid-cols-[240px_1fr]">
                  <div
                    className="mx-auto w-[240px] rounded-2xl border border-line p-3"
                    role="img"
                    aria-label={`QRIS pembayaran ${rupiah(pay.amount)}`}
                    dangerouslySetInnerHTML={{ __html: qrSvg }}
                  />
                  <ol className="list-decimal space-y-2 pl-5 text-[15px]">
                    <li>Buka GoPay, OVO, DANA, ShopeePay, LinkAja, atau m-banking.</li>
                    <li>Pilih <b>Scan / Bayar QRIS</b>, lalu pindai kode ini.</li>
                    <li>Pastikan nominal <b>{rupiah(pay.amount)}</b>{merchant ? <> dan nama <b>{merchant}</b></> : null}, lalu bayar.</li>
                    <li>Status di halaman ini berubah otomatis setelah pembayaran kami cek.</li>
                  </ol>
                </div>
              ) : (
                <p className="mt-6 rounded-2xl border border-gold/40 bg-gold/10 px-5 py-4 text-sm">
                  Kode QRIS sedang disiapkan. Tim Serravia akan menghubungi Anda lewat WhatsApp untuk instruksi pembayaran.
                </p>
              )}

              {pay.expiresAt && (
                <p className="mt-6 text-sm">
                  Bayar sebelum <b>{formatWib(pay.expiresAt)}</b>. Setelah itu pesanan batal otomatis dan stok dilepas.
                </p>
              )}
              {wa && (
                <a
                  href={`https://wa.me/${wa}?text=${waText}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-6 inline-flex h-12 items-center rounded-full border border-ink px-6 text-[15px] hover:bg-ink hover:text-ivory"
                >
                  Sudah bayar? Kirim bukti via WhatsApp
                </a>
              )}
            </div>
          )}

          {order.status === "PAID" && (
            <Notice tone="ok">Pembayaran sudah kami terima. Pesanan sedang disiapkan dan akan segera dikirim.</Notice>
          )}
          {(order.status === "SHIPPED" || order.status === "DELIVERED" || order.status === "COMPLETED") && (
            <Notice tone="ok">
              Pesanan dikirim dengan {order.courier}
              {order.trackingNumber ? <> — nomor resi <b>{order.trackingNumber}</b></> : null}.
            </Notice>
          )}
          {order.status === "CANCELLED" && (
            <Notice tone="warn">
              {pay?.status === "EXPIRED"
                ? "Pesanan dibatalkan karena pembayaran tidak diterima sampai batas waktu."
                : "Pesanan ini dibatalkan. Hubungi kami bila menurut Anda ini keliru."}
            </Notice>
          )}

          <div>
            <h2 className="mb-3 font-serif text-2xl">Dikirim ke</h2>
            <p className="text-[15px] leading-relaxed">
              <b className="font-medium">{order.customerName}</b> · {order.phone}
              <br />
              {order.address.line}
              <br />
              {order.address.label}
            </p>
            <p className="mt-2 text-sm text-muted">
              {order.shipping.courier.toUpperCase()} {order.shipping.service}
              {order.shipping.etd ? ` · estimasi ${order.shipping.etd} hari` : ""}
            </p>
          </div>
          <p className="text-sm text-muted">
            Simpan atau bookmark tautan halaman ini untuk mengecek status pesanan Anda.
          </p>
        </div>

        <aside className="h-fit rounded-2xl bg-card p-6">
          <h2 className="mb-4 font-serif text-2xl">Rincian</h2>
          <ul className="space-y-2 text-sm">
            {order.items.map((i, n) => (
              <li key={n} className="flex justify-between gap-3">
                <span>
                  {i.name}
                  {i.variant ? <span className="text-muted"> · {i.variant}</span> : null} × {i.qty}
                </span>
                <span>{rupiah(i.price * i.qty)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 space-y-1 border-t border-line pt-4 text-sm">
            <Row k="Subtotal" v={rupiah(order.subtotal)} />
            {order.discount > 0 ? <Row k="Hemat lengkapi look" v={`−${rupiah(order.discount)}`} /> : null}
            <Row k="Ongkos kirim" v={rupiah(order.shipping.cost)} />
            {order.shipping.discount > 0 ? <Row k="Gratis ongkir" v={`−${rupiah(order.shipping.discount)}`} /> : null}
            {pay?.uniqueCode ? <Row k="Kode unik" v={rupiah(pay.uniqueCode)} /> : null}
          </div>
          <div className="mt-3 flex justify-between border-t border-line pt-3 text-lg">
            <span>Total</span>
            <b className="font-medium">{rupiah(order.total)}</b>
          </div>
        </aside>
      </div>
    </div>
  );
}

function headline(o: OrderView) {
  if (o.status === "PENDING") return "Selesaikan pembayaran";
  if (o.status === "PAID" || o.status === "PACKED") return "Terima kasih, pembayaran diterima";
  if (o.status === "SHIPPED") return "Pesanan dalam perjalanan";
  if (o.status === "DELIVERED" || o.status === "COMPLETED") return "Pesanan sudah sampai";
  if (o.status === "CANCELLED") return "Pesanan dibatalkan";
  return "Status pesanan";
}

function formatWib(iso: string) {
  return (
    new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "numeric",
      month: "long",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso)) + " WIB"
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between">
      <span>{k}</span>
      <span>{v}</span>
    </div>
  );
}

function Notice({ tone, children }: { tone: "ok" | "warn"; children: React.ReactNode }) {
  return (
    <p className={`rounded-2xl px-5 py-4 text-[15px] ${tone === "ok" ? "bg-emerald-50 text-emerald-900" : "bg-red-50 text-red-900"}`}>
      {children}
    </p>
  );
}
