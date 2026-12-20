import type { Metadata } from "next";

export const metadata: Metadata = { title: "Kebijakan privasi" };

export default function PrivasiPage() {
  return (
    <section className="mx-auto max-w-[760px] px-4 py-20">
      <h1 className="mb-6 font-serif text-5xl">Kebijakan privasi</h1>
      <p className="mb-4 text-muted">Komitmen kami dalam melindungi data pribadi Anda sesuai Undang-Undang Pelindungan Data Pribadi (UU PDP).</p>
      <ul className="list-disc space-y-2.5 pl-5 text-muted">
        <li>Data pesanan (nama, email, telepon, alamat) dipakai untuk memproses dan mengirim pesanan.</li>
        <li>Foto AI try-on diproses oleh penyedia AI pihak ketiga dan dihapus otomatis setelah 24 jam, kecuali Anda menyimpannya ke akun.</li>
        <li>Email waitlist hanya dipakai untuk undangan peluncuran dan dapat dihapus kapan saja atas permintaan.</li>
        <li>
          <strong>Analitik internal:</strong> kami mencatat aktivitas belanja secara anonim (tanpa alamat IP, nama, email, atau nomor telepon) untuk memperbaiki pengalaman situs. Data event ini disimpan maksimal <strong>180 hari</strong> lalu dihapus otomatis.
        </li>
        <li>
          <strong>Cookie pihak ketiga:</strong> layanan seperti Google Analytics, Microsoft Clarity, atau pixel iklan hanya dimuat setelah Anda menekan <strong>Terima</strong> pada banner persetujuan cookie. Anda dapat menolak atau mengubah pilihan kapan saja.
        </li>
      </ul>
    </section>
  );
}
