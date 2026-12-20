# PRD Tahap 7: Tampilan (Branding), SEO, Integrasi & Analitik serravia.id

> **Untuk agen AI (Antigravity):** dokumen ini adalah spesifikasi lengkap. Kerjakan berurutan sesuai bagian **9. Urutan pengerjaan**. Baca juga bagian **3. Aturan wajib** sebelum menulis kode. Jangan melakukan `git push`, deploy, atau menghapus file tanpa persetujuan pemilik.

- **Pemilik:** Steven (Serravia)
- **Versi:** 1.1, 20 Desember 2026 (revisi: tambah Analitik, Integrasi, widget chat, custom script)
- **Repo yang disentuh:**
  - `Serravia/` (toko, Next.js 16): **membaca** pengaturan
  - `tokol/` (admin, Next.js 16): **mengubah** pengaturan
  - Kedua repo memakai **satu database Supabase yang sama**.

---

## 1. Latar belakang

serravia.id adalah toko resmi brand Serravia. Produk, stok, dan pesanan dikelola dari Tokol (menu **Website Serravia**), yang saat ini punya tab **Produk di website**, **Lookbook**, dan **Pembayaran**.

Saat ini teks branding (announcement bar, hero beranda, footer, kontak, sosial media, halaman Tentang) dan SEO situs (judul default, deskripsi, gambar share) **masih ditulis langsung di kode Serravia**. Setiap perubahan butuh edit kode dan deploy ulang.

**Tujuan Tahap 7:**
1. Semua branding dan SEO bisa diubah dari Tokol tanpa menyentuh kode, dan langsung tampil di serravia.id.
2. Pemilik bisa **memahami perilaku pembeli** (dari mana datang, produk apa yang dilihat, di langkah mana mereka berhenti) untuk memperbaiki website, langsung dari Tokol.
3. Pemilik bisa memasang Google Analytics, Google Search Console, pixel iklan, widget chat, atau script lain **tanpa deploy ulang**.

## 2. Ruang lingkup

### Termasuk
1. Tab baru **Tampilan** di Tokol > Website Serravia (branding).
2. Tab baru **SEO** di Tokol > Website Serravia (SEO situs + audit SEO produk).
3. Tab baru **Integrasi**: Google Analytics 4, Google Search Console, Microsoft Clarity (heatmap + rekaman sesi), Meta Pixel, TikTok Pixel, widget chat, dan custom script.
4. Tab baru **Analitik**: dasbor perilaku pembeli dari data milik sendiri (first-party), yaitu funnel, produk, lookbook, sumber trafik, perangkat, dan checkout yang ditinggalkan.
5. Pelacakan event e-commerce di Serravia (lihat bagian 6B), dikirim ke database sendiri **dan** ke GA4/Pixel bila diaktifkan.
6. Banner persetujuan cookie sederhana (UU PDP).
7. Unggah gambar (hero, Tentang, gambar share) ke Supabase Storage dari Tokol.
8. Serravia membaca pengaturan dari database, dengan **nilai cadangan (fallback)** sama seperti teks yang sekarang di kode, sehingga situs tidak pernah rusak walau tabel kosong.
9. Data terstruktur `Organization` + `WebSite` (JSON-LD) di beranda.
10. Pembaruan otomatis serravia.id setiap kali disimpan dari Tokol.

### Tidak termasuk (jangan dikerjakan)
- Mengubah warna/font tema (tetap dari `globals.css`).
- Mengubah isian SEO per produk. Field `seo_title`/`seo_description` **sudah ada** di editor produk (`tokol/src/app/website/page.tsx`); tab SEO hanya **mengaudit** dan menautkan ke sana.
- Server-side Conversions API (Meta CAPI / GA4 Measurement Protocol): fase berikutnya.
- Rekaman sesi buatan sendiri (pakai Microsoft Clarity).
- Multi-bahasa.

## 3. Aturan wajib (konvensi kode yang sudah ada)

**Umum**
- Next.js **16.5** App Router dengan `cacheComponents: true`. React 19.2, Tailwind 4, zod 4 (`z.url()`, `z.email()`, `z.uuid()`), supabase-js 2.
- Semua teks UI dalam **Bahasa Indonesia**.
- Jalankan `npx tsc --noEmit` dan `npm run lint` di repo yang diubah, dan pastikan **0 error** sebelum selesai.
- **Jangan** memakai `window.confirm` / `alert`. Konfirmasi ditampilkan inline di UI (contoh: tombol "Ya, hapus" / "Tidak" di `tokol/src/app/website/lookbook/page.tsx`).

**Tokol**
- Route API dibungkus `adminRoute(...)`, respons memakai `ok(data, status?)`, dan body dibaca dengan `parseJson(request, schema)`. Error untuk pengguna memakai `throw new HttpError(status, pesan)`. Semua dari `@/lib/server/http`.
- Database diakses lewat `db()` dan `getOrgId()` dari `@/lib/server/supabase` (service role, server-only).
- Website di-refresh dengan `revalidateSerravia(paths)` dari `@/lib/server/storefront`.
- Notifikasi memakai `useDashboard().showToast(pesan)` dari `@/context/DashboardContext`.
- ESLint ketat:
  - `react-hooks/set-state-in-effect`: jangan memanggil `setState` langsung di badan `useEffect`. Panggil di callback promise (`fetch(...).then(apply, onFail)`).
  - `react-hooks/purity`: jangan memanggil `Date.now()` di badan komponen.
- Gaya UI mengikuti `tokol/src/app/website/lookbook/page.tsx` dan `pembayaran/page.tsx`: helper `api<T>()`, kartu `rounded-2xl border border-slate-200 bg-white`, aksen `blue-600`, input `inputCls`.

**Serravia**
- Data dibaca dengan `'use cache'` + `cacheTag(...)` + `cacheLife(...)`, contohnya `getCatalog()` di `src/lib/catalog.ts` (tag `CATALOG_TAG`).
- Klien Supabase publik (anon) dari `src/lib/supabase/public.ts`, klien service dari `src/lib/supabase/server.ts`.
- Gambar dari host luar dirender dengan `unoptimized={!canOptimize(src)}` (`src/lib/image-src.ts`). `next.config.ts` hanya mengizinkan Supabase Storage publik.
- `src/app/api/revalidate/route.ts` dipanggil Tokol dengan header `x-revalidate-secret`.

## 4. Model data

Buat migrasi baru **`supabase/migrations/005_serravia_settings.sql`** di repo Serravia, dan salin file yang sama ke `tokol/supabase/migrations/`. Migrasi harus **idempoten** (aman dijalankan ulang): pakai `IF NOT EXISTS`, `CREATE OR REPLACE`, dan `DROP POLICY IF EXISTS`.

### 4.1 Tabel `storefront_settings` (satu baris per organisasi)

```sql
CREATE TABLE IF NOT EXISTS public.storefront_settings (
  organization_id UUID PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  branding JSONB NOT NULL DEFAULT '{}'::jsonb,
  seo JSONB NOT NULL DEFAULT '{}'::jsonb,
  integrations JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT
);
ALTER TABLE public.storefront_settings ENABLE ROW LEVEL SECURITY;
```

- RLS untuk staf mengikuti pola migrasi 004: `organization_id = public.current_org_id()`.
- **Anon tidak boleh membaca tabel ini langsung.**

### 4.2 View publik `storefront_settings_public`

Kolom yang diekspos ke anon: `branding`, `seo`, dan `integrations` (semua isinya memang akan tampil di HTML publik; **jangan** simpan kunci rahasia di sini), untuk organisasi yang memiliki koneksi website. Ikuti cara `storefront_looks_public` (004) menentukan organisasi. `GRANT SELECT ... TO anon, authenticated`.

### 4.3 Bentuk JSON

Validasi dengan zod di **kedua** repo. Simpan skemanya di satu file per repo dengan isi identik:
- `tokol/src/lib/server/storefront-settings.ts`
- `Serravia/src/lib/site-settings.ts`

Semua field opsional. Field yang kosong memakai fallback.

```ts
branding = {
  announcement: { enabled: boolean, text: string /* ≤120 */, href?: string /* path "/..." atau https */ },
  hero: {
    eyebrow: string,      // ≤60, contoh "Koleksi Perdana · Chapter 01"
    title: string,        // ≤90
    subtitle: string,     // ≤220
    primaryCta: { label: string /* ≤30 */, href: string },
    secondaryCta?: { label: string, href: string },
    imageUrl: string,     // https Supabase Storage atau "/images/..."
    imageAlt: string,     // ≤140, wajib bila imageUrl diisi
    featuredProductSlug?: string // kartu produk kecil di atas foto hero; kosong = produk pertama
  },
  about: { eyebrow: string, title: string, paragraphs: string[] /* 1–4, masing-masing ≤500 */, imageUrl: string, imageAlt: string },
  footer: { tagline: string /* ≤160 */, legalLine: string /* ≤200, contoh "Dikelola oleh STEVEN FO · NIB 1912260024645" */ },
  contact: { email?: string, whatsapp?: string /* 628xxxxxxxx */, instagram?: string /* username tanpa @ */, tiktok?: string, address?: string }
}

seo = {
  siteTitle: string,          // ≤60, judul default beranda
  titleTemplate: string,      // harus mengandung "%s", contoh "%s | SERRAVIA"
  description: string,        // 70–160 karakter
  keywords?: string[],        // ≤10
  ogImageUrl: string,         // gambar share 1200×630
  noindex: boolean            // true = minta mesin pencari tidak mengindeks (pakai saat coming soon)
}

integrations = {
  ga4MeasurementId?: string,     // format ^G-[A-Z0-9]{6,12}$
  gscVerification?: string,      // isi atribut content meta google-site-verification, ^[A-Za-z0-9_-]{10,100}$
  clarityProjectId?: string,     // ^[a-z0-9]{8,12}$
  metaPixelId?: string,          // ^\d{10,20}$
  tiktokPixelId?: string,        // ^[A-Z0-9]{15,25}$
  consentRequired: boolean,      // default true: GA4/Clarity/Pixel/custom script baru dimuat setelah pengunjung menekan "Terima"
  chat: {
    provider: "none" | "whatsapp" | "tawkto" | "crisp",
    whatsappNumber?: string,     // 628xxxxxxxx; kosong = pakai branding.contact.whatsapp
    whatsappGreeting?: string,   // ≤200, pesan awal; boleh memakai {produk} dan {url}
    tawkPropertyId?: string, tawkWidgetId?: string, // ^[a-f0-9]{24}$ dan ^[a-z0-9]{6,12}$
    crispWebsiteId?: string,     // UUID
    position: "right" | "left",
    hideOn: string[]             // path yang tidak menampilkan widget, default ["/checkout"]
  },
  customScripts: Array<{         // maksimal 10
    id: string,                  // uuid
    name: string,                // ≤60, contoh "Hotjar"
    enabled: boolean,
    placement: "head" | "body",
    strategy: "afterInteractive" | "lazyOnload",
    src?: string,                // https saja
    inline?: string,             // ≤10.000 karakter, JavaScript murni TANPA tag <script>
    requiresConsent: boolean     // default true
  }>
}
```

Catatan: `src` dan `inline` tidak boleh kosong dua-duanya. Tolak `inline` yang mengandung `</script`.

**Fallback** (diambil dari kode yang sekarang, jangan diubah isinya):
- Announcement: "Chapter 01 · Bayar dengan QRIS atau transfer bank · Cek ongkir ke seluruh Indonesia" (`site-header.tsx`).
- Hero: teks dan gambar `/images/hero-editorial.webp` dari `src/app/page.tsx`.
- Tentang: teks dan gambar dari `src/app/tentang/page.tsx`.
- Footer dan kontak: dari `site-footer.tsx` (instagram `serravia.id`, tiktok `serravia.id`, email `concierge@serravia.id`).
- SEO: `title`, `description`, dan `openGraph` dari `src/app/layout.tsx`.

### 4.4 Tabel event analitik `storefront_events`

```sql
CREATE TABLE IF NOT EXISTS public.storefront_events (
  id BIGSERIAL PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  session_id UUID NOT NULL,          -- acak per tab/sesi, disimpan di sessionStorage, bukan identitas orang
  visitor_id UUID,                   -- acak, localStorage; hanya diisi bila pengunjung menyetujui cookie
  event TEXT NOT NULL CHECK (event IN ('page_view','view_item','add_to_cart','remove_from_cart','view_cart',
    'begin_checkout','add_shipping_info','place_order','payment_paid','look_view','look_open_panel',
    'look_add_all','try_on_start','chat_open','search')),
  path TEXT,
  product_id UUID, variant_id UUID, look_slug TEXT, order_number TEXT,
  value NUMERIC(14,2), quantity INTEGER,
  props JSONB NOT NULL DEFAULT '{}'::jsonb,   -- maks ~2 KB, mis. {"courier":"jne","province":"JAWA BARAT"}
  referrer_host TEXT, utm_source TEXT, utm_medium TEXT, utm_campaign TEXT,
  device TEXT CHECK (device IN ('mobile','tablet','desktop')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS storefront_events_org_time ON public.storefront_events (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS storefront_events_org_event_time ON public.storefront_events (organization_id, event, created_at DESC);
```

- RLS aktif. **Tidak ada akses anon.** Insert hanya lewat API Serravia (service role); baca hanya lewat fungsi agregat untuk Tokol.
- **Jangan menyimpan** IP, nama, email, telepon, atau alamat. Lokasi cukup provinsi tujuan pengiriman di `props`.
- Fungsi `storefront_analytics(p_from timestamptz, p_to timestamptz) RETURNS jsonb` (SECURITY DEFINER, `GRANT EXECUTE` hanya ke `service_role`) mengembalikan semua angka untuk dasbor (lihat 5.6). Pendapatan dan jumlah pesanan diambil dari tabel `orders` asli, bukan dari event.
- Fungsi `storefront_purge_events(p_days int default 180)` menghapus event yang lebih lama dari 180 hari. Dipanggil oleh cron yang sudah ada `/api/cron/expire-orders` (tambahkan pemanggilannya di sana, sekali per hari sudah cukup).
- Event `payment_paid` ditulis di database oleh `storefront_confirm_payment` (migrasi 003): ubah fungsi itu di migrasi 005 dengan `CREATE OR REPLACE` agar ikut insert event, dengan isi fungsi lain **tidak berubah**. Alternatifnya: ditulis oleh API Tokol setelah RPC sukses.

### 4.5 Storage

- Bucket publik **`storefront`**. Buat lewat migrasi dengan `insert into storage.buckets ... on conflict do nothing`, dan beri catatan cara membuatnya manual bila tidak bisa.
- Path file: `branding/<yyyy>/<uuid>.<ext>`.
- Upload hanya lewat API Tokol (service role). Tidak ada policy upload untuk anon.

## 5. Tokol: kebutuhan fungsional

### 5.1 Navigasi
Di `tokol/src/components/website/WebsiteTabs.tsx`, tambahkan empat tab sehingga urutannya menjadi: **Produk di website · Lookbook · Tampilan · SEO · Integrasi · Analitik · Pembayaran**.
- Tampilan: `/website/tampilan`
- SEO: `/website/seo`
- Integrasi: `/website/integrasi`
- Analitik: `/website/analitik`

Bila tab tidak muat di layar kecil, buat bar tab bisa digeser horizontal (`overflow-x-auto`).

### 5.2 API
| Method & path | Fungsi |
|---|---|
| `GET /api/v1/storefront/settings` | Kembalikan `{ branding, seo, integrations, defaults: { branding, seo, integrations }, updated_at }`. `defaults` dipakai UI sebagai placeholder. |
| `PUT /api/v1/storefront/settings/branding` | Validasi dan simpan `branding` (upsert baris org), lalu `revalidateSerravia(["/", "/tentang"])`. Kembalikan `{ revalidate }`. |
| `PUT /api/v1/storefront/settings/seo` | Validasi dan simpan `seo`, lalu `revalidateSerravia(["/"])`. Kembalikan `{ revalidate }`. |
| `POST /api/v1/storefront/uploads` | `multipart/form-data` dengan field `file`. Hanya menerima `image/webp`, `image/jpeg`, `image/png`, maksimal 5 MB; cek tipe dari magic bytes, bukan hanya MIME. Unggah ke bucket `storefront`, lalu kembalikan `{ url }` (URL publik). |
| `GET /api/v1/storefront/seo-audit` | Daftar produk yang tayang di website beserta masalah SEO-nya (lihat 5.4). |
| `PUT /api/v1/storefront/settings/integrations` | Validasi dan simpan `integrations`, lalu `revalidateSerravia(["/"])`. Kembalikan `{ revalidate }`. |
| `GET /api/v1/storefront/analytics?range=7d\|30d\|90d` atau `?from=&to=` | Panggil RPC `storefront_analytics`. Range maksimal 180 hari. |

Semua route memakai `adminRoute`. PUT **mengganti seluruh objek** (bukan patch), supaya isian yang dikosongkan benar-benar terhapus.

### 5.3 Halaman Tampilan (`/website/tampilan`)
Tata letak 2 kolom di desktop: **form di kiri**, **pratinjau di kanan** (sticky). Di mobile, pratinjau dipindah ke bawah form.

Bagian form, masing-masing sebagai kartu:
1. **Announcement bar**: toggle aktif, teks dengan penghitung karakter, tautan opsional.
2. **Hero beranda**: eyebrow, judul, subjudul, 2 tombol (label + tautan), gambar (tombol "Unggah" ke `/uploads`, atau tempel URL), alt text, dan dropdown produk unggulan (sumber: produk yang tayang).
3. **Halaman Tentang**: eyebrow, judul, paragraf (tambah/hapus, maksimal 4), gambar, dan alt.
4. **Kontak & sosial media**: email, WhatsApp, Instagram, TikTok, dan alamat. Untuk Instagram dan TikTok, tampilkan tautan hasilnya (`https://instagram.com/<user>`).
5. **Footer**: tagline dan baris legal.

Perilaku:
- Placeholder setiap input = nilai fallback (`defaults`), supaya terlihat apa yang tampil bila dikosongkan.
- Tombol **Simpan** di bar bawah yang sticky. Nonaktif bila tidak ada perubahan. Tampilkan "Perubahan belum disimpan" bila form berubah.
- Peringatan saat meninggalkan halaman dengan perubahan belum disimpan (`beforeunload`).
- Tombol **Kembalikan ke default** per bagian, dengan konfirmasi inline.
- Setelah simpan, tampilkan toast berisi pesan dari `revalidate.message`.
- **Pratinjau** adalah komponen React sederhana yang meniru announcement bar + hero Serravia: latar `#F7F5F0`, judul serif, tombol hitam membulat. Pratinjau diperbarui saat mengetik. Tidak perlu iframe.

### 5.4 Halaman SEO (`/website/seo`)
Kartu-kartu:
1. **SEO situs**: judul situs (penghitung 60), template judul (validasi wajib ada `%s`), deskripsi (penghitung 160, beri warna kuning bila <70 atau >160), kata kunci (input chip, maksimal 10).
2. **Pratinjau Google**: kotak meniru hasil pencarian (URL `serravia.id`, judul biru dipotong di 60 karakter, deskripsi abu dipotong di 160).
3. **Gambar share**: unggah atau tempel URL, dengan pratinjau kartu WhatsApp/Facebook rasio 1200×630. Peringatan bila rasio gambar jauh dari 1.91:1; baca dimensi dari `naturalWidth`/`naturalHeight` di browser.
4. **Google Search Console**: kotak info dengan tautan ke tab Integrasi, karena kode verifikasinya diisi di sana. Tampilkan status "Terverifikasi: kode terpasang" atau "Belum diisi".
5. **Indeks mesin pencari**: toggle `noindex`, dengan peringatan merah bila aktif.
6. **Audit SEO produk**: tabel produk yang tayang, kolom: Produk · Judul SEO · Deskripsi SEO · Gambar · Status. Masalah yang dideteksi:
   - judul SEO kosong (info: memakai nama produk)
   - judul >60 karakter
   - deskripsi kosong (info: memakai 155 karakter pertama cerita)
   - deskripsi <70 atau >160 karakter
   - produk tanpa gambar
   - slug duplikat atau slug mengandung huruf besar/spasi

   Setiap baris punya tombol **Perbaiki** yang membuka editor produk di `/website` untuk produk tersebut (cek cara editor produk dibuka di `website/page.tsx`; bila perlu, tambahkan dukungan query `?edit=<productId>`). Ringkasan di atas tabel: "X dari Y produk sudah lengkap".
7. **Otomatis (info saja, tanpa input)**: daftar yang sudah otomatis, yaitu sitemap (`/sitemap.xml`), robots.txt, data terstruktur Product per produk, Organization/WebSite di beranda, dan canonical URL. Tampilkan tautan ke `https://serravia.id/sitemap.xml`.

Tombol Simpan dan perilaku sama seperti 5.3.

### 5.5 Halaman Integrasi (`/website/integrasi`)
Kartu-kartu, masing-masing punya status **Aktif / Belum diisi**, tombol "Cara mendapatkan" (langkah singkat dalam panel lipat), dan tautan ke dasbor layanannya:
1. **Google Analytics 4**: Measurement ID (`G-XXXXXXX`). Cara: analytics.google.com > Admin > Data streams > Web.
2. **Google Search Console**: kode verifikasi. Cara: Search Console > Tambah properti > Awalan URL `https://serravia.id` > Tag HTML > salin isi `content`. Setelah terverifikasi, kirim `https://serravia.id/sitemap.xml` di menu Sitemaps.
3. **Microsoft Clarity** (gratis): Project ID. Dipakai untuk **heatmap dan rekaman sesi**, cara paling mudah melihat bagian mana yang membingungkan pembeli.
4. **Meta Pixel** dan **TikTok Pixel**: ID pixel, untuk iklan Instagram/Facebook/TikTok.
5. **Widget chat**: pilihan *Tidak ada / Tombol WhatsApp / Tawk.to / Crisp*, lalu field sesuai pilihan.
   - Untuk WhatsApp: nomor (placeholder dari Tampilan > Kontak), pesan pembuka dengan variabel `{produk}` dan `{url}`, posisi kiri/kanan, dan daftar halaman yang disembunyikan.
   - Tampilkan pratinjau kecil tombol chat.
6. **Persetujuan cookie**: toggle `consentRequired` (default aktif), dengan penjelasan: "Wajib untuk mematuhi UU PDP. Analitik internal Serravia tetap berjalan tanpa cookie."
7. **Custom script**: daftar script (tambah/hapus/urutkan, maks 10). Field: nama, aktif, posisi head/body, strategi muat, URL `src` **atau** kode inline (textarea monospace), dan perlu persetujuan.
   - Tampilkan **peringatan merah**: "Script dijalankan di setiap halaman dan bisa membaca isi halaman termasuk data checkout. Hanya pasang script dari layanan tepercaya."
   - Tombol "Nonaktifkan semua script" untuk keadaan darurat.

Validasi format ID dengan regex di 4.3 dan tampilkan pesan yang jelas per field. Tombol Simpan dan perilaku sama seperti 5.3.

### 5.6 Halaman Analitik (`/website/analitik`)
Tujuan: menjawab "apa yang perlu saya perbaiki di website?" dalam 1 layar. Pemilihan rentang: **7 hari · 30 hari · 90 hari**, plus perbandingan dengan periode sebelumnya (persen naik/turun).

1. **Ringkasan (kartu KPI)**: Pengunjung (sesi unik), Konversi (sesi dengan `place_order` ÷ sesi), Pesanan dibuat, Pesanan dibayar, Pendapatan dibayar (dari `orders`), Rata-rata nilai pesanan, dan Tingkat bayar (dibayar ÷ dibuat).
2. **Funnel belanja**: Lihat produk → Tambah ke keranjang → Mulai checkout → Isi ongkir → Buat pesanan → Bayar. Tampilkan batang horizontal dengan jumlah sesi dan persen turun antar langkah. Langkah dengan penurunan terbesar diberi label **"Perlu perhatian"**.
3. **Produk**: tabel per produk berisi dilihat, ditambah ke keranjang, dibeli (dari `orders`), dan konversi lihat→beli. Urutkan bisa diganti. Tandai **"Banyak dilihat, jarang dibeli"** (≥ median dilihat dan konversi < separuh rata-rata), karena biasanya masalahnya ada di foto, harga, atau ukuran.
4. **Lookbook**: per look, berapa kali dibuka, panel "Lengkapi look" dibuka, "Tambah semua" diklik, dan berapa pesanan yang mendapat diskon look (dari `storefront_order_details.discount_amount` > 0).
5. **Sumber pengunjung**: tabel `utm_source` / referrer (Instagram, TikTok, Google, langsung, lainnya) dengan sesi dan konversi.
6. **Perangkat**: mobile, tablet, dan desktop, dengan konversi masing-masing.
7. **Checkout ditinggalkan**: jumlah sesi `begin_checkout` tanpa `place_order`, plus 5 provinsi tujuan teratas dan kurir yang paling sering dipilih. Tambahkan juga **pesanan kedaluwarsa** (PENDING lalu EXPIRED) dari tabel `orders`, karena ini sinyal masalah pembayaran.
8. **Tren harian**: grafik garis sesi dan pesanan per hari. Pakai SVG sederhana atau library ringan yang sudah ada di Tokol; jangan menambah library chart besar bila Tokol sudah punya.
9. Tautan cepat ke GA4, Clarity, dan Search Console bila ID-nya terisi.

Bila belum ada data, tampilkan keadaan kosong: "Data muncul setelah website ramai dikunjungi. Pastikan serravia.id sudah live."

## 6. Serravia: kebutuhan fungsional

### 6.1 Loader `src/lib/site-settings.ts`
- `export const SETTINGS_TAG = "site-settings"`.
- `getSiteSettings()` memakai `'use cache'`, `cacheTag(SETTINGS_TAG)`, dan `cacheLife('hours')`. Fungsi ini membaca `storefront_settings_public` lewat klien publik, menjalankan `safeParse` per bagian, lalu **menggabungkan secara mendalam dengan DEFAULTS**: field kosong atau tidak valid memakai default. Fungsi ini tidak pernah melempar error; bila Supabase tidak diisi (mode contoh), kembalikan DEFAULTS.
- Ekspor juga `DEFAULT_SETTINGS`.

### 6.2 Pemakaian
| File | Perubahan |
|---|---|
| `src/app/layout.tsx` | Ganti `export const metadata` dengan `export async function generateMetadata()`: title `{ default: seo.siteTitle, template: seo.titleTemplate }`, description, keywords, `openGraph.images` = `ogImageUrl`, `twitter: { card: "summary_large_image" }`, `verification: { google }` bila ada, `robots: { index: !noindex, follow: !noindex }`, dan `alternates.canonical: "/"`. Pertahankan `metadataBase` dan `icons`. |
| `src/components/layout/site-header.tsx` | Announcement bar dari `branding.announcement`; sembunyikan bila `enabled=false`; bungkus dengan `Link` bila `href` ada. Header memakai komponen klien (keranjang): ambil data di server component induk lalu kirim sebagai props, atau pecah announcement menjadi server component terpisah yang dibungkus `Suspense`. Ikuti pola cacheComponents yang sudah ada. |
| `src/app/page.tsx` | Hero dari `branding.hero`; produk unggulan dari `featuredProductSlug`, fallback ke produk pertama. Tambahkan JSON-LD `Organization` (name SERRAVIA, url, logo `/brand/serravia-logo@2x.webp`, `sameAs` dari Instagram/TikTok, email) dan `WebSite`. Escape `<` seperti di `produk/[slug]/page.tsx`. |
| `src/app/tentang/page.tsx` | Konten dari `branding.about`, dengan `generateMetadata` memakai judul "Tentang". |
| `src/components/layout/site-footer.tsx` | Tagline, baris legal, dan tautan Ikuti dari `branding.footer` + `branding.contact`. Sembunyikan tautan yang kosong. Tahun hak cipta tetap 2026 atau dihitung di server. |
| `src/app/robots.ts` | Bila `seo.noindex` = true, `disallow: "/"`. |
| `src/app/layout.tsx` (tambahan) | Render `<ThirdPartyScripts>`, `<ChatWidget>`, `<ConsentBanner>`, dan `<PageViewTracker>`, masing-masing dibungkus `Suspense` sesuai pola cacheComponents. |
| `src/app/api/revalidate/route.ts` | Tambahkan `revalidateTag(SETTINGS_TAG, { expire: 0 })` di samping `CATALOG_TAG`. |
| `src/app/produk/[slug]/page.tsx` | Tambahkan `alternates.canonical` = `/produk/<slug>`. |

Gambar dari pengaturan dirender dengan `unoptimized={!canOptimize(url)}`.

## 6B. Serravia: pelacakan event, integrasi & chat

### 6B.1 Modul `src/lib/analytics/` (client)
- `track(event, data?)`:
  1. Kirim ke `/api/events` dengan `navigator.sendBeacon`, fallback ke `fetch(..., { keepalive: true })`. Event dikumpulkan dalam antrean dan dikirim tiap 2 detik, atau saat `visibilitychange` menjadi hidden.
  2. Bila GA4/Pixel aktif **dan** persetujuan sudah diberikan, panggil juga `gtag('event', ...)`, `fbq('track', ...)`, dan `ttq.track(...)` dengan pemetaan nama event standar (tabel di bawah).
- `session_id`: UUID acak di `sessionStorage`. `visitor_id`: UUID acak di `localStorage`, **hanya** dibuat setelah persetujuan.
- UTM (`utm_source`, `utm_medium`, `utm_campaign`) dan host referrer dibaca sekali saat sesi dimulai, lalu disimpan di `sessionStorage`.
- Abaikan pelacakan bila `navigator.doNotTrack === "1"` untuk event ke pihak ketiga. Event internal tetap dikirim karena anonim.

| Event internal | Dipicu di | GA4 | Meta | TikTok |
|---|---|---|---|---|
| `page_view` | setiap perpindahan route (komponen client di layout yang membaca `usePathname`) | otomatis oleh gtag | `PageView` | `page()` |
| `view_item` | halaman produk | `view_item` | `ViewContent` | `ViewContent` |
| `add_to_cart` | `cart-context.tsx` saat `add()` | `add_to_cart` | `AddToCart` | `AddToCart` |
| `remove_from_cart` | `cart-context.tsx` | `remove_from_cart` | n/a | n/a |
| `view_cart` | drawer dibuka / `/keranjang` | `view_cart` | n/a | n/a |
| `begin_checkout` | `/checkout` dibuka | `begin_checkout` | `InitiateCheckout` | `InitiateCheckout` |
| `add_shipping_info` | kurir dipilih (props: courier, province) | `add_shipping_info` | n/a | n/a |
| `place_order` | setelah `/api/checkout` sukses (sekali per nomor pesanan) | `purchase` (transaction_id = nomor pesanan) | `Purchase` | `CompletePayment` |
| `look_view` / `look_open_panel` / `look_add_all` | `look-runway.tsx` | event kustom | n/a | n/a |
| `try_on_start` | `/try-on` | event kustom | n/a | n/a |
| `chat_open` | klik widget chat | event kustom | `Contact` | `Contact` |

`value` selalu dalam rupiah (angka), dan `currency: "IDR"` untuk GA4/Pixel.

### 6B.2 API `POST /api/events`
- Body: array maksimal 20 event. Validasi zod: event harus termasuk enum, string dipotong, `props` ≤2 KB.
- Batas: `rateLimit` 120 event per menit per IP (`src/lib/rate-limit.ts`). Abaikan bot dengan regex user-agent sederhana (`bot|crawler|spider|headless`).
- `device` diturunkan dari user-agent di server. Organisasi dari `SERRAVIA_ORG_ID`, atau organisasi tunggal.
- Insert batch dengan service role. Selalu kembalikan `204`, juga saat gagal, agar tidak mengganggu pembeli.
- Respons tidak di-cache. Route ini sudah tercakup `disallow: /api/` di robots.

### 6B.3 Pemuatan script pihak ketiga
- Komponen server `src/components/integrations/third-party.tsx` di `layout.tsx` membaca `integrations` (via `getSiteSettings()`) lalu merender komponen client `<ThirdPartyScripts>`.
- Pakai `next/script`:
  - GA4: `https://www.googletagmanager.com/gtag/js?id=...` + init, dengan `send_page_view: true`.
  - Clarity, Meta Pixel, dan TikTok Pixel: snippet resmi masing-masing.
  - Custom script dimuat sesuai `placement`/`strategy`. Untuk `inline`, pakai `<Script id=... dangerouslySetInnerHTML>`.
- Bila `consentRequired`, script dengan persetujuan **tidak dimuat** sampai pengunjung menekan "Terima". Untuk GA4, pakai Consent Mode v2 (`gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',...})`, lalu `update` saat diterima).
- **Halaman `/pesanan/*` dan `/checkout`**: jangan memuat custom script dan Clarity (masking data pribadi), hanya GA4/Pixel untuk event konversi. Tambahkan atribut `data-clarity-mask="true"` pada form alamat bila Clarity aktif di halaman lain.
- **CSP:** Serravia belum memakai Content-Security-Policy. Jangan menambahkannya di tahap ini karena akan memblokir custom script.
- Ubah `gscVerification` menjadi `metadata.verification.google` di `generateMetadata` (bukan dari `seo`).

### 6B.4 Banner persetujuan cookie
- Bar kecil di bawah layar, satu kalimat, dengan tombol **Terima** dan **Tolak**, plus tautan ke `/kebijakan-privasi`. Hanya muncul bila `consentRequired` dan ada integrasi yang perlu persetujuan.
- Pilihan disimpan di `localStorage` (`serravia_consent` = `granted|denied` + tanggal), dan ditanyakan ulang setelah 180 hari.
- Gaya mengikuti tema Serravia (latar `ink`, teks `ivory`). Tidak boleh menutupi tombol checkout di mobile; beri `padding-bottom` pada body saat tampil.
- Perbarui teks `/kebijakan-privasi`: data yang dikumpulkan (event anonim, cookie pihak ketiga bila disetujui) dan masa simpan 180 hari.

### 6B.5 Widget chat
- Komponen client `src/components/integrations/chat-widget.tsx`:
  - **WhatsApp**: tombol bulat mengambang (ikon WhatsApp SVG lokal, warna `#25D366` atau `ink` sesuai tema), posisi dari pengaturan, `bottom` disesuaikan agar tidak menutupi bar "Tambah ke keranjang" di mobile. Klik membuka `https://wa.me/<nomor>?text=<pesan>`, dengan `{produk}` diganti nama produk bila sedang di halaman produk dan `{url}` diganti URL halaman. Picu `track('chat_open')`.
  - **Tawk.to / Crisp**: muat script resmi via `next/script` `lazyOnload`. Tidak perlu persetujuan cookie karena fungsional, tapi tetap ikut `hideOn`.
  - Sembunyikan di path yang ada di `hideOn` (default `/checkout`).
- Tidak dimuat sama sekali bila `provider = none`.

## 7. Kebutuhan non-fungsional
- **Keamanan:**
  - Service role hanya di server.
  - Validasi semua input dengan zod, dengan panjang maksimum seperti di 4.3.
  - URL tautan hanya boleh berupa path internal (`/...`) atau `https://`; tolak `javascript:` dan sejenisnya.
  - Upload dicek tipe dan ukurannya.
- **Performa:** pengaturan di-cache, sehingga beranda tetap prerender/PPR tanpa query tambahan per kunjungan.
- **Privasi:** patuhi UU PDP. Event internal anonim (tanpa IP/PII), script pihak ketiga menunggu persetujuan, dan data event dihapus otomatis setelah 180 hari.
- **Performa script:** semua script pihak ketiga memakai `afterInteractive`/`lazyOnload`, tidak ada yang memblokir render. Skor Lighthouse Performance beranda mobile tidak boleh turun lebih dari 5 poin dibanding sebelum Tahap 7 dengan GA4 + Clarity aktif.
- **Ketahanan:** data rusak atau tabel belum dibuat **tidak boleh** membuat serravia.id error, cukup pakai default. Tokol menampilkan pesan "Jalankan migrasi 005" bila tabel tidak ada (kode `42P01`/`PGRST205`, lihat pola `fail()` di `storefront-looks.ts`).
- **Aksesibilitas:** setiap input punya `<label>`; alt text gambar wajib diisi bila gambar diisi.

## 8. Kriteria penerimaan
1. Migrasi 005 bisa dijalankan dua kali di Supabase tanpa error.
2. Sebelum ada data, serravia.id tampil **persis sama** seperti sekarang.
3. Mengubah teks announcement di Tokol lalu menekan Simpan: teks baru tampil di serravia.id dalam ≤5 detik tanpa deploy ulang.
4. Mematikan announcement: bar hilang dari semua halaman.
5. Mengganti gambar hero lewat Unggah: gambar tersimpan di bucket `storefront` dan tampil di beranda.
6. Mengubah judul/deskripsi SEO: `<title>` dan `<meta name="description">` di beranda berubah, dan pratinjau Google di Tokol sesuai.
7. Mengisi kode verifikasi Google di tab Integrasi: `<meta name="google-site-verification">` muncul di `<head>`.
8. `noindex` aktif: `<meta name="robots" content="noindex, nofollow">` muncul dan robots.txt berisi `Disallow: /`.
9. Audit SEO menandai produk tanpa deskripsi SEO, dan tombol Perbaiki membuka editor produk tersebut.
10. Input `javascript:alert(1)` pada tautan tombol hero ditolak dengan pesan yang jelas.
11. Mengisi GA4 Measurement ID: setelah menekan "Terima" di banner, request ke `googletagmanager.com` muncul dan GA4 Realtime menampilkan kunjungan. Sebelum "Terima", tidak ada request ke Google/Meta/TikTok/Clarity.
12. Alur lihat produk → tambah ke keranjang → checkout → pilih kurir → buat pesanan menghasilkan 5 baris event berurutan di `storefront_events` dengan `session_id` yang sama, tanpa IP/nama/email/telepon.
13. Tab Analitik menampilkan funnel dari data uji di poin 12 dengan angka yang benar, dan pesanan yang ditandai lunas menambah "Pesanan dibayar" dan "Pendapatan".
14. Memilih widget WhatsApp: tombol tampil di semua halaman kecuali `/checkout`; di halaman produk, pesan pembuka berisi nama produk.
15. Menambah custom script inline `console.log("tes")`: muncul di console setelah persetujuan; "Nonaktifkan semua" menghilangkannya setelah simpan. Script yang mengandung `</script` ditolak.
16. `POST /api/events` dengan nama event tidak dikenal atau lebih dari 20 event ditolak (tetap 204, tidak ada yang tersimpan), dan lebih dari 120 event per menit dari satu IP dibatasi.
17. `tsc` dan `lint` lolos di kedua repo, dan `npm run build` sukses di kedua repo.

## 9. Urutan pengerjaan
1. **Migrasi 005** (tabel settings + events, view, RLS, grant, fungsi analitik, purge, update `storefront_confirm_payment`, bucket). Uji jalankan dua kali.
2. **Skema zod + DEFAULTS** di kedua repo (file identik).
3. **Serravia:** `site-settings.ts` lalu revalidate route, layout metadata, header, footer, beranda, Tentang, robots, canonical. Pastikan tampilan tidak berubah saat tabel kosong.
4. **Serravia pelacakan:** modul analytics, `/api/events`, pemasangan `track()` di titik-titik pada tabel 6B.1, banner persetujuan, script pihak ketiga, dan widget chat. Tambahkan purge ke cron.
5. **Tokol:** `storefront-settings.ts` (lib), lalu route API settings (branding/seo/integrations), uploads, seo-audit, dan analytics.
6. **Tokol UI:** WebsiteTabs, lalu halaman Tampilan (+ pratinjau), SEO (+ pratinjau Google, audit), Integrasi, dan Analitik.
7. Jalankan `tsc`, `lint`, dan `build` di kedua repo, lalu uji kriteria penerimaan secara lokal (Tokol port 3000, Serravia port 3001).
8. Perbarui `README.md` Serravia: tambahkan migrasi 005 ke urutan migrasi, penjelasan singkat tab Tampilan/SEO/Integrasi/Analitik, dan daftar event.

## 10. Catatan untuk pemilik
- Setelah migrasi 005 dijalankan dan kode di-deploy, isi tab SEO (judul, deskripsi, gambar share), lalu tab Integrasi (kode Google Search Console, GA4, Clarity). Lalu daftarkan `https://serravia.id/sitemap.xml` di Search Console.
- **Paket analitik yang disarankan (semuanya gratis):** tab Analitik Tokol untuk funnel dan penjualan sehari-hari, **Microsoft Clarity** untuk melihat rekaman dan heatmap (di mana pembeli bingung), **GA4** untuk sumber trafik detail dan iklan, dan **Search Console** untuk kata kunci Google.
- Saat beriklan, pakai link dengan UTM, misalnya `https://serravia.id/?utm_source=instagram&utm_medium=bio&utm_campaign=chapter01`, supaya sumbernya terbaca rapi di tab Analitik.
- Vercel Pro juga punya Web Analytics dan Speed Insights bawaan (aktifkan di dashboard Vercel). Ini opsional sebagai pembanding, tidak wajib.
- Selama masih coming soon, aktifkan **noindex**, lalu matikan saat launching.
- Siapkan gambar share 1200×630 px (logo + foto produk, latar terang). Format WebP/JPG, maksimal 300 KB.
