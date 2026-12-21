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
supabase/migrations/     002 → 008 (jalankan berurutan di Supabase Tokol)
public/brand/            logo & favicon WebP
public/coming-soon/      halaman coming soon (versi statis)
```

## Sinkron dengan Tokol

1. Jalankan di SQL Editor Supabase Tokol, berurutan:
   `002_serravia_storefront.sql`, `003_serravia_checkout.sql`, `004_serravia_looks.sql`, `005_serravia_settings.sql`, `006_serravia_mobile_events.sql`, `007_serravia_taxonomy.sql`, lalu `008_serravia_taxonomy_8b.sql`.
   (Semua migrasi bersifat idempoten dan aman dijalankan ulang.)
2. Isi `REVALIDATE_SECRET` di sini dan nilai yang sama di `SERRAVIA_REVALIDATE_SECRET` Tokol.
   Setiap simpan di Tokol > Website Serravia akan memperbarui katalog serravia.id.
3. (Opsional) Supabase → Database → Webhooks: tabel `products`, `product_variants`, `inventory`
   → POST `https://serravia.id/api/revalidate` dengan header `x-revalidate-secret: <REVALIDATE_SECRET>`.

## Checkout & pembayaran (Tahap 5)

- Alur: keranjang → `/checkout` (alamat, cek ongkir, kurir) → pesanan dibuat berstatus PENDING,
  stok direservasi → `/pesanan/<nomor>?t=<token>` menampilkan QRIS dinamis dengan nominal unik.
- QRIS dinamis dibuat dari QRIS statis toko (`QRIS_STATIC_PAYLOAD`): nominal ikut terisi di aplikasi
  pembeli, uang masuk langsung ke merchant QRIS Serravia, tanpa fee payment gateway.
- Admin mengecek mutasi QRIS, lalu menekan **Tandai lunas** di Tokol > Website Serravia > Pembayaran.
  Pesanan yang tidak dibayar sampai `PAYMENT_TTL_MINUTES` batal otomatis dan stok kembali.
- Ongkir: RajaOngkir (Komerce), tarif di-cache 24 jam di `shipping_rate_cache`, pencarian alamat di-cache 7 hari.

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
