import Link from "next/link";
import { Logo } from "@/components/Logo";

export const metadata = { title: "Kebijakan privasi · Sealed" };

const SECTIONS: { title: string; items: string[] }[] = [
  {
    title: "Data akun",
    items: [
      "Email, sebagai identitas saat masuk.",
      "Password, yang hanya disimpan sebagai hash argon2. Kami tidak bisa membaca password aslimu.",
      "Peran (Freelancer atau Klien), untuk menentukan fitur yang kamu lihat.",
      "Cookie sesi, agar kamu tetap masuk. Cookie ini hanya berisi token acak dan berhenti berlaku saat kamu keluar atau setelah 30 hari.",
    ],
  },
  {
    title: "Data yang kamu isi saat memakai Sealed",
    items: [
      "Profil Freelancer: nama, kota, kategori, dan portofolio.",
      "Brief, Penawaran, Kontrak, Permintaan, dan file pekerjaan yang diunggah ke proyek.",
      "Nama dan nomor WhatsApp Klien bila Freelancer mengisinya saat membuat proyek.",
      "Catatan persetujuan dan riwayat proyek, yang dipakai untuk menyusun Paket Bukti.",
    ],
  },
  {
    title: "Pihak lain yang ikut memproses",
    items: [
      "Penyedia AI menerima teks Brief dan Permintaan untuk memberi saran label dan harga. Saran itu selalu dikonfirmasi Freelancer.",
      "Midtrans memproses Pembayaran Tagihan. Sealed tidak menyimpan data kartu atau rekening.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-[68ch] px-6 pb-24 pt-10 text-[#1d1d1f] sm:px-8">
      <Link href="/" aria-label="Kembali ke beranda Sealed" className="inline-block rounded-md">
        <Logo className="text-xl" />
      </Link>

      <h1 className="mt-14 text-balance text-3xl font-semibold leading-tight tracking-[-0.02em] sm:text-4xl">
        Kebijakan privasi
      </h1>
      <p className="mt-4 text-balance text-lg leading-relaxed text-[#48484d]">
        Halaman ini menjelaskan data apa yang Sealed ambil, untuk apa, dan di mana data itu disimpan.
      </p>

      {SECTIONS.map((section) => (
        <section key={section.title} className="mt-12 border-t border-[#d2d2d7] pt-8">
          <h2 className="text-balance text-xl font-semibold tracking-[-0.01em]">{section.title}</h2>
          <ul className="mt-4 list-disc space-y-2.5 pl-5 leading-relaxed text-[#48484d] marker:text-[#158477]">
            {section.items.map((item) => (
              <li key={item} className="text-balance pl-1">
                {item}
              </li>
            ))}
          </ul>
        </section>
      ))}

      <section className="mt-12 border-t border-[#d2d2d7] pt-8">
        <h2 className="text-balance text-xl font-semibold tracking-[-0.01em]">Yang tidak kami lakukan</h2>
        <p className="mt-4 text-balance leading-relaxed text-[#48484d]">
          Kami tidak menjual datamu dan tidak memakai cookie pelacak atau iklan.
        </p>
      </section>
    </main>
  );
}
