# SERRAVIA.ID — Storefront

Toko online resmi Serravia. Next.js 16 (App Router, Cache Components) + Tailwind 4,
memakai **database Supabase yang sama dengan Tokol**.

## Menjalankan di komputer

```bash
npm install
copy .env.example .env.local   # lalu isi kunci Supabase dari .env.local Tokol
npm run dev                    # buka http://localhost:3000
```

Tanpa kunci Supabase, situs memakai **data contoh** (`src/lib/sample-catalog.ts`).

## Mode coming soon

`COMING_SOON=true` → semua halaman menampilkan `public/coming-soon/index.html`.
Untuk melihat toko: buka `/api/preview?token=<PREVIEW_TOKEN>` sekali (cookie 30 hari),
keluar dengan `/api/preview?off=1`. Form waitlist menyimpan email ke tabel `waitlist_subscribers`.

## Struktur

```
src/app/                 halaman: beranda, koleksi, produk/[slug], try-on, keranjang, akun, bantuan, ...
src/app/api/stock        stok live per varian (tidak di-cache)
src/app/api/revalidate   dipanggil webhook Supabase saat produk berubah di Tokol
src/app/api/waitlist     simpan email waitlist
src/app/api/preview      cookie pratinjau saat coming soon
src/components/          header, footer, keranjang, kartu & rel produk
src/lib/catalog.ts       baca view storefront_catalog (cache tag "catalog")
src/proxy.ts             mode coming soon
supabase/migrations/     002 → 011 (urutan lengkap: lihat "Urutan migrasi Supabase")
public/brand/            logo & favicon WebP
public/coming-soon/      halaman coming soon (versi statis)
```

## Sinkron dengan Tokol

1. Jalankan migrasi 002 sampai 011 di SQL Editor Supabase Tokol, mengikuti urutan lengkap di
   [Urutan migrasi Supabase](#urutan-migrasi-supabase) (termasuk 001 dan 005a dari repo Tokol).
2. Isi `REVALIDATE_SECRET` di sini dan nilai yang sama di `SERRAVIA_REVALIDATE_SECRET` Tokol.
   Setiap simpan di Tokol > Website Serravia akan memperbarui katalog serravia.id.
3. (Opsional) Supabase → Database → Webhooks: tabel `products`, `product_variants`, `inventory`
   → POST `https://serravia.id/api/revalidate` dengan header `x-revalidate-secret: <REVALIDATE_SECRET>`.

## Urutan migrasi Supabase

Tokol dan Serravia memakai **satu project Supabase yang sama**. Jalankan `supabase/schema.sql` (repo Tokol)
lebih dulu, lalu file di bawah ini **berurutan** di Supabase Dashboard → SQL Editor:

1. `001_tiktok_integration.sql` *(khusus Tokol)* — data awal organisasi & gudang utama serta tabel integrasi TikTok Shop / Tokopedia.
2. `002_serravia_storefront.sql` — channel website Serravia, konten toko, pelanggan, keranjang, try-on, dan view `storefront_catalog` untuk pengunjung.
3. `003_serravia_checkout.sql` — checkout, QRIS manual dengan nominal unik, konfirmasi pembayaran, dan pembatalan otomatis pesanan yang kedaluwarsa.
4. `004_serravia_looks.sql` — lookbook "Try the Look": look, titik busana di foto, dan diskon bundel.
5. `005_serravia_settings.sql` — pengaturan branding, SEO & integrasi, event analitik first-party, dan bucket storage `storefront`.
6. `005a_fix_storefront_analytics.sql` *(khusus Tokol)* — perbaikan fungsi `storefront_analytics` (error `qty_bought`, pesanan DELIVERED dihitung lunas).
7. `006_serravia_mobile_events.sql` — event analitik mobile: wishlist, filter, dan menu kategori.
8. `007_serravia_taxonomy.sql` — taksonomi website: kategori, kamus warna, dan urutan ukuran.
9. `008_serravia_taxonomy_8b.sql` — material, perluasan koleksi, navigasi, fungsi atomik kategori/produk, dan trigger `updated_at`.
10. `008a_fix_collections_kind_default.sql` — samakan default `storefront_collections.kind` menjadi `'manual'` setelah 008.
11. `009_serravia_promotions.sql` — harga coret, diskon terjadwal per produk, dan gratis ongkir dengan minimum belanja (`storefront_settings.promotions`).
12. `010_serravia_pages.sql` — halaman konten website (`storefront_pages`), dimulai dari Kebijakan Pengembalian yang diatur di Tokol > Website Serravia > Halaman.
13. `010a_revoke_view_writes.sql` — keamanan: cabut izin tulis anon/authenticated dari semua view publik (izin baca tetap).
14. `011_order_fulfillment.sql` — tombol Kemas, Tandai dikirim, dan Selesaikan di Tokol: status, resi, dan potong stok dalam satu transaksi.

Catatan:

- File bertanda *khusus Tokol* hanya ada di repo Tokol (`tokol/supabase/migrations`). File 002 sampai 011 **identik** di repo Tokol dan Serravia; cukup dijalankan sekali.
- Semua migrasi idempoten dan aman dijalankan ulang.
- Migrasi yang sudah dijalankan **jangan diubah**. Perbaikan selalu dibuat sebagai file baru dengan sufiks huruf setelah nomornya (contoh: `008a_...`, berikutnya `008b_...`), lalu salin file yang sama ke kedua repo bila menyangkut Serravia.

## Checkout & pembayaran (Tahap 5)

- Alur: keranjang → `/checkout` (alamat, cek ongkir, kurir) → pesanan dibuat berstatus PENDING,
  stok direservasi → `/pesanan/<nomor>?t=<token>` menampilkan QRIS dinamis dengan nominal unik.
- QRIS dinamis dibuat dari QRIS statis toko (`QRIS_STATIC_PAYLOAD`): nominal ikut terisi di aplikasi
  pembeli, uang masuk langsung ke merchant QRIS Serravia, tanpa fee payment gateway.
- Admin mengecek mutasi QRIS, lalu menekan **Tandai lunas** di Tokol > Website Serravia > Pembayaran.
  Pesanan yang tidak dibayar sampai `PAYMENT_TTL_MINUTES` batal otomatis dan stok kembali.
- Ongkir: RajaOngkir (Komerce), tarif di-cache 24 jam di `shipping_rate_cache`, pencarian alamat di-cache 7 hari.

## Notifikasi pesanan ke Telegram

1. Di Telegram, buka @BotFather, kirim `/newbot`, lalu salin tokennya ke `TELEGRAM_BOT_TOKEN` di `.env.local`.
2. Buka bot baru itu dan tekan **Start**, lalu jalankan `npm run telegram:tes`. Salin chat ID yang muncul ke `TELEGRAM_CHAT_ID`.
3. Jalankan `npm run telegram:tes` sekali lagi: pesan tes harus masuk ke Telegram.
4. Isi variabel yang sama di Vercel (proyek Serravia, Production), tambah `TOKOL_ADMIN_URL`, lalu redeploy.

Notifikasi dikirim saat pesanan dibuat (belum tentu sudah dibayar). Bila Telegram gangguan, checkout tetap
berhasil dan kegagalannya tercatat di log server dengan awalan `[telegram]`.

## Lookbook "Coba Look-nya" (Tahap 6a)

- Look diatur di Tokol > Website Serravia > Lookbook: foto model, titik busana (klik di foto), diskon bundel.
- Tampil sebagai runway di beranda dan di `/lookbook`. Panel **Lengkapi look** menambah semua busana sekaligus.
- Diskon bundel: X% dari satu set lengkap busana look, dihitung ulang di server saat checkout
  (`storefront_bundle_discount`). Bila satu keranjang cocok dengan beberapa look, diskon terbesar dipakai lebih dulu.
- Foto look paling cepat bila diunggah ke Supabase Storage (publik); URL dari host lain tetap tampil tanpa optimasi.

## Tampilan, SEO, Integrasi & Analitik (Tahap 7)

- **Tampilan** (Tokol > Website Serravia > Tampilan): atur announcement bar, hero beranda, halaman Tentang, kontak/sosial media, footer, dan **Navigasi** (slot 3 bottom nav mobile, panel menu hamburger, serta tautan header desktop) dengan fallback otomatis ke nilai default. Gambar diunggah ke bucket publik `storefront`.
- **SEO** (Tokol > Website Serravia > SEO): judul/template halaman, deskripsi, kata kunci, gambar share (OG), toggle `noindex`, serta audit SEO produk.
- **Integrasi** (Tokol > Website Serravia > Integrasi): GA4, Google Search Console, Microsoft Clarity, Meta Pixel, TikTok Pixel, widget chat (WhatsApp/Tawk.to/Crisp), banner persetujuan cookie (UU PDP), dan custom script.
- **Analitik** (Tokol > Website Serravia > Analitik): dasbor first-party (`storefront_events` + `orders`, retensi 180 hari) berisi KPI, funnel belanja, performa produk & lookbook, sumber trafik, perangkat, checkout ditinggalkan, dan tren harian (WIB).
- **Event yang dilacak:** `page_view`, `view_item`, `add_to_cart`, `remove_from_cart`, `view_cart`, `begin_checkout`, `add_shipping_info`, `place_order`, `payment_paid`, `look_view`, `look_open_panel`, `look_add_all`, `try_on_start`, `chat_open`.

## Kategori, Material, Koleksi, Warna & Ukuran (Tahap 8)

- **Kategori** (Tokol > Website Serravia > Kategori): atur kategori website (`/kategori/[slug]`), foto menu bergambar, urutan, dan produk per kategori.
- **Material**: atur jenis material, foto tekstur, perawatan default, serta pencocokan otomatis ke produk.
- **Koleksi**: atur koleksi kurasi manual atau otomatis (Baru datang, Sedang diskon, Terlaris setelah ≥ 30 pesanan dibayar) untuk rel beranda dan halaman `/koleksi/[slug]`.
- **Warna & Ukuran**: kamus warna (hex + kelompok) dan urutan ukuran varian.

## Tahap berikutnya

- Tahap 6b: Outfit Builder + AI try-on (fal.ai FASHN)
- Peluncuran produksi: domain `serravia.id`, matikan `COMING_SOON`, matikan `noindex` di Tokol > SEO
