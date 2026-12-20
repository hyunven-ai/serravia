/**
 * QRIS dinamis dari QRIS statis milik toko (standar EMVCo MPM yang dipakai QRIS).
 *
 * QRIS statis = pembeli mengetik nominal sendiri. Dengan mengubah:
 *   - tag 01 (Point of Initiation) "11" -> "12" (dinamis),
 *   - menambah tag 54 (Transaction Amount) berisi nominal,
 *   - menghitung ulang tag 63 (CRC16-CCITT),
 * aplikasi pembayaran (GoPay, OVO, DANA, m-banking, dll.) langsung menampilkan nominal yang benar.
 * Dana tetap masuk ke merchant QRIS yang sama; tidak ada pihak ketiga dan tanpa fee gateway.
 */

type Tlv = { tag: string; value: string };

export function parseTlv(payload: string): Tlv[] {
  const out: Tlv[] = [];
  let i = 0;
  while (i < payload.length) {
    const tag = payload.slice(i, i + 2);
    const len = Number(payload.slice(i + 2, i + 4));
    if (!/^\d{2}$/.test(tag) || !Number.isInteger(len) || i + 4 + len > payload.length) {
      throw new Error("Format QRIS tidak valid.");
    }
    out.push({ tag, value: payload.slice(i + 4, i + 4 + len) });
    i += 4 + len;
  }
  return out;
}

const field = (tag: string, value: string) => `${tag}${String(value.length).padStart(2, "0")}${value}`;

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF), hasil 4 digit hex huruf besar. */
export function crc16(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** Periksa CRC payload QRIS (statis maupun dinamis). */
export function isValidQris(payload: string): boolean {
  const clean = payload.trim();
  if (clean.length < 8 || !clean.slice(-8, -4).startsWith("63")) return false;
  return crc16(clean.slice(0, -4)) === clean.slice(-4).toUpperCase();
}

/** Ubah QRIS statis menjadi QRIS dinamis dengan nominal tertentu (rupiah, bilangan bulat). */
export function toDynamicQris(staticPayload: string, amount: number): string {
  if (!Number.isInteger(amount) || amount <= 0 || amount > 999_999_999) throw new Error("Nominal QRIS tidak valid.");
  const fields = parseTlv(staticPayload.trim()).filter((f) => f.tag !== "63" && f.tag !== "54");
  const pi = fields.find((f) => f.tag === "01");
  if (pi) pi.value = "12";
  // Tag 54 diletakkan sebelum tag 58 (Country Code), urutan menaik seperti spesifikasi.
  const idx = fields.findIndex((f) => Number(f.tag) > 54);
  const amountField: Tlv = { tag: "54", value: String(amount) };
  if (idx === -1) fields.push(amountField);
  else fields.splice(idx, 0, amountField);
  const body = fields.map((f) => field(f.tag, f.value)).join("") + "6304";
  return body + crc16(body);
}

/** Nama merchant (tag 59) untuk ditampilkan di halaman bayar. */
export function qrisMerchantName(payload: string): string | null {
  try {
    return parseTlv(payload.trim()).find((f) => f.tag === "59")?.value ?? null;
  } catch {
    return null;
  }
}
