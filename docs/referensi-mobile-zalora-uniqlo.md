# Referensi desain mobile: Zalora & Uniqlo untuk Serravia

> Dokumen pendamping `docs/kritik-ux-mobile.md`. Isinya: bagian mana dari Zalora dan Uniqlo versi mobile yang **cocok** diterapkan di serravia.id, mana yang **tidak cocok**, dan spesifikasi singkat agar bisa langsung dikerjakan (oleh developer atau agen AI seperti Antigravity).
>
> Versi 1.0, 21 Desember 2026. Sumber: screenshot mobile Zalora (listing Atasan Wanita) dan Uniqlo (halaman tren wanita + menu kategori).

---

## 1. Kesimpulan singkat

Serravia adalah **brand tunggal premium dengan koleksi kecil**. Uniqlo lebih dekat ke posisi itu daripada Zalora:
- **Uniqlo** = satu brand, fokus foto, tenang. Kami ambil **struktur editorial dan menu kategori bergambar**.
- **Zalora** = marketplace ribuan brand, padat promo. Kami ambil **pola navigasi mobile** saja (bottom nav, chip kategori, filter), dan **buang gaya promonya**.

Patokan untuk setiap elemen baru: *"Apakah ini membuat pembeli lebih cepat menemukan dan membeli busana, tanpa membuat Serravia terlihat seperti toko diskon?"*

---

## 2. Zalora: yang cocok dan tidak cocok

| Elemen Zalora | Nilai | Alasan |
|---|---|---|
| **Bottom navigation melayang** (Home, Kategori, Tas, Wishlist, Akun) | ✅ Ambil, disesuaikan | Jempol mudah menjangkau, keranjang selalu terlihat. Ini juga menjawab temuan P2 di kritik sebelumnya (koleksi tersembunyi di menu). |
| **Chip kategori horizontal** (Pakaian, Dress, Atasan, Rok, ...) di atas listing | ✅ Ambil | Pindah kategori 1 ketukan tanpa membuka menu. Cocok untuk Koleksi. |
| **Baris Filter & Urutkan** (Semua Filter, Atur, Brand, Warna, Ukuran) | ✅ Ambil sebagian | Ambil: tombol *Filter* (bottom sheet) + *Urutkan* + chip **Ukuran** dan **Warna**. Buang: *Brand* (hanya satu brand). |
| **Jumlah hasil** ("12.786 barang ditemukan") | ✅ Ambil | Kecil tapi menenangkan: pembeli tahu filter bekerja. Format: "8 busana". |
| **Ikon hati / wishlist** di pojok kartu | ✅ Ambil | Pembeli fashion sering menyimpan dulu sebelum membeli. Simpan di localStorage dulu, tanpa perlu akun. |
| **Grid 2 kolom, foto 3:4 penuh** | ✅ Sudah ada, pertahankan | Standar fashion mobile. |
| **Harga coret + persen diskon merah** | ⚠️ Hanya saat promo | Boleh untuk `compare_at_price`, tapi tampilkan dengan halus: harga coret abu, tanpa label "-53%" merah. |
| **Kotak promo hitam di atas foto** ("Buy 1 Get 5% off ...") | ❌ Jangan | Menutupi busana dan terlihat murah. Promo cukup di announcement bar atau satu badge kecil. |
| **Label "AD"** | ❌ Tidak relevan | Serravia tidak menjual slot iklan. |
| **Banner "Download app"** di atas | ❌ Jangan | Serravia belum punya app. Banner seperti ini juga menurunkan konversi web. |
| **Search bar besar sebagai elemen utama** | ⚠️ Nanti | Dengan < 30 produk, pencarian belum jadi jalur utama. Sediakan ikon cari di header; jadikan bar besar saat produk > 50. |
| **Rating bintang di kartu** | ⚠️ Nanti | Baru tampilkan setelah ada ulasan asli. Bintang kosong justru merugikan. |
| **"Temukan yang serupa"** | ❌ Tidak perlu | Koleksi masih kecil; "Lengkapi look" dari lookbook lebih kuat untuk Serravia. |

## 3. Uniqlo: yang cocok dan tidak cocok

| Elemen Uniqlo | Nilai | Alasan |
|---|---|---|
| **Grid editorial 2×2 foto gaya hidup** ("Tren Fashion Wanita 2027") | ✅ Ambil | Menjual suasana dan cara memakai. Cocok sebagai pembuka "Chapter 01" di beranda, dan tiap foto bisa menautkan ke look di Lookbook. |
| **Judul sederhana + paragraf pendek** di bawah foto | ✅ Ambil | Selaras dengan nada editorial Serravia (serif + teks pendek). |
| **"New Lineups"**: 2 kolom dengan banyak ruang kosong | ✅ Ambil | Rel "Baru datang" yang tenang. Lebih premium daripada grid rapat. |
| **Menu kategori bergambar** (grid 3 kolom, foto flat-lay produk di latar putih + label) | ✅✅ Paling layak diambil | Menu jadi katalog visual, pembeli langsung tahu isi tiap kategori. Butuh **foto flat-lay** (yang sudah kami minta disiapkan untuk try-on). |
| **Search di dalam menu** + ikon wishlist | ✅ Ambil | Menu = satu pintu: cari, kategori, wishlist. |
| **Tab Wanita / Pria / Anak / Bayi** | ❌ Belum perlu | Serravia saat ini koleksi wanita. Tambahkan tab hanya bila lini pria dibuka. |
| **Logo sub-brand teknologi** (AIRism, HEATTECH, UV Protection) | ⚠️ Versi Serravia | Gantilah dengan **kategori material**: "Linen", "Sutra", "Wol". Ini cerita material Serravia, yang memang jadi pembeda. |
| **Foto model dengan latar dunia nyata** (kantor, dermaga) | ✅ Arah foto | Selaras dengan foto editorial Serravia. Gunakan untuk Lookbook dan hero; foto produk tetap latar polos. |
| **Ikon locale/negara** | ❌ Tidak perlu | Satu pasar (Indonesia). |

## 4. Rekomendasi untuk Serravia (prioritas)

### P1: kerjakan dulu
1. **Bottom navigation mobile** (hanya < 1024 px)
   - Isi 5 item: **Beranda · Koleksi · Lookbook · Tas · Akun**. Opsional: Wishlist menggantikan Akun selama belum ada login pembeli.
   - Gaya: pil melayang, latar `ivory/90` + `backdrop-blur`, ikon garis tipis, label 11 px, item aktif berwarna `ink` dengan titik emas kecil. Badge jumlah keranjang memakai emas.
   - Disembunyikan di `/checkout` dan `/pesanan/*` (fokus bayar), serta otomatis tersembunyi saat menggulir ke bawah dan muncul saat menggulir ke atas.
   - Pastikan tidak menutupi tombol "Tambah ke keranjang" di halaman produk (tombol itu sticky di atas bottom nav, atau bottom nav disembunyikan di halaman produk).
   - Beri `padding-bottom` + `env(safe-area-inset-bottom)` pada `<main>`.
2. **Menu kategori bergambar** (gaya Uniqlo) di panel menu (hamburger) dan tab Koleksi
   - Grid 3 kolom, foto flat-lay 1:1 di latar `#F7F5F0`, label di bawah.
   - Kategori diambil dari data produk (`category`), gambar dari produk pertama di kategori itu, atau gambar khusus kategori bila nanti ditambahkan di Tokol.
   - Di bagian atas panel: kolom cari + tautan Wishlist. Di bawah: Lookbook, AI Fitting Room, Tentang, Bantuan.
3. **Listing Koleksi gaya Zalora yang ditenangkan**
   - Chip kategori horizontal yang lengket (sticky) di bawah header.
   - Baris: `Filter` (bottom sheet: ukuran, warna, rentang harga, stok tersedia) · `Urutkan` (terbaru, harga naik/turun) · jumlah hasil.
   - Kartu: foto 3:4, ikon hati, nama 1 baris, harga, titik warna varian (maks 4 + "+2"). Tanpa kotak promo.
   - Filter tersimpan di URL (`?kategori=atasan&ukuran=M`) agar bisa dibagikan.

### P2: setelah P1
4. **Pembuka editorial di beranda** (gaya Uniqlo): judul "Chapter 01", grid 2×2 foto look, satu paragraf, lalu rel "Baru datang" 2 kolom. Setiap foto menautkan ke look di Lookbook (sudah ada data look).
5. **Wishlist** (localStorage) + halaman `/wishlist`. Catat event `add_to_wishlist` ke analitik.
6. **Belanja per material**: chip atau kartu "Linen · Sutra · Wol" di beranda dan Koleksi (filter berdasarkan `material`).

### P3: nanti
7. Search bar besar saat produk > 50.
8. Rating & ulasan setelah ada pesanan selesai.
9. Badge promo halus (satu badge kecil, misalnya "−20%" emas di sudut) saat kampanye.

## 5. Yang harus dijaga (identitas Serravia)
- Palet tetap: ivory `#F7F5F0`, ink, aksen emas. **Tidak** memakai merah untuk harga/diskon.
- Serif (Cormorant) untuk judul, sans (Plus Jakarta Sans) untuk harga, filter, dan formulir.
- Ruang kosong lebih lega daripada Zalora; foto produk tidak boleh tertutup teks.
- Maksimal satu elemen promosi per layar.

## 6. Catatan teknis untuk implementasi
- Komponen baru: `components/layout/mobile-bottom-nav.tsx` (client, `usePathname`), `components/layout/category-menu.tsx`, `components/product/filter-sheet.tsx`, `components/product/wishlist-button.tsx`, `lib/wishlist.ts`.
- Bottom nav di-render di `layout.tsx` di dalam `CartProvider` (butuh jumlah keranjang), hanya `lg:hidden`.
- Sembunyikan pita/announcement bergerak saat bottom nav muncul? Tidak perlu, tapi pastikan total chrome atas + bawah ≤ 20% tinggi layar 390×844.
- Hormati `prefers-reduced-motion` untuk animasi sembunyi/munculnya bottom nav.
- Event analitik (lihat PRD Tahap 7): `add_to_wishlist`, `filter_apply` (props: ukuran, warna, kategori), `category_menu_open`. Tambahkan ke daftar event yang diizinkan di `storefront_events` (perlu migrasi kecil untuk CHECK constraint).
- Uji di lebar 320, 375, 390, dan 430 px: bottom nav tidak menutupi konten, chip bisa digeser, bottom sheet filter bisa ditutup dengan geser ke bawah dan tombol "Tampilkan X busana".

## 7. Kriteria selesai
1. Di 390×844, dari beranda ke halaman produk mana pun ≤ 2 ketukan (bottom nav → Koleksi/kategori → produk).
2. Keranjang dan jumlah item selalu terlihat di mobile, kecuali di checkout dan halaman bayar.
3. Filter ukuran M menampilkan hanya produk yang punya stok M, jumlah hasil benar, dan bisa dihapus 1 ketukan.
4. Menu kategori menampilkan foto setiap kategori yang ada produknya; kategori kosong tidak tampil.
5. Tidak ada teks atau badge yang menutupi area busana pada foto kartu.
6. Lighthouse mobile beranda: Performance tidak turun > 5 poin, Accessibility ≥ 95.
