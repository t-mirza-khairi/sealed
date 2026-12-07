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

1. Salin `.env.example` ke `.env`, lalu ganti semua rahasia: `POSTGRES_PASSWORD`, `GARAGE_RPC_SECRET` (`openssl rand -hex 32`), `GARAGE_ADMIN_TOKEN`, `S3_ACCESS_KEY_ID` (`GK` + `openssl rand -hex 12`), `S3_SECRET_ACCESS_KEY` (`openssl rand -hex 32`), dan `LINK_TOKEN_KEY` (`openssl rand -base64 32`). Isi `DEPLOY_DOMAIN` (misalnya `sealed.my.id`) dan `S3_PUBLIC_ENDPOINT` (`https://s3.<domain>`).
2. Jalankan `IMAGE_TAG=sha-<commit> docker compose -f docker-compose.yml -f docker-compose.prod.yml pull && IMAGE_TAG=sha-<commit> docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d` (tanpa build di VPS; `api` dan `web` ditarik dari GHCR). Mode ini hanya memuat `.env` dan berhenti sebelum start bila `.env`, `DEPLOY_DOMAIN`, `IMAGE_TAG`, atau env wajib lain kosong. Rahasia yang lupa diganti tidak terdeteksi, jadi periksa satu per satu.

Hanya Caddy yang membuka port 80 dan 443 (`<domain>` ke web dengan `/api/*` diteruskan ke API, `s3.<domain>` ke Garage; sertifikat TLS disimpan di volume `caddy_data`). Port `postgres`, `garage`, `api`, dan `web` tidak diekspos keluar container.

Untuk verifikasi lokal sebelum image GHCR tersedia: build image lokal dengan tag GHCR (`docker build -t ghcr.io/t-mirza-khairi/sealed-api:local apps/api` dan `docker build -t ghcr.io/t-mirza-khairi/sealed-web:local apps/web`), isi `DEPLOY_DOMAIN=localhost` dan `S3_PUBLIC_ENDPOINT=https://s3.localhost` di `.env`, lalu jalankan `IMAGE_TAG=local docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d`.
