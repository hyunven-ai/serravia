# Kritik desain dan pengalaman belanja Serravia

## Ringkasan

Konsep visual editorial dengan tipografi serif, warna ivory dan emas, serta foto busana sudah mendukung identitas premium. Prioritas perbaikan adalah mempercepat akses ke koleksi di ponsel, membuat pilihan produk terlihat tanpa hover, dan menjaga ringkasan biaya selama checkout.

Tinjauan ini berdasarkan struktur komponen dan gaya dalam repositori. Tampilan pada perangkat nyata dan perjalanan pembelian belum diuji, sehingga dampak di bawah merupakan perkiraan.

## Temuan dan rekomendasi

| Prioritas | Temuan | Perbaikan yang disarankan |
| --- | --- | --- |
| P1 | Hero seluler menempatkan foto setinggi minimal 62vh sebelum judul dan tombol. Pengunjung bisa perlu menggulir untuk menemukan tombol belanja. | Uji hero foto yang lebih pendek dan tampilkan judul serta tombol “Belanja koleksi” dalam layar pertama pada ponsel umum. Pertahankan kartu produk yang dikenakan model jika tidak menutupi wajah atau busana. |
| P1 | Pilihan ukuran cepat dan foto kedua pada kartu bergantung pada hover atau fokus. Pengguna layar sentuh sulit menemukan pilihan tersebut. | Tampilkan tombol “Pilih ukuran” pada kartu di perangkat tanpa hover. Buka pilihan ukuran dan warna yang jelas, dengan status stok sebelum menambahkan barang. Sediakan foto tambahan di halaman produk. |
| P1 | Koleksi memiliki filter kategori, AI, dan urutan, tetapi belum terlihat pencarian atau filter ukuran dan warna pada komponen grid. | Tambahkan pencarian dan filter ukuran serta warna yang dapat dibuka dari satu tombol di mobile. Tampilkan filter aktif, jumlah hasil, dan tombol hapus filter. |
| P1 | Checkout menampilkan kontak, alamat, pengiriman, dan total dalam alur yang panjang. | Tampilkan tahap yang sedang dikerjakan, subtotal dan ongkir yang jelas, serta total yang diperbarui. Pada mobile gunakan ringkasan yang dapat dibuka dan tombol lanjut yang tidak menutupi kolom. Arahkan fokus ke kolom yang perlu diperbaiki saat gagal. |
| P2 | Header mobile menggunakan ikon akun dan keranjang. Navigasi koleksi berada di menu. | Pertimbangkan akses koleksi yang lebih terlihat pada layar awal. Beri label singkat pada ikon yang kurang jelas dan uji menu dengan keyboard serta pembaca layar. |
| P2 | Pita teks bergerak dan animasi hero menambah suasana, tetapi bisa mengalihkan perhatian. | Pertahankan satu momen visual khas, misalnya cerita material dengan foto detail. Beri pilihan menghentikan pita bergerak dan hormati preferensi pengurangan gerakan yang sudah tersedia. |
| P2 | AI Fitting Room mendapat ruang besar di beranda. | Jadikan fitur pendukung setelah pilihan koleksi. Jelaskan manfaat, batas ketepatan ukuran, dan langkah penggunaan sebelum meminta foto. Hindari menghalangi jalur belanja biasa. |
| P2 | Teks kecil dan aksen emas berpotensi sulit dibaca pada layar kecil. | Uji kontras warna pada latar ivory dan putih. Perbesar teks penting, pertahankan area sentuh sekitar 44 × 44 piksel, dan cek pembesaran teks hingga 200%. |

## Arah visual

- Gunakan foto editorial konsisten dengan detail tekstur, tampilan depan dan belakang, serta foto pada beberapa bentuk tubuh bila tersedia.
- Pertahankan serif untuk judul dan sans-serif untuk harga, ukuran, serta formulir. Gunakan emas sebagai aksen dengan kontras yang teruji.
- Buat setiap cerita lookbook terhubung ke produk dan pilihan ukuran yang dapat langsung dibeli.

## Pengujian sebelum rilis

1. Uji lebar 320, 375, 390, 768, 1024, dan 1440 piksel pada orientasi potret dan lanskap yang relevan. Periksa pemotongan teks, gulir horizontal, menu, serta tombol yang tertutup.
2. Jalankan tugas mencari produk, memilih warna dan ukuran, menambah ke keranjang, mengubah jumlah, serta menghitung ongkir hingga ringkasan checkout.
3. Uji kondisi stok habis, alamat tidak ditemukan, koneksi lambat, dan kegagalan pengiriman formulir. Pastikan pilihan pengguna tetap tersimpan bila memungkinkan.
4. Ukur keberhasilan tugas, waktu menuju produk dan keranjang, serta titik pengguna berhenti. Bandingkan hasil sebelum dan sesudah perubahan.

## Keamanan

Keamanan siber tidak dinilai dalam tinjauan ini. Status keamanan website belum dapat dinyatakan aman. Mintalah penilaian dari tenaga keamanan yang berwenang sebelum peluncuran.
