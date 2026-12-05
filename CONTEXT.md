# Konteks lomba dan tim

Sealed dibuat untuk **Web Application TECHCOMFEST 2027**, sub-tema 2 Economy & Digital Empowerment (SDG 8.3 dan 8.8). Rincian lengkap ada di dokumen desain `docs/superpowers/specs/2026-12-04-sealed-design.md` bagian 1, 3, dan 13; file ini ringkasan untuk memutuskan prioritas. Istilah domain ada di `GLOSSARY.md`.

## Tanggal penting

| Tanggal | Peristiwa |
|---|---|
| 4 Des 2026 | Build mulai dari nol |
| 8 Des | Deploy pertama ke VPS (boleh masih kosong) |
| 13 Des | Fitur dibekukan; sesudahnya hanya bug fix, deploy, polish |
| 17 Des | Pendaftaran gelombang II ditutup |
| 18 Des, 23.59 WIB | Tenggat submit: monorepo GitHub, link hosting publik, video di Google Drive |
| 6 Jan 2027 | Pengumuman; web harus hidup dan cepat sampai sini |
| 27 Jan 2027 | Final luring bila lolos; web tetap hidup sampai sini |

Hanya tim yang lolos verifikasi berkas yang boleh mengumpulkan karya, dan verifikasi bisa memakan sampai 7 hari.

## Penilaian dan prioritas

- Fungsionalitas 30% dan video demo 20%. Karena itu alur di naskah video (dokumen desain bagian 9) harus berjalan tanpa bug di link hosting publik; ini prioritas tertinggi.
- Kecepatan pemuatan ikut dinilai, termasuk dari HP lewat jaringan seluler.
- Juri mencoba sendiri lewat tombol "Coba demo", jadi Salinan Demo dan "Simulasikan bayar" sama pentingnya dengan alur utama.
- Bila waktu habis, yang dipotong pertama: pengingat Tagihan via wa.me, lalu rating dua arah.

## Aturan rulebook yang mengikat kode

- Framework bebas; website builder, template, dan tema UI jadi dilarang. Komponen dibuat sendiri.
- AI boleh dipakai, tetapi tim harus bisa menjelaskan dan mempertanggungjawabkan setiap baris saat verifikasi atau final. Pilih solusi yang bisa diterangkan dalam satu kalimat.
- Karya bebas dari unsur promosi.
- Peserta bertanggung jawab atas data pengguna: data pribadi diambil seperlunya dan ada halaman kebijakan privasi.

## Tim

Tiga orang, dibagi per jalur:

| Jalur | Pegangan |
|---|---|
| A | Backend (`apps/api`), pembayaran, deploy, infra |
| B | Frontend dan UI (`apps/web`) |
| C | AI (prompt, Penjaga Scope, pemeriksaan Brief), data seed, ekspor PDF Paket Bukti, video |

Jadwal per jalur ada di dokumen desain bagian 13.

## Deploy ke VPS

Lokal cukup `docker compose up`; nilai contoh dari `.env.example` dipakai dan `.env` opsional. Di VPS jangan pakai perintah itu, karena kunci yang lupa diisi di `.env` diam-diam memakai nilai contoh yang ada di git.

1. Salin `.env.example` ke `.env`, lalu ganti semua rahasia: `POSTGRES_PASSWORD`, `GARAGE_RPC_SECRET` (`openssl rand -hex 32`), `GARAGE_ADMIN_TOKEN`, `S3_ACCESS_KEY_ID` (`GK` + `openssl rand -hex 12`), `S3_SECRET_ACCESS_KEY` (`openssl rand -hex 32`), dan `LINK_TOKEN_KEY` (`openssl rand -base64 32`). Isi `S3_PUBLIC_ENDPOINT` dengan host publik Garage.
2. Jalankan `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build`. Mode ini hanya memuat `.env` dan berhenti bila `.env`, kunci Postgres, atau `S3_PUBLIC_ENDPOINT` tidak ada; rahasia lain yang kosong membuat API gagal start dengan pesan `env ... belum diisi`. Rahasia yang lupa diganti tidak terdeteksi, jadi periksa satu per satu.

Postgres hanya terbuka di 127.0.0.1. Garage 3900 tetap publik karena browser mengunduh lewat presigned URL, jadi keamanannya bergantung pada kunci S3 yang sudah diganti.
