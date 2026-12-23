import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { CATALOG_TAG } from "@/lib/catalog";
import { SETTINGS_TAG } from "@/lib/site-settings";
import { PAGES_TAG } from "@/lib/storefront-pages";
import { TAXONOMY_TAG } from "@/lib/taxonomy";

/**
 * Dipanggil Database Webhook Supabase saat products / product_variants / storefront_* berubah,
 * dan oleh Tokol (menu Website Serravia) setiap kali konten produk disimpan.
 * Header: x-revalidate-secret: <REVALIDATE_SECRET>
 *
 * Pakai { expire: 0 } agar perubahan langsung tampil di permintaan berikutnya
 * (bukan stale-while-revalidate), karena admin ingin melihat hasilnya saat itu juga.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.REVALIDATE_SECRET;
  const given = req.headers.get("x-revalidate-secret") ?? "";
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) {
    return NextResponse.json({ error: "Tidak diizinkan" }, { status: 401 });
  }
  revalidateTag(CATALOG_TAG, { expire: 0 });
  revalidateTag(SETTINGS_TAG, { expire: 0 });
  revalidateTag(TAXONOMY_TAG, { expire: 0 });
  revalidateTag(PAGES_TAG, { expire: 0 });
  return NextResponse.json({ revalidated: true });
}
