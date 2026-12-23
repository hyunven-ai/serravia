-- ============================================================================
-- TOKOL x SERRAVIA — MIGRASI 010: HALAMAN KONTEN (KEBIJAKAN PENGEMBALIAN)
-- Jalankan SETELAH 009_serravia_promotions.sql (Supabase -> SQL Editor).
-- Idempotent: aman dijalankan lebih dari sekali. File identik di repo Tokol & Serravia.
--
--   * storefront_pages        : halaman konten serravia.id (teks markdown + SEO), diatur dari
--                               Tokol > Website Serravia > Halaman
--   * storefront_pages.policy : angka & pilihan kebijakan pengembalian (kotak ringkasan,
--                               data terstruktur Google, dan placeholder {{...}} di teks)
--   * storefront_pages_public : view anon, hanya halaman yang ditayangkan
--   * Isi awal                : halaman kebijakan-pengembalian (tidak menimpa teks yang sudah diubah)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. TABEL HALAMAN
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.storefront_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  slug TEXT NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 80),
  summary TEXT CHECK (char_length(summary) <= 300),
  body_markdown TEXT NOT NULL CHECK (char_length(body_markdown) <= 20000),
  seo_title TEXT CHECK (char_length(seo_title) <= 70),
  seo_description TEXT CHECK (char_length(seo_description) <= 170),
  policy JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT,
  UNIQUE (organization_id, slug)
);

DROP TRIGGER IF EXISTS trg_sf_pages_updated_at ON public.storefront_pages;
CREATE TRIGGER trg_sf_pages_updated_at
  BEFORE UPDATE ON public.storefront_pages
  FOR EACH ROW EXECUTE FUNCTION public.sf_set_updated_at();

ALTER TABLE public.storefront_pages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "staff_manage_sf_pages" ON public.storefront_pages;
CREATE POLICY "staff_manage_sf_pages" ON public.storefront_pages
  FOR ALL
  USING (organization_id = public.current_org_id())
  WITH CHECK (organization_id = public.current_org_id());

GRANT ALL ON public.storefront_pages TO service_role;

-- ----------------------------------------------------------------------------
-- 2. VIEW PUBLIK (ANON): HANYA HALAMAN YANG DITAYANGKAN
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.storefront_pages_public AS
SELECT
  p.organization_id,
  p.slug,
  p.title,
  p.summary,
  p.body_markdown,
  p.seo_title,
  p.seo_description,
  p.policy,
  p.updated_at
FROM public.storefront_pages p
WHERE p.is_published
  AND EXISTS (
    SELECT 1 FROM public.marketplace_connections mc
    WHERE mc.organization_id = p.organization_id
      AND mc.provider = 'website'
      AND mc.status = 'CONNECTED'
  );

-- View sederhana bisa ditulisi lewat hak bawaan Supabase, jadi cabut dulu lalu beri SELECT saja.
REVOKE ALL ON public.storefront_pages_public FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.storefront_pages_public TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. ISI AWAL: KEBIJAKAN PENGEMBALIAN
--    Sama dengan DEFAULT_RETURN_PAGE di src/lib/storefront-pages-shared.ts.
-- ----------------------------------------------------------------------------
INSERT INTO public.storefront_pages (
  organization_id, slug, title, summary, body_markdown, seo_title, seo_description, policy
)
SELECT DISTINCT
  mc.organization_id,
  'kebijakan-pengembalian',
  'Kebijakan Pengembalian',
  'Tukar barang atau minta pengembalian dana dalam {{batas_hari}} hari sejak pesanan diterima.',
  $md$Kami ingin setiap potongan Serravia pas dan Anda puas. Bila ada yang kurang sesuai, Anda dapat mengajukan penukaran atau pengembalian dana sesuai ketentuan berikut. Kebijakan ini berlaku untuk pembelian di serravia.id.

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
WhatsApp {{whatsapp}}. Senin–Sabtu, 09.00–17.00 WIB.$md$,
  'Kebijakan Pengembalian dan Penukaran',
  'Ketentuan tukar dan pengembalian dana Serravia: batas {{batas_hari}} hari sejak pesanan diterima, syarat barang, ongkir retur, dan lama refund.',
  '{"returnWindowDays":7,"acceptsDamaged":true,"acceptsNonDamaged":true,"acceptsExchange":true,"refundDays":3,"inspectionDays":2,"returnShippingFeeDamaged":"seller","returnShippingFeeChangeOfMind":"customer","returnMethod":"by_mail"}'::jsonb
FROM public.marketplace_connections mc
WHERE mc.provider = 'website'
ON CONFLICT (organization_id, slug) DO NOTHING;
