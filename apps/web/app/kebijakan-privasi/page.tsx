export const metadata = { title: "Kebijakan privasi · Sealed" };

export default function KebijakanPrivasi() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-8">
      <h1 className="text-2xl font-semibold">Kebijakan privasi</h1>
      <p>Halaman ini menjelaskan data apa yang Sealed ambil, untuk apa, dan di mana data itu disimpan.</p>

      <h2 className="text-xl font-semibold">Data akun</h2>
      <ul className="list-disc space-y-1 pl-6">
        <li>Email, sebagai identitas saat masuk.</li>
        <li>Password, yang hanya disimpan sebagai hash argon2. Kami tidak bisa membaca password aslimu.</li>
        <li>Peran (Freelancer atau Klien), untuk menentukan fitur yang kamu lihat.</li>
        <li>Cookie sesi, agar kamu tetap masuk. Cookie ini hanya berisi token acak dan berhenti berlaku saat kamu keluar atau setelah 30 hari.</li>
      </ul>

      <h2 className="text-xl font-semibold">Data yang kamu isi saat memakai Sealed</h2>
      <ul className="list-disc space-y-1 pl-6">
        <li>Profil Freelancer: nama, kota, kategori, dan portofolio.</li>
        <li>Brief, Penawaran, Kontrak, Permintaan, dan file pekerjaan yang diunggah ke proyek.</li>
        <li>Nama dan nomor WhatsApp Klien bila Freelancer mengisinya saat membuat proyek.</li>
        <li>Catatan persetujuan dan riwayat proyek, yang dipakai untuk menyusun Paket Bukti.</li>
      </ul>

      <h2 className="text-xl font-semibold">Pihak lain yang ikut memproses</h2>
      <ul className="list-disc space-y-1 pl-6">
        <li>Penyedia AI menerima teks Brief dan Permintaan untuk memberi saran label dan harga. Saran itu selalu dikonfirmasi Freelancer.</li>
        <li>Midtrans memproses Pembayaran Tagihan. Sealed tidak menyimpan data kartu atau rekening.</li>
      </ul>

      <h2 className="text-xl font-semibold">Yang tidak kami lakukan</h2>
      <p>Kami tidak menjual datamu dan tidak memakai cookie pelacak atau iklan.</p>
    </main>
  );
}
