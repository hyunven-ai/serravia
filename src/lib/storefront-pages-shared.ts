import { z } from "zod";

/**
 * Halaman konten serravia.id yang diatur dari Tokol (tabel storefront_pages, migrasi 010).
 * File ini IDENTIK di repo Serravia dan Tokol: skema, teks default, placeholder, dan parser markdown
 * harus sama supaya pratinjau di Tokol sama dengan yang tampil di website.
 */
export const RETURN_POLICY_SLUG = "kebijakan-pengembalian";

const days = (label: string, max: number) =>
  z
    .number(`${label} harus berupa angka`)
    .int(`${label} harus bilangan bulat`)
    .min(1, `${label} minimal 1 hari`)
    .max(max, `${label} maksimal ${max} hari`);
const payer = z.enum(["seller", "customer"]);

export const returnPolicySchema = z
  .object({
    /** Batas pengajuan, dihitung sejak pesanan diterima. */
    returnWindowDays: days("Batas pengajuan", 90).default(7),
    acceptsDamaged: z.boolean().default(true),
    acceptsNonDamaged: z.boolean().default(true),
    acceptsExchange: z.boolean().default(true),
    /** Hari kerja setelah pemeriksaan selesai. */
    refundDays: days("Lama refund", 30).default(3),
    /** Hari kerja setelah barang diterima toko. */
    inspectionDays: days("Lama pemeriksaan", 30).default(2),
    returnShippingFeeDamaged: payer.default("seller"),
    returnShippingFeeChangeOfMind: payer.default("customer"),
    returnMethod: z.literal("by_mail").default("by_mail"),
  })
  .refine((p) => p.acceptsDamaged || p.acceptsNonDamaged, {
    message: "Pilih minimal satu alasan pengembalian yang diterima",
    path: ["acceptsDamaged"],
  });
export type ReturnPolicy = z.infer<typeof returnPolicySchema>;

export const PLACEHOLDERS = [
  { key: "batas_hari", label: "Batas pengajuan (hari)" },
  { key: "lama_refund", label: "Lama refund (hari kerja)" },
  { key: "lama_pemeriksaan", label: "Lama pemeriksaan (hari kerja)" },
  { key: "ongkir_retur_rusak", label: "Penanggung ongkir retur: rusak / salah kirim" },
  { key: "ongkir_retur_lain", label: "Penanggung ongkir retur: alasan lain" },
  { key: "whatsapp", label: "Nomor WhatsApp toko" },
] as const;

/** Placeholder {{...}} yang tidak dikenal (salah ketik), untuk ditolak saat disimpan. */
export function unknownPlaceholders(text: string): string[] {
  const known = new Set<string>(PLACEHOLDERS.map((p) => p.key));
  const found = [...text.matchAll(/\{\{\s*([^{}]*?)\s*\}\}/g)].map((m) => m[1]);
  return [...new Set(found.filter((k) => !known.has(k)))];
}

const pageText = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min, min > 1 ? `${label} minimal ${min} karakter` : `${label} wajib diisi`)
    .max(max, `${label} maksimal ${max} karakter`)
    .superRefine((v, ctx) => {
      const unknown = unknownPlaceholders(v);
      if (unknown.length > 0) {
        ctx.addIssue({ code: "custom", message: `${label}: placeholder tidak dikenal: ${unknown.map((k) => `{{${k}}}`).join(", ")}` });
      }
    });

/** Isi halaman kebijakan pengembalian yang disimpan dari Tokol. */
export const returnPageSchema = z.object({
  title: pageText("Judul", 3, 80),
  summary: pageText("Ringkasan", 0, 300),
  body: pageText("Isi halaman", 50, 20_000),
  seoTitle: pageText("Judul SEO", 0, 70),
  seoDescription: pageText("Deskripsi SEO", 0, 170),
  isPublished: z.boolean(),
  policy: returnPolicySchema,
});
export type ReturnPageInput = z.infer<typeof returnPageSchema>;

export const DEFAULT_RETURN_PAGE: ReturnPageInput = {
  title: "Kebijakan Pengembalian",
  summary: "Tukar barang atau minta pengembalian dana dalam {{batas_hari}} hari sejak pesanan diterima.",
  body: `Kami ingin setiap potongan Serravia pas dan Anda puas. Bila ada yang kurang sesuai, Anda dapat mengajukan penukaran atau pengembalian dana sesuai ketentuan berikut. Kebijakan ini berlaku untuk pembelian di serravia.id.

## Batas waktu
Ajukan paling lambat {{batas_hari}} hari sejak pesanan diterima (berdasarkan status pengiriman dari kurir).

## Yang dapat dikembalikan
1. **Barang rusak, cacat produksi, atau salah kirim** (ukuran, warna, atau model berbeda dari pesanan): boleh ditukar atau dikembalikan dananya penuh, termasuk ongkos kirim awal. Ongkos kirim retur dan pengiriman penggantinya ditanggung {{ongkir_retur_rusak}}.
2. **Ukuran tidak pas, warna tidak sesuai harapan, atau berubah pikiran**: boleh ditukar dengan ukuran atau warna lain, atau dikembalikan dananya senilai harga barang. Ongkos kirim retur ditanggung {{ongkir_retur_lain}}. Untuk penukaran pertama, ongkos kirim barang pengganti ke alamat Anda kami tanggung.

## Syarat barang
- Belum dipakai di luar mencoba, belum dicuci, tidak berbau parfum atau rokok, dan tidak ada noda.
- Label dan tag masih terpasang, beserta kemasan dan bonus bila ada.
- Syarat ini tidak berlaku untuk barang cacat yang baru diketahui saat dipakai pertama kali, selama masih dalam batas waktu.

## Yang tidak dapat dikembalikan
- Barang yang diberi tanda Final Sale di halaman produk, kecuali rusak atau salah kirim.
- Barang yang diubah atau dipermak setelah diterima.

## Cara mengajukan
1. Hubungi kami lewat WhatsApp {{whatsapp}} dengan nomor pesanan, alasan, dan foto atau video kondisi barang. Video unboxing sangat membantu untuk klaim rusak atau kurang, tetapi tidak wajib.
2. Kami membalas dan memberi alamat retur paling lambat 1 hari kerja.
3. Kirim barang dalam 3 hari setelah pengajuan disetujui, lalu kirimkan nomor resinya.
4. Kami memeriksa barang paling lambat {{lama_pemeriksaan}} hari kerja setelah diterima, lalu mengirim barang pengganti atau memproses pengembalian dana.

## Pengembalian dana
- Dana dikembalikan paling lambat {{lama_refund}} hari kerja setelah pemeriksaan selesai, ke rekening bank atau e-wallet atas nama pemesan.
- Kode unik pembayaran QRIS ikut dikembalikan.
- Untuk alasan selain rusak atau salah kirim, ongkos kirim awal tidak dikembalikan. Bila pesanan mendapat gratis ongkir dan pengembalian membuat sisa belanja di bawah syarat minimum, nilai subsidi ongkir dipotong dari dana yang dikembalikan.
- Bila barang yang kembali tidak memenuhi syarat, barang kami kirim kembali kepada Anda dengan ongkos kirim ditanggung pembeli.

## Penukaran
Penukaran bergantung pada stok. Bila ukuran atau warna yang diinginkan habis, Anda dapat memilih barang lain dengan nilai yang sama atau pengembalian dana. Selisih harga ditagihkan atau dikembalikan.

## Pembelian di marketplace
Pesanan dari Shopee, Tokopedia, atau TikTok Shop mengikuti kebijakan pengembalian platform tersebut. Ajukan melalui aplikasinya.

## Hubungi kami
WhatsApp {{whatsapp}}. Senin–Sabtu, 09.00–17.00 WIB.`,
  seoTitle: "Kebijakan Pengembalian dan Penukaran",
  seoDescription:
    "Ketentuan tukar dan pengembalian dana Serravia: batas {{batas_hari}} hari sejak pesanan diterima, syarat barang, ongkir retur, dan lama refund.",
  isPublished: true,
  policy: returnPolicySchema.parse({}),
};

export interface PageContact {
  whatsapp?: string | null;
  email?: string | null;
}

/** 6281234567890 -> 0812-3456-7890 */
export function formatWhatsapp(raw: string): string {
  const d = raw.replace(/\D/g, "").replace(/^62/, "0");
  return d.replace(/^(\d{4})(\d{4})(\d+)$/, "$1-$2-$3");
}

const payerLabel = (p: "seller" | "customer") => (p === "seller" ? "Serravia" : "pembeli");

/** Ganti placeholder dengan angka dari kolom kebijakan. "markdown" membuat kontak jadi tautan. */
export function fillPlaceholders(text: string, policy: ReturnPolicy, contact: PageContact, mode: "markdown" | "plain"): string {
  const wa = contact.whatsapp?.replace(/\D/g, "");
  const link = (label: string, href: string) => (mode === "markdown" ? `[${label}](${href})` : label);
  const values: Record<string, string> = {
    batas_hari: String(policy.returnWindowDays),
    lama_refund: String(policy.refundDays),
    lama_pemeriksaan: String(policy.inspectionDays),
    ongkir_retur_rusak: payerLabel(policy.returnShippingFeeDamaged),
    ongkir_retur_lain: payerLabel(policy.returnShippingFeeChangeOfMind),
    // Nomor belum diisi: kalimat tetap terbaca ("WhatsApp atau email ...").
    whatsapp: wa ? link(formatWhatsapp(wa), `https://wa.me/${wa}`) : contact.email ? `atau email ${link(contact.email, `mailto:${contact.email}`)}` : "",
  };
  return text.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (all, key: string) => values[key] ?? all);
}

/** Isi kotak ringkasan di atas halaman. */
export function returnPolicyFacts(p: ReturnPolicy): { label: string; value: string }[] {
  const reasons = p.acceptsDamaged && p.acceptsNonDamaged
    ? "Rusak, salah kirim, ukuran tidak pas, atau berubah pikiran"
    : p.acceptsDamaged
      ? "Hanya barang rusak, cacat, atau salah kirim"
      : "Ukuran tidak pas atau berubah pikiran";
  const fees = [
    p.acceptsDamaged ? `Rusak atau salah kirim: ditanggung ${payerLabel(p.returnShippingFeeDamaged)}` : null,
    p.acceptsNonDamaged ? `${p.acceptsDamaged ? "Alasan lain: ditanggung" : "Ditanggung"} ${payerLabel(p.returnShippingFeeChangeOfMind)}` : null,
  ].filter(Boolean);
  return [
    { label: "Batas pengajuan", value: `${p.returnWindowDays} hari sejak pesanan diterima` },
    { label: "Pilihan", value: p.acceptsExchange ? "Tukar barang atau refund" : "Refund" },
    { label: "Alasan yang diterima", value: reasons },
    { label: "Ongkir retur", value: `${fees.join(". ")}.` },
    { label: "Lama refund", value: `Paling lambat ${p.refundDays} hari kerja setelah pemeriksaan` },
  ];
}

/** schema.org MerchantReturnPolicy sesuai panduan Google (Merchant Center & Search). */
export function returnPolicyJsonLd(p: ReturnPolicy, url: string) {
  const fee = (who: "seller" | "customer") =>
    who === "seller" ? "https://schema.org/FreeReturn" : "https://schema.org/ReturnFeesCustomerResponsibility";
  return {
    "@type": "MerchantReturnPolicy",
    applicableCountry: "ID",
    returnPolicyCountry: "ID",
    returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
    merchantReturnDays: p.returnWindowDays,
    returnMethod: "https://schema.org/ReturnByMail",
    returnFees: fee(p.acceptsNonDamaged ? p.returnShippingFeeChangeOfMind : p.returnShippingFeeDamaged),
    ...(p.acceptsNonDamaged ? { customerRemorseReturnFees: fee(p.returnShippingFeeChangeOfMind) } : {}),
    ...(p.acceptsDamaged ? { itemDefectReturnFees: fee(p.returnShippingFeeDamaged) } : {}),
    ...(p.acceptsNonDamaged ? {} : { itemCondition: "https://schema.org/DamagedCondition" }),
    refundType: ["https://schema.org/FullRefund", ...(p.acceptsExchange ? ["https://schema.org/ExchangeRefund"] : [])],
    merchantReturnLink: url,
  };
}

// ---------------------------------------------------------------------------
// Markdown kecil dan aman: judul, daftar, tebal, miring, tautan.
// Hasilnya struktur data yang dirender React, jadi HTML mentah selalu tampil sebagai teks.
// ---------------------------------------------------------------------------
export type Inline =
  | { type: "text"; text: string }
  | { type: "strong"; children: Inline[] }
  | { type: "em"; children: Inline[] }
  | { type: "link"; href: string; children: Inline[] };
export type Block =
  | { type: "heading"; level: 2 | 3; id: string; children: Inline[] }
  | { type: "paragraph"; children: Inline[] }
  | { type: "list"; ordered: boolean; start: number; items: Inline[][] };

/** Hanya https, mailto, path internal, dan anchor. Selain itu (javascript:, data:, //host) ditolak. */
export function isSafeLink(href: string): boolean {
  return /^(https:\/\/[^\s]+|mailto:[^\s]+|#[\w-]+|\/(?![/\\])[^\s]*)$/i.test(href);
}

export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  const re = /\*\*([^\n]+?)\*\*|\*([^*\n]+)\*|\[([^[\]\n]+)\]\(([^()\s]+)\)/g;
  let last = 0;
  for (const m of src.matchAll(re)) {
    if (m.index > last) out.push({ type: "text", text: src.slice(last, m.index) });
    last = m.index + m[0].length;
    if (m[1] !== undefined) out.push({ type: "strong", children: parseInline(m[1]) });
    else if (m[2] !== undefined) out.push({ type: "em", children: parseInline(m[2]) });
    else if (isSafeLink(m[4])) out.push({ type: "link", href: m[4], children: [{ type: "text", text: m[3] }] });
    else out.push({ type: "text", text: m[3] });
  }
  if (last < src.length) out.push({ type: "text", text: src.slice(last) });
  return out;
}

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export function parseMarkdown(src: string): Block[] {
  type Raw = { kind: "h2" | "h3" | "p"; text: string } | { kind: "ul" | "ol"; start: number; items: string[] };
  const raw: Raw[] = [];
  let blank = true;
  for (const line of src.replace(/\r\n?/g, "\n").split("\n")) {
    const text = line.trim();
    if (!text) {
      blank = true;
      continue;
    }
    const prev = raw.at(-1);
    const heading = /^(#{1,6})\s+(.+)$/.exec(text);
    const item = /^(?:([-*])|(\d{1,3})[.)])\s+(.+)$/.exec(text);
    if (heading) {
      // Judul halaman sudah H1, jadi "#" ikut menjadi H2.
      raw.push({ kind: heading[1].length <= 2 ? "h2" : "h3", text: heading[2] });
    } else if (item) {
      const kind = item[1] ? "ul" : "ol";
      if (prev && prev.kind === kind) prev.items.push(item[3]);
      else raw.push({ kind, start: item[2] ? Number(item[2]) : 1, items: [item[3]] });
    } else if (prev && !blank && "items" in prev) {
      prev.items[prev.items.length - 1] += ` ${text}`;
    } else if (prev && !blank && prev.kind === "p") {
      prev.text += ` ${text}`;
    } else {
      raw.push({ kind: "p", text });
    }
    blank = false;
  }

  const ids = new Map<string, number>();
  return raw.map((b): Block => {
    if ("items" in b) return { type: "list", ordered: b.kind === "ol", start: b.start, items: b.items.map(parseInline) };
    if (b.kind === "p") return { type: "paragraph", children: parseInline(b.text) };
    const base = slugify(b.text) || "bagian";
    const n = (ids.get(base) ?? 0) + 1;
    ids.set(base, n);
    return { type: "heading", level: b.kind === "h2" ? 2 : 3, id: n > 1 ? `${base}-${n}` : base, children: parseInline(b.text) };
  });
}
