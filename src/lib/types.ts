export type Variant = {
  id: string;
  sku: string;
  name: string;
  /** contoh: { Warna: "Gading", Ukuran: "M" } */
  attributes: Record<string, string>;
  imageUrl: string | null;
  /** Harga yang dibayar (setelah diskon terjadwal bila sedang berlaku). */
  price: number;
  /** Harga normal dari Tokol (sebelum diskon). Sama dengan price bila tidak ada diskon. */
  basePrice: number;
  available: number;
};

/** Diskon terjadwal produk (migrasi 009). */
export type ProductSale = { percent: number; startsAt: string | null; endsAt: string | null };

export type Product = {
  id: string;
  slug: string;
  name: string;
  subtitle: string | null;
  category: string;
  story: string;
  material: string | null;
  care: string | null;
  fitNotes: string | null;
  /** Tabel ukuran dari Tokol > Website Serravia. */
  sizeChart?: { columns: string[]; rows: string[][] } | null;
  /** Gambar panduan ukuran: hanya tampil di "Panduan ukuran", tidak di galeri. */
  sizeGuideImage?: string | null;
  badges: string[];
  images: string[];
  /** Harga terendah yang dibayar (setelah diskon). */
  priceFrom: number;
  compareAtPrice: number | null;
  /** Diskon yang sedang berlaku (null bila tidak ada / migrasi 009 belum dijalankan). */
  sale?: ProductSale | null;
  totalAvailable: number;
  tryOnEnabled: boolean;
  variants: Variant[];
  seoTitle: string | null;
  seoDescription: string | null;
  categorySlugs?: string[];
  primaryCategorySlug?: string | null;
  categoryPositions?: Record<string, number>;
  materialSlug?: string | null;
  materialName?: string | null;
};

/** Ambil nilai atribut varian tanpa peduli huruf besar/kecil kunci. */
export function attr(v: Variant, key: string): string | undefined {
  const k = Object.keys(v.attributes).find((a) => a.toLowerCase() === key.toLowerCase());
  return k ? v.attributes[k] : undefined;
}
