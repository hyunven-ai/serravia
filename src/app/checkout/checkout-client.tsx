"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCart } from "@/components/cart/cart-context";
import { rupiah } from "@/lib/format";
import { useCartQuote } from "@/components/cart/use-cart-quote";
import { FreeShippingProgress } from "@/components/cart/free-shipping-progress";
import { cartLinePrice, freeShippingFor, shippingSubsidy } from "@/lib/pricing";
import { track } from "@/lib/analytics";

type Destination = { id: string; label: string; zip: string };
type Rate = { courier: string; courierName: string; service: string; description: string; cost: number; etd: string };

const LAST_ORDER_KEY = "serravia_last_order";

const field =
  "h-12 w-full rounded-xl border border-line bg-white/70 px-4 text-[15px] outline-none transition focus:border-ink focus:bg-white";
const label = "mb-1.5 block text-[13px] font-medium tracking-wide text-muted";

export function CheckoutClient({ disabledReason }: { disabledReason: string | null }) {
  const { items, clear } = useCart();
  const quote = useCartQuote(items);
  const subtotal = quote.subtotal;
  const freeShipping = freeShippingFor(quote.freeShipping, subtotal - quote.discount);
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [line, setLine] = useState("");
  const [notes, setNotes] = useState("");
  const [honeypot, setHoneypot] = useState("");

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Destination[]>([]);
  const [searching, setSearching] = useState(false);
  const [dest, setDest] = useState<Destination | null>(null);

  const [rates, setRates] = useState<Rate[] | null>(null);
  const [rateKey, setRateKey] = useState<string | null>(null);
  const [rateError, setRateError] = useState<string | null>(null);
  const [loadingRates, setLoadingRates] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cartKey = useMemo(() => items.map((i) => `${i.variantId}x${i.qty}`).join(","), [items]);
  const payloadItems = useMemo(() => items.map((i) => ({ variantId: i.variantId, qty: i.qty })), [items]);
  const beganCheckout = useRef(false);

  useEffect(() => {
    if (beganCheckout.current || items.length === 0 || disabledReason) return;
    beganCheckout.current = true;
    track("begin_checkout", { value: subtotal });
  }, [items.length, subtotal, disabledReason]);

  // Cari kelurahan/kecamatan (jeda 400 ms supaya hemat kuota cek ongkir).
  const lastQuery = useRef("");
  useEffect(() => {
    const q = query.trim();
    if (dest || q.length < 3) return;
    const t = setTimeout(async () => {
      lastQuery.current = q;
      setSearching(true);
      try {
        const res = await fetch(`/api/shipping/destinations?q=${encodeURIComponent(q)}`);
        const json = await res.json();
        if (lastQuery.current !== q) return;
        if (!res.ok) throw new Error(json.error);
        setResults(json.items ?? []);
      } catch (e) {
        setResults([]);
        setRateError(e instanceof Error ? e.message : "Gagal mencari alamat");
      } finally {
        setSearching(false);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [query, dest]);

  // Hitung ongkir setiap tujuan atau isi keranjang berubah.
  useEffect(() => {
    if (!dest || items.length === 0 || disabledReason) return;
    let alive = true;
    (async () => {
      setLoadingRates(true);
      setRateError(null);
      try {
        const res = await fetch("/api/shipping/rates", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ destinationId: dest.id, items: payloadItems }),
        });
        const json = await res.json();
        if (!alive) return;
        if (!res.ok) throw new Error(json.error);
        setRates(json.rates ?? []);
        setRateKey((prev) => (prev && (json.rates as Rate[]).some((r) => `${r.courier}|${r.service}` === prev) ? prev : null));
        if ((json.rates ?? []).length === 0) setRateError("Belum ada kurir yang melayani alamat ini.");
      } catch (e) {
        if (alive) {
          setRates(null);
          setRateError(e instanceof Error ? e.message : "Gagal menghitung ongkir");
        }
      } finally {
        if (alive) setLoadingRates(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [dest, cartKey, payloadItems, items.length, disabledReason]);

  const chosen = rates?.find((r) => `${r.courier}|${r.service}` === rateKey) ?? null;
  // Tampilan saja: database menghitung ulang harga, potongan look, dan gratis ongkir saat pesanan dibuat.
  const shipDiscount = chosen ? shippingSubsidy(freeShipping, chosen.cost, chosen.courier, chosen.service) : 0;
  const total = subtotal - quote.discount + (chosen?.cost ?? 0) - shipDiscount;

  if (items.length === 0 && !submitting) {
    return (
      <div className="py-16 text-center">
        <p className="mb-6 text-muted">Keranjang masih kosong.</p>
        <Link href="/koleksi" className="inline-flex h-13 items-center rounded-full bg-ink px-7 text-ivory">
          Lihat koleksi
        </Link>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!dest) return setError("Pilih kelurahan/kecamatan tujuan dari daftar.");
    if (!chosen) return setError("Pilih kurir pengiriman.");
    setSubmitting(true);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          items: payloadItems,
          customer: { name, email, phone },
          address: { line, destinationId: dest.id, destinationLabel: dest.label, zip: dest.zip },
          shipping: { courier: chosen.courier, service: chosen.service },
          notes,
          website: honeypot,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Pesanan gagal dibuat");
      track("place_order", {
        order_number: json.orderNumber,
        value: total,
        quantity: items.reduce((s, i) => s + i.qty, 0),
      });
      const url = `/pesanan/${json.orderNumber}?t=${json.accessToken}`;
      try {
        localStorage.setItem(LAST_ORDER_KEY, JSON.stringify({ orderNumber: json.orderNumber, url }));
      } catch {
        /* abaikan */
      }
      clear();
      router.replace(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pesanan gagal dibuat");
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-10 lg:grid-cols-[1fr_380px]">
      <div className="space-y-10" data-clarity-mask="true">
        {disabledReason && (
          <p className="rounded-2xl border border-gold/40 bg-gold/10 px-5 py-4 text-sm">{disabledReason}</p>
        )}

        <fieldset className="space-y-4" disabled={Boolean(disabledReason) || submitting}>
          <legend className="mb-4 font-serif text-3xl">1. Kontak</legend>
          <div>
            <label className={label} htmlFor="co-name">Nama lengkap penerima</label>
            <input id="co-name" className={field} value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} autoComplete="name" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={label} htmlFor="co-email">Email</label>
              <input id="co-email" type="email" className={field} value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
            </div>
            <div>
              <label className={label} htmlFor="co-phone">Nomor HP / WhatsApp</label>
              <input id="co-phone" type="tel" inputMode="tel" className={field} value={phone} onChange={(e) => setPhone(e.target.value)} required placeholder="0812xxxxxxx" autoComplete="tel" />
            </div>
          </div>
          {/* Honeypot: disembunyikan dari manusia, diisi bot */}
          <input tabIndex={-1} aria-hidden="true" autoComplete="off" className="hidden" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} name="website" />
        </fieldset>

        <fieldset className="space-y-4" disabled={Boolean(disabledReason) || submitting}>
          <legend className="mb-4 font-serif text-3xl">2. Alamat pengiriman</legend>
          <div className="relative">
            <label className={label} htmlFor="co-area">Kelurahan, kecamatan, atau kode pos</label>
            {dest ? (
              <div className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-ink bg-white px-4 py-2 text-[15px]">
                <span>{dest.label}</span>
                <button
                  type="button"
                  className="shrink-0 text-[13px] underline underline-offset-4"
                  onClick={() => {
                    setDest(null);
                    setRates(null);
                    setRateKey(null);
                    setResults([]);
                  }}
                >
                  Ganti
                </button>
              </div>
            ) : (
              <>
                <input
                  id="co-area"
                  className={field}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setRateError(null);
                  }}
                  placeholder="Contoh: Sunter Agung atau 14350"
                  autoComplete="off"
                  role="combobox"
                  aria-expanded={results.length > 0}
                  aria-controls="co-area-list"
                />
                {(results.length > 0 || searching) && (
                  <ul id="co-area-list" role="listbox" className="absolute z-20 mt-2 max-h-72 w-full overflow-auto rounded-xl border border-line bg-white py-1 shadow-xl">
                    {searching && <li className="px-4 py-3 text-sm text-muted">Mencari…</li>}
                    {results.map((d) => (
                      <li key={d.id}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={false}
                          className="w-full px-4 py-2.5 text-left text-sm hover:bg-card"
                          onClick={() => {
                            setDest(d);
                            setResults([]);
                          }}
                        >
                          {d.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
          <div>
            <label className={label} htmlFor="co-line">Alamat lengkap (jalan, nomor rumah, RT/RW, patokan)</label>
            <textarea id="co-line" className={`${field} h-auto min-h-24 py-3`} value={line} onChange={(e) => setLine(e.target.value)} required minLength={10} maxLength={300} autoComplete="street-address" />
          </div>
          <div>
            <label className={label} htmlFor="co-notes">Catatan untuk penjual (opsional)</label>
            <input id="co-notes" className={field} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
          </div>
        </fieldset>

        <fieldset disabled={Boolean(disabledReason) || submitting}>
          <legend className="mb-4 font-serif text-3xl">3. Kurir</legend>
          {!dest ? (
            <p className="text-sm text-muted">Pilih alamat tujuan dulu untuk melihat ongkos kirim.</p>
          ) : loadingRates ? (
            <p className="text-sm text-muted">Menghitung ongkos kirim…</p>
          ) : (
            <div className="grid gap-2">
              {(rates ?? []).map((r) => {
                const key = `${r.courier}|${r.service}`;
                const on = key === rateKey;
                const off = shippingSubsidy(freeShipping, r.cost, r.courier, r.service);
                const pay = r.cost - off;
                return (
                  <label
                    key={key}
                    className={`flex cursor-pointer items-center justify-between gap-4 rounded-xl border px-4 py-3 transition ${on ? "border-ink bg-white" : "border-line hover:border-ink/40"}`}
                  >
                    <span className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="rate"
                        className="accent-ink"
                        checked={on}
                        onChange={() => {
                          setRateKey(key);
                          const province = dest?.label.split(",").pop()?.trim() ?? "";
                          track("add_shipping_info", {
                            value: r.cost,
                            props: { courier: r.courier, service: r.service, ...(province ? { province } : {}) },
                          });
                        }}
                      />
                      <span>
                        <span className="block text-[15px] font-medium">
                          {r.courierName} {r.service}
                        </span>
                        <span className="block text-[13px] text-muted">
                          {r.description}
                          {r.etd ? ` · estimasi ${r.etd} hari` : ""}
                        </span>
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-[15px]">
                      {off > 0 && <s className="block text-[12px] text-muted">{rupiah(r.cost)}</s>}
                      <span className={off > 0 ? "font-medium text-[#5E8C61]" : undefined}>{pay === 0 ? "Gratis" : rupiah(pay)}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          )}
          {rateError && <p className="mt-3 text-sm text-red-700">{rateError}</p>}
          {freeShipping?.eligible && freeShipping.excludedServices.length > 0 && (rates ?? []).some((r) => shippingSubsidy(freeShipping, r.cost, r.courier, r.service) === 0) && (
            <p className="mt-3 text-[13px] text-muted">Beberapa layanan kurir tidak termasuk promo gratis ongkir.</p>
          )}
        </fieldset>
      </div>

      <aside className="h-fit rounded-2xl bg-card p-6 lg:sticky lg:top-28">
        <h2 className="mb-4 font-serif text-2xl">Ringkasan</h2>
        <FreeShippingProgress fs={freeShipping} className="mb-4" />
        <ul className="mb-4 space-y-3">
          {items.map((i) => (
            <li key={i.variantId} className="grid grid-cols-[56px_1fr_auto] items-center gap-3 text-sm">
              <Image src={i.image} alt="" width={56} height={70} className="h-[70px] w-14 rounded-lg object-cover" />
              <span>
                <span className="block">{i.name}</span>
                <span className="block text-muted">
                  {i.variantName} · {i.qty}×
                </span>
              </span>
              <span className="text-right">
                <span className="block">{rupiah(i.price * i.qty)}</span>
                {cartLinePrice(i).compareAt && (
                  <s className="block text-[12px] text-muted">{rupiah((cartLinePrice(i).compareAt ?? 0) * i.qty)}</s>
                )}
              </span>
            </li>
          ))}
        </ul>
        <div className="flex justify-between border-t border-line py-2 text-sm">
          <span>Subtotal</span>
          <span>{rupiah(subtotal)}</span>
        </div>
        {quote.looks.map((l) => (
          <div key={l.title} className="flex justify-between py-2 text-sm text-gold">
            <span>Lengkapi look: {l.title}</span>
            <span>−{rupiah(l.amount)}</span>
          </div>
        ))}
        <div className="flex justify-between py-2 text-sm">
          <span>Ongkos kirim</span>
          <span>{chosen ? rupiah(chosen.cost) : "–"}</span>
        </div>
        {shipDiscount > 0 && (
          <div className="flex justify-between py-2 text-sm text-[#5E8C61]">
            <span>Gratis ongkir</span>
            <span>−{rupiah(shipDiscount)}</span>
          </div>
        )}
        <div className="flex justify-between py-2 text-sm text-muted">
          <span>Kode unik pembayaran</span>
          <span>+ Rp1–999</span>
        </div>
        <div className="flex justify-between border-t border-line py-4 text-lg">
          <span>Total</span>
          <b className="font-medium">{rupiah(total)}</b>
        </div>
        {error && <p className="mb-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
        <button
          type="submit"
          disabled={Boolean(disabledReason) || submitting || !chosen}
          className="h-13 w-full rounded-full bg-ink text-ivory transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {submitting ? "Membuat pesanan…" : "Buat pesanan & bayar QRIS"}
        </button>
        <p className="mt-3 text-center text-[12px] leading-relaxed text-muted">
          Stok disimpan untuk Anda sampai batas waktu pembayaran. Dengan memesan, Anda menyetujui{" "}
          <Link href="/syarat" className="underline">syarat</Link>,{" "}
          <Link href="/kebijakan-pengembalian" className="underline">kebijakan pengembalian</Link>, dan{" "}
          <Link href="/kebijakan-privasi" className="underline">kebijakan privasi</Link>.
        </p>
      </aside>
    </form>
  );
}
