# PRD Tahap 8: Pengaturan Kategori, Koleksi, Filter & Menu serravia.id (di Tokol)

> **Untuk agen AI (Antigravity):** kerjakan berurutan sesuai **bagian 10. Urutan pengerjaan**. Ikuti **bagian 3. Aturan wajib** dari `docs/PRD-tahap7-seo-branding.md` (konvensi Tokol/Serravia, lint ketat, tanpa `window.confirm`). Jangan `git push`, deploy, atau menghapus file tanpa persetujuan pemilik. Jangan mengubah data produk yang sudah ada selain yang disebut di sini.

- **Pemilik:** Steven (Serravia)
- **Versi:** 1.0, 21 Desember 2026
- **Repo:**
  - `tokol/` = admin, menulis pengaturan
  - `Serravia/` = toko, membaca pengaturan
  - Keduanya memakai satu database Supabase.
- **Referensi visual:**
  - `docs/mockup-mobile-serravia.png` (tampilan toko)
  - `docs/mockup-tokol-kategori.png` (tampilan admin, dibuat bersama dokumen ini)

---

## 1. Masalah saat ini (dari tampilan terbaru)

1. **Chip kategori di /koleksi berbahasa campur dan tidak terkontrol.** Contohnya: "Aksesori · Bottoms · Outerwear". Chip diambil langsung dari `products.category` (kategori internal Tokol / gudang) di `src/components/product/product-grid.tsx`. Akibatnya:
   - Nama tidak bisa diatur.
   - Urutan acak.
   - Tidak ada foto untuk menu kategori bergambar.
   - Satu produk hanya bisa masuk satu kategori.
2. **Filter warna** memakai teks varian (`Warna: Sand`) tanpa kode warna yang pasti. Bulatan warna menebak atau kosong.
3. **Urutan ukuran** tidak terjamin (S, M, L bisa keluar sebagai L, M, S).
4. **Material** masih teks bebas di `storefront_products.material` ("Linen 100%", "Wol campuran"), jadi belum bisa dipakai untuk "Belanja per material".
5. Belum ada **koleksi kurasi** ("Baru datang", "Chapter 01", "Best seller") yang bisa diatur dari Tokol.
6. Isi menu (panel hamburger dan bottom nav) masih ditulis di kode.
7. Announcement bar terpotong menjadi 2 baris di mobile. Ini bukan bagian Tahap 8, tapi lihat catatan 9.4.

## 2. Tujuan

Pemilik bisa mengatur **dari Tokol, tanpa deploy ulang**:
- kategori website: nama, foto, urutan, tampil/sembunyi, dan produk di dalamnya
- koleksi kurasi
- material
- kode warna
- urutan ukuran
- isi menu navigasi

## 3. Ruang lingkup

**Termasuk:**
- Tab baru **Kategori & Menu** di Tokol > Website Serravia, dengan 5 sub-bagian: Kategori, Koleksi, Material, Warna & Ukuran, Navigasi.
- Penambahan bagian "Kategori website" di editor produk website (`Atur`).
- Halaman kategori di Serravia: `/kategori/[slug]`, dengan SEO sendiri.
- Serravia membaca semua pengaturan di atas, dengan fallback otomatis bila belum diatur.

**Tidak termasuk:**
- Kategori marketplace (TikTok `category_id`), yang tetap di alur publish TikTok. **Jangan dicampur.**
- `products.category` milik Tokol tidak diubah, karena tetap dipakai untuk laporan internal.
- Sub-kategori bertingkat. Struktur cukup **satu tingkat**; lihat kritik 11.2.

## 4. Model data: `supabase/migrations/006_serravia_taxonomy.sql`

Salin file yang sama ke `tokol/supabase/migrations/`. Migrasi harus **idempoten**. Semua tabel memakai RLS staf seperti migrasi 004, dan view publik di-GRANT ke anon.

```sql
-- 4.1 Kategori website (satu tingkat)
CREATE TABLE IF NOT EXISTS public.storefront_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  slug TEXT NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 40),
  description TEXT CHECK (char_length(description) <= 300),
  image_url TEXT,                 -- foto flat-lay 1:1 untuk menu kategori bergambar
  banner_url TEXT,                -- opsional, foto lebar di atas halaman kategori
  position INTEGER NOT NULL DEFAULT 0,
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  show_in_menu BOOLEAN NOT NULL DEFAULT TRUE,
  seo_title TEXT, seo_description TEXT,
  source_category TEXT,           -- nilai products.category yang dipetakan otomatis (lihat 4.6)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, slug)
);

-- 4.2 Produk <-> kategori (banyak ke banyak, satu kategori utama)
CREATE TABLE IF NOT EXISTS public.storefront_product_categories (
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.storefront_categories(id) ON DELETE CASCADE,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  position INTEGER NOT NULL DEFAULT 0,      -- urutan produk di dalam kategori
  PRIMARY KEY (product_id, category_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS spc_one_primary ON public.storefront_product_categories (product_id) WHERE is_primary;

-- 4.3 Koleksi kurasi
CREATE TABLE IF NOT EXISTS public.storefront_collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  slug TEXT NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title TEXT NOT NULL, subtitle TEXT, image_url TEXT,
  kind TEXT NOT NULL DEFAULT 'manual' CHECK (kind IN ('manual','new_arrivals','best_sellers','on_sale')),
  rule JSONB NOT NULL DEFAULT '{}'::jsonb,   -- new_arrivals: {"days":30}; best_sellers: {"days":60,"limit":8}
  position INTEGER NOT NULL DEFAULT 0,
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  show_on_home BOOLEAN NOT NULL DEFAULT FALSE,  -- tampil sebagai rel di beranda
  starts_at TIMESTAMPTZ, ends_at TIMESTAMPTZ,  -- opsional, untuk kampanye
  seo_title TEXT, seo_description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, slug)
);
CREATE TABLE IF NOT EXISTS public.storefront_collection_products (
  collection_id UUID NOT NULL REFERENCES public.storefront_collections(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (collection_id, product_id)
);

-- 4.4 Material
CREATE TABLE IF NOT EXISTS public.storefront_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  slug TEXT NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name TEXT NOT NULL,                       -- "Linen"
  description TEXT,                         -- cerita singkat material (≤300)
  care TEXT,                                -- petunjuk perawatan default
  image_url TEXT,                           -- foto tekstur
  position INTEGER NOT NULL DEFAULT 0, is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (organization_id, slug)
);
ALTER TABLE public.storefront_products ADD COLUMN IF NOT EXISTS material_id UUID REFERENCES public.storefront_materials(id) ON DELETE SET NULL;
-- kolom teks storefront_products.material TETAP ada untuk komposisi detail ("Linen 100%")

-- 4.5 Warna & ukuran (kamus tampilan, dicocokkan dengan nilai atribut varian)
CREATE TABLE IF NOT EXISTS public.storefront_color_swatches (
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  value TEXT NOT NULL,                      -- persis seperti attributes->>'Warna', mis. "Sand"
  label TEXT,                               -- nama tampil opsional, mis. "Pasir"
  hex TEXT NOT NULL CHECK (hex ~ '^#[0-9A-Fa-f]{6}$'),
  family TEXT,                              -- kelompok filter: "Netral", "Cokelat", "Hitam", ...
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (organization_id, value)
);
CREATE TABLE IF NOT EXISTS public.storefront_size_order (
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  value TEXT NOT NULL,                      -- "S", "M", "L", "XL", "All Size"
  position INTEGER NOT NULL,
  PRIMARY KEY (organization_id, value)
);
```

**4.6 Seed otomatis** (di migrasi, `ON CONFLICT DO NOTHING`):
- **Kategori** dibuat dari nilai unik `products.category` milik produk yang tayang, dengan peta nama Indonesia:
  - `Outerwear` → `Luaran` (slug `luaran`)
  - `Tops` → `Atasan`
  - `Bottoms` → `Bawahan`
  - `Dresses` → `Dress`
  - `Aksesori`/`Accessories` → `Aksesori`
  - nilai lain → nama apa adanya
  - Isi `source_category`, lalu hubungkan produknya sebagai kategori utama.
- **Ukuran:** `XS, S, M, L, XL, XXL, All Size` dengan posisi 1–7.
- **Warna:** tidak di-seed. Nilai warna yang belum punya hex akan muncul sebagai "Perlu diisi" di Tokol.

**4.7 View publik** (anon, hanya organisasi website, pola seperti `storefront_looks_public`):
- `storefront_categories_public`: kategori yang `is_visible`, plus `product_count` (produk tayang) dan `image_url`. Bila `image_url` kosong, pakai gambar pertama produk utama.
- `storefront_collections_public`: koleksi yang `is_visible` dan dalam rentang `starts_at`/`ends_at`, plus `product_slugs` (array berurutan). Untuk `kind` otomatis, isinya dihitung di view atau fungsi:
  - `new_arrivals` = `published_at` ≥ now − days
  - `best_sellers` = jumlah qty dari pesanan berstatus dibayar (PAID, PACKED, SHIPPED, DELIVERED, COMPLETED) dalam `days`
  - `on_sale` = `compare_at_price` > harga
- `storefront_taxonomy_public`: satu baris jsonb berisi `materials`, `colors`, `sizes` untuk filter.
- **`storefront_catalog`**: tambahkan kolom **di urutan paling akhir** (aturan `CREATE OR REPLACE VIEW`), yaitu `category_slugs TEXT[]`, `primary_category_slug TEXT`, dan `material_slug TEXT`. Jangan mengubah urutan kolom lama.

**4.8 Navigasi** disimpan di `storefront_settings` (dari Tahap 7) sebagai kolom baru `navigation JSONB NOT NULL DEFAULT '{}'`, lalu tambahkan ke `storefront_settings_public`.

```ts
navigation = {
  bottomNav: { slot3: "lookbook" | "wishlist" | "try_on" },  // slot 1,2,4,5 tetap: Beranda, Koleksi, Tas, Akun
  menu: {
    showCategoryGrid: boolean,      // default true
    showMaterials: boolean,         // default true
    links: Array<{ label: string /*≤30*/, href: string /* "/..." atau https */ }>  // maks 6, default: Lookbook, AI Fitting Room, Bantuan & panduan ukuran
  },
  headerDesktop: Array<{ label: string, href: string }>      // maks 5, default: Koleksi, AI Fitting Room, Lookbook, Tentang
}
```

## 5. Tokol: API

Semua route memakai `adminRoute`, validasi zod, lalu `revalidateSerravia(["/", "/koleksi", "/lookbook"])` setelah menulis. Tambahkan juga path `/kategori/<slug>` yang terdampak.

| Method & path | Fungsi |
|---|---|
| `GET /api/v1/storefront/taxonomy` | Semua kategori (+jumlah produk), koleksi, material, warna (+ **nilai warna yang ditemukan di varian tapi belum punya hex**), ukuran (+ ukuran yang ditemukan tapi belum diurutkan), navigasi, dan daftar produk tayang ringkas (id, nama, sku, gambar, kategori). |
| `POST /api/v1/storefront/categories` · `PUT/DELETE .../categories/{id}` | CRUD kategori. **Hapus** ditolak dengan 409 bila masih ada produk yang kategori utamanya ini, dan pesan mengarahkan untuk memindahkan produk dulu. |
| `PUT /api/v1/storefront/categories/order` | Body `{ ids: string[] }`, menyimpan urutan. |
| `PUT /api/v1/storefront/categories/{id}/products` | Body `{ products: [{ product_id, is_primary, position }] }`, mengganti isi kategori. |
| `POST/PUT/DELETE /api/v1/storefront/collections[/{id}]` · `PUT .../collections/{id}/products` | CRUD koleksi dan isinya (hanya `kind = manual`). |
| `POST/PUT/DELETE /api/v1/storefront/materials[/{id}]` | CRUD material. |
| `PUT /api/v1/storefront/swatches` | Body `[{ value, label?, hex, family?, position }]`, mengganti seluruh daftar. |
| `PUT /api/v1/storefront/sizes` | Body `{ values: string[] }`, sesuai urutan. |
| `PUT /api/v1/storefront/settings/navigation` | Simpan `navigation`. |
| `PUT /api/v1/storefront/products/{productId}` (sudah ada) | Diperluas: `category_ids`, `primary_category_id`, `material_id`, `collection_ids`. |

Perubahan slug kategori atau koleksi: tampilkan peringatan "Tautan lama akan mati". Opsional P2: simpan slug lama di `storefront_redirects(old_path, new_path)` dan buat Serravia mengalihkan dengan 308.

## 6. Tokol: UI tab **Kategori & Menu** (`/website/kategori`)

Tambahkan di `WebsiteTabs` setelah "Lookbook". Halaman memakai **sub-navigasi kiri** di desktop dan **segmented control** di mobile: **Kategori · Koleksi · Material · Warna & Ukuran · Navigasi**. Lihat `docs/mockup-tokol-kategori.png`.

### 6.1 Kategori
- **Daftar kiri:** kartu baris berisi gagang drag (urutkan), thumbnail 1:1, nama, slug, jumlah produk, toggle **Tampil**, ikon **Di menu**, dan tombol **Atur**. Drag-and-drop pakai pointer events native atau library kecil yang sudah ada; bila tidak ada, sediakan tombol ↑ ↓.
- **Banner info di atas** bila ada produk tayang tanpa kategori: "3 produk belum punya kategori website", dengan tombol **Tetapkan**.
- **Panel kanan (editor):**
  - Nama (slug otomatis, bisa diubah), deskripsi, foto menu (unggah ke `/api/v1/storefront/uploads` dari Tahap 7), dengan **pratinjau ubin menu 1:1** persis seperti di mobile.
  - Banner opsional.
  - SEO (judul ≤60, deskripsi ≤160, dengan penghitung).
  - **Produk di kategori ini:** daftar produk yang bisa diurutkan, tombol "Tambah produk" (dialog cari + centang), dan badge **Utama** pada produk yang kategori utamanya ini.
- Tombol **Buat dari kategori Tokol**: membuat kategori untuk setiap `products.category` yang belum dipetakan (sama dengan seed 4.6), aman diulang.
- Hapus memakai konfirmasi inline. Bila ditolak 409, tampilkan daftar produk yang harus dipindah.

### 6.2 Koleksi
- **Daftar:** judul, jenis (Manual / Baru datang / Terlaris / Sedang diskon), jumlah produk, toggle **Tampil di beranda**, periode tayang.
- **Editor:** judul, subjudul, foto, jenis.
  - Jenis **Manual**: pilih dan urutkan produk.
  - Jenis **otomatis**: atur aturan ("produk tayang ≤ 30 hari") dan tampilkan pratinjau produk yang akan masuk.
- Rel beranda mengikuti urutan koleksi yang `show_on_home`.

### 6.3 Material
- Daftar dengan foto tekstur, nama, jumlah produk.
- Editor: nama, slug, deskripsi, petunjuk perawatan default, dan foto.
- Tombol **Cocokkan otomatis**: menyarankan `material_id` untuk produk berdasarkan kata pada `storefront_products.material` (mis. teks mengandung "linen" → Linen). Hasilnya ditampilkan sebagai daftar usulan yang bisa dicentang, **tidak** langsung disimpan.

### 6.4 Warna & Ukuran
- **Warna:**
  - Tabel semua nilai `Warna` yang dipakai varian, dengan kolom bulatan pratinjau, nilai asli, label tampil, input hex (color picker + teks), kelompok, dan jumlah varian.
  - Baris tanpa hex diberi badge kuning **Perlu diisi**, dan diurutkan paling atas.
  - Nilai yang mirip ("Sand" dan "sand ") ditandai **kemungkinan duplikat**. Hanya ditandai; nilai varian tidak diubah dari sini.
- **Ukuran:** daftar chip yang bisa diurutkan (drag / ↑ ↓). Ukuran baru dari varian muncul di bagian "Belum diurutkan".

### 6.5 Navigasi
- **Bottom nav (mobile):** pratinjau 5 slot. Slot 3 bisa dipilih: Lookbook / Wishlist / AI Fitting Room. Slot lain dikunci, dengan keterangan alasannya.
- **Menu (hamburger):** toggle grid kategori dan material, plus daftar tautan (tambah/hapus/urutkan, maksimal 6).
- **Header desktop:** daftar tautan (maksimal 5).
- **Pratinjau mobile** di sisi kanan, yang menampilkan panel menu sesuai pengaturan.

### 6.6 Editor produk (`/website`, tombol **Atur**)
Tambahkan kartu **Kategori & koleksi**:
- multi-pilih kategori website, dengan radio untuk **utama** (wajib bila produk tayang)
- pilih material
- centang koleksi manual

Jika produk akan ditayangkan tanpa kategori, tampilkan peringatan (bukan blokir).

## 7. Serravia: perubahan

| Bagian | Perubahan |
|---|---|
| `src/lib/taxonomy.ts` (baru) | `getTaxonomy()` dengan `'use cache'`, `cacheTag("taxonomy")`, `cacheLife('hours')`. Membaca 3 view publik + navigasi. **Fallback:** bila tabel kosong atau belum ada, turunkan kategori dari `product.category` dengan peta nama Indonesia (4.6), ukuran dengan urutan default, dan warna dari peta hex bawaan kecil (Hitam, Putih, Ivory, Sand, Espresso, Navy, Abu); nilai lain tanpa bulatan. |
| `api/revalidate` | Tambahkan `revalidateTag("taxonomy", { expire: 0 })`. |
| `/koleksi` | Chip dari kategori (urutan + nama Indonesia), filter `?kategori=slug`. Filter warna memakai hex + kelompok, filter ukuran sesuai urutan, filter material. Jumlah hasil. |
| `/kategori/[slug]` (baru) | Halaman kategori: banner opsional, judul, deskripsi, grid produk (urutan dari `position`), dan filter yang sama. `generateMetadata` dari SEO kategori, `generateStaticParams` dari kategori tampil, dan `notFound()` untuk kategori tersembunyi. Masukkan ke `sitemap.ts`. |
| `/koleksi/[slug]` atau `/c/[slug]` (baru) | Halaman koleksi kurasi. Pilih **`/koleksi/[slug]`** dan pastikan tidak bentrok dengan filter query di `/koleksi`. |
| Menu kategori bergambar | Ubin dari `storefront_categories_public` (hanya `show_in_menu` dan `product_count > 0`), plus "Belanja per material" dari material tampil. |
| Bottom nav | Slot 3 sesuai `navigation.bottomNav.slot3`. |
| Beranda | Rel koleksi `show_on_home` (maksimal 3 rel, masing-masing maksimal 8 produk). |
| Kartu produk | Bulatan warna memakai hex dari kamus, dengan urutan sesuai `position`. |
| Halaman produk | Breadcrumb `Beranda / {kategori utama} / {produk}` dengan JSON-LD `BreadcrumbList`, dan tautan "Lihat semua {material}". |

## 8. Kriteria penerimaan
1. Migrasi 006 bisa dijalankan 2× tanpa error. Setelah dijalankan, chip /koleksi tampil **"Semua · Luaran · Bawahan · Aksesori"** (bukan Outerwear/Bottoms), tanpa perlu mengatur apa pun.
2. Mengubah urutan kategori di Tokol langsung mengubah urutan chip dan ubin menu dalam ≤ 5 detik.
3. Menyembunyikan kategori menghilangkannya dari chip, menu, dan sitemap, dan `/kategori/<slug>` menjadi 404.
4. Satu produk di 2 kategori muncul di keduanya. Breadcrumb memakai kategori utama.
5. Menghapus kategori yang masih menjadi kategori utama produk ditolak dengan pesan berisi nama produknya.
6. Mengisi hex "Sand" = `#D9C9AD` mengubah bulatan di kartu dan filter. Warna yang belum diisi muncul di atas dengan badge "Perlu diisi".
7. Urutan ukuran S → M → L → XL berlaku di filter dan di pilihan varian halaman produk.
8. Koleksi otomatis "Baru datang" (30 hari) berisi produk yang tayang ≤ 30 hari, dan tampil sebagai rel di beranda bila `show_on_home`.
9. Mengganti slot 3 bottom nav ke Wishlist langsung tampil di mobile.
10. `tsc`, `lint` (0 error), dan `build` lolos di kedua repo. Halaman `/kategori/[slug]` lolos Lighthouse SEO ≥ 95.

## 9. Catatan tambahan

### 9.1 Foto kategori dan material
Siapkan **foto flat-lay 1:1** (minimal 600×600, latar `#F7F5F0` atau putih) untuk tiap kategori, dan **foto tekstur** untuk tiap material. Tanpa foto ini, menu bergambar akan memakai foto model yang terpotong, sehingga tampilannya kurang rapi.

### 9.2 Penamaan
Pakai Bahasa Indonesia yang konsisten: Luaran, Atasan, Bawahan, Dress, Aksesori. Hindari campuran Indonesia-Inggris.

### 9.3 Kategori internal vs website
`products.category` tetap dipakai Tokol untuk laporan dan gudang. Kategori website hanya untuk tampilan toko. Jangan menyinkronkan keduanya dua arah.

### 9.4 Announcement bar
Di mobile teksnya terpotong menjadi 2 baris. Batasi teks ≤ 60 karakter, atau tampilkan versi pendek di mobile. Ini bisa diatur di tab Tampilan (Tahap 7); tambahkan field opsional `announcement.mobileText`.

## 10. Urutan pengerjaan
1. Migrasi 006 (tabel, seed 4.6, view, kolom baru di akhir `storefront_catalog`, `navigation`). Uji 2×.
2. Serravia `taxonomy.ts` + fallback, lalu terapkan di /koleksi (chip, filter), kartu (swatch), dan revalidate. **Cek kriteria 1 sebelum lanjut.**
3. Tokol lib + API taxonomy/kategori/urutan/produk kategori.
4. Tokol UI: sub-bagian Kategori, lalu kartu Kategori di editor produk.
5. Warna & Ukuran (API + UI), lalu terapkan di Serravia.
6. Halaman `/kategori/[slug]` + sitemap + breadcrumb.
7. Material dan Koleksi (API, UI, rel beranda, `/koleksi/[slug]`).
8. Navigasi (API, UI, menu, dan bottom nav Serravia).
9. `tsc`, `lint`, `build` di kedua repo, lalu uji semua kriteria di bagian 8 secara lokal (Tokol port 3000, Serravia port 3001).
10. Perbarui README Serravia (urutan migrasi 002 → 006, penjelasan tab).

---

## 11. Kritik terhadap referensi ini (self-review)

Bagian ini menilai rancangan di atas secara jujur, supaya Steven bisa memutuskan apa yang dikerjakan sekarang dan apa yang ditunda.

### 11.1 Yang sudah tepat
- **Masalah nyata langsung teratasi:** chip "Bottoms/Outerwear" jadi berbahasa Indonesia dan terkontrol, cukup dengan menjalankan migrasi (seed + fallback), tanpa pemilik harus mengatur apa pun.
- **Kategori website dipisah dari kategori internal Tokol dan kategori TikTok.** Ini mencegah perubahan tampilan toko merusak laporan atau listing marketplace.
- **Fallback di setiap lapisan.** Website tidak pernah kosong atau error walau tabel belum diisi, sejalan dengan pendekatan Tahap 7.
- **Warna dan ukuran memakai kamus, bukan mengubah data varian.** Varian tetap jadi sumber kebenaran stok dan marketplace.

### 11.2 Yang berisiko atau berlebihan
1. **Terlalu banyak untuk 6 produk.** Lima sub-bagian (Kategori, Koleksi, Material, Warna & Ukuran, Navigasi) adalah kebutuhan toko dengan ratusan produk. Untuk sekarang, nilai terbesar ada di **Kategori + Warna & Ukuran**. **Saran:** kerjakan langkah 1–6 dulu sebagai **Tahap 8a**. Material, Koleksi, dan Navigasi (langkah 7–8) dijadikan **Tahap 8b** setelah produk > 20.
2. **Banyak-ke-banyak + kategori utama menambah kerumitan UI.** Produk fashion memang sering cocok di 2 kategori, tapi untuk koleksi sekecil ini satu kategori per produk sudah cukup. Rancangan tetap memakai tabel relasi supaya tidak perlu migrasi ulang nanti, tetapi UI 8a **boleh hanya menampilkan pilihan satu kategori** (otomatis menjadi utama).
3. **Tab Website Serravia makin padat** (8 tab). Navigasi dan Tampilan tumpang tindih secara konsep. **Saran:** pindahkan sub-bagian Navigasi ke tab **Tampilan** (Tahap 7), bukan di tab ini, supaya "Kategori & Menu" murni berisi taksonomi. Bila ingin mengikuti saran ini, ganti nama tab menjadi **"Kategori"**.
4. **Koleksi otomatis "Terlaris"** butuh data penjualan yang cukup. Dengan pesanan sedikit, hasilnya acak dan bisa menyesatkan pembeli. Tunda sampai ada ≥ 30 pesanan dibayar, atau sembunyikan otomatis bila isinya < 4 produk.
5. **Mengubah slug tanpa redirect** bisa mematikan tautan yang sudah dibagikan di Instagram/TikTok. Redirect ditandai opsional P2. Bila kategori mulai dipromosikan, naikkan menjadi P1.
6. **`storefront_catalog` diubah lagi.** Setiap perubahan view berisiko bentrok dengan urutan kolom. Aturan "tambah di akhir" sudah ditulis, tapi agen AI tetap perlu menguji `CREATE OR REPLACE VIEW` di Supabase sebelum menganggap selesai.
7. **Drag-and-drop** di admin sering bermasalah di layar sentuh atau dengan aksesibilitas. Tombol ↑ ↓ wajib ada sebagai cadangan, bukan hanya opsi.

### 11.3 Yang belum dibahas (bisa jadi tahap berikutnya)
- **Pencarian** di Serravia (kolom cari di menu sudah ada di mockup, tapi belum dirancang mesin pencarinya). Usulan: `ilike` sederhana pada nama, kategori, material, dan warna, lalu Postgres full-text bila produk > 100.
- **Tabel ukuran per kategori** (misalnya panduan ukuran Bawahan berbeda dari Atasan). Saat ini `size_chart` masih per produk.
- **Urutan produk default di /koleksi** ("Terbaru" vs "Pilihan Serravia" manual).

### 11.4 Rekomendasi akhir
Kerjakan **Tahap 8a** dulu:
- migrasi 006 lengkap, supaya tidak perlu migrasi ulang
- fallback dan chip Indonesia
- sub-bagian **Kategori** (UI satu kategori per produk)
- **Warna & Ukuran**
- halaman `/kategori/[slug]`

Tahap 8b (Material, Koleksi, Navigasi yang dipindah ke tab Tampilan) dikerjakan setelah koleksi bertambah.
