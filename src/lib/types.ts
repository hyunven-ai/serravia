export type Variant = {
  id: string;
  sku: string;
  name: string;
  /** contoh: { Warna: "Gading", Ukuran: "M" } */
  attributes: Record<string, string>;
  imageUrl: string | null;
  price: number;
  available: number;
};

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
  badges: string[];
  images: string[];
  priceFrom: number;
  compareAtPrice: number | null;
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
