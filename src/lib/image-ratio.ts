import { cacheLife } from "next/cache";
import { canOptimize } from "./image-src";

/** Baca lebar dan tinggi dari header JPEG, PNG, atau WebP. */
function readSize(b: Buffer): [number, number] | null {
  if (b.length < 30) return null;
  if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") {
    const kind = b.toString("latin1", 12, 16);
    if (kind === "VP8X") return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
    if (kind === "VP8 ") return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (kind === "VP8L") {
      const bits = b.readUInt32LE(21);
      return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
    }
    return null;
  }
  if (b.readUInt16BE(0) !== 0xffd8) return null;
  let i = 2;
  while (i + 9 < b.length && b[i] === 0xff) {
    const marker = b[i + 1];
    // SOF0–SOF15, kecuali DHT (C4), JPG (C8), dan DAC (CC)
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    }
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}

/**
 * Rasio lebar/tinggi foto, supaya galeri bisa memakai bentuk aslinya tanpa memotong dan tanpa
 * halaman bergeser saat foto dimuat. null bila tidak diketahui. Hanya membaca Supabase Storage kita.
 */
export async function getImageRatio(src: string): Promise<number | null> {
  "use cache";
  if (src.startsWith("/") || !canOptimize(src)) {
    cacheLife("max");
    return null;
  }
  try {
    const res = await fetch(src, { headers: { Range: "bytes=0-65535" }, signal: AbortSignal.timeout(4000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const size = readSize(Buffer.from(await res.arrayBuffer()));
    cacheLife("max");
    return size && size[0] > 0 && size[1] > 0 ? size[0] / size[1] : null;
  } catch {
    // Jangan simpan kegagalan sementara terlalu lama.
    cacheLife("minutes");
    return null;
  }
}
