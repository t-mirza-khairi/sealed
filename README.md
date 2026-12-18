# Sealed

Web app yang menjaga kesepakatan Freelancer dan Klien dari Brief sampai lunas (monorepo `apps/api` Rust/Axum + Postgres + Garage, dan `apps/web` Next.js App Router).

## Menjalankan lokal

```bash
docker compose up
```

Mode lokal memakai nilai contoh di `.env.example` (`.env` opsional).

## Tes acceptance (naskah demo)

Satu tes Playwright di `apps/web/e2e/naskah-demo.spec.ts` menjalankan naskah demo lewat **Coba demo** sampai file asli terunduh dan Paket Bukti tampil. Tes memakai stack docker-compose terpisah (`docker-compose.e2e.yml`, project `sealed-e2e`, web di port 13000) sehingga tidak bentrok dengan stack dev; bila stack itu belum jalan, Playwright menyalakannya sendiri.

```bash
cd apps/web && npx playwright install chromium && npm run test:e2e
```

Matikan stack-nya dengan `docker compose -p sealed-e2e down -v`.

## Mode coba untuk juri

Untuk mencoba alur penuh, pakai tombol **Coba demo** di beranda; akun seed bisa sudah dipakai juri lain.

- **Coba demo** membuat Salinan Demo milikmu sendiri: Brief logo kedai kopi yang sudah diposting dengan 3 Penawaran. Kamu mulai sebagai Klien, memilih satu Penawaran, lalu menjalani alur sampai lunas. Salinan ini tidak tampil di Papan Brief orang lain dan dihapus otomatis setelah 24 jam.
- Bar **Lihat sebagai: Klien | Freelancer** di bawah layar berpindah antara sisi Klien dan sisi Freelancer yang Penawarannya kamu pilih. Sisi Freelancer terbuka setelah Penawaran dipilih.
- Di halaman proyek Freelancer, tombol **Pakai gambar contoh** mengunggah gambar contoh ke Milestone yang sedang dikerjakan.

Akun seed (password `coba-sealed-2027`, direset setiap API start dan sekali sehari):

| Peran | Email |
|---|---|
| Klien | `klien@contoh.sealed.my.id` |
| Freelancer | `freelancer1@contoh.sealed.my.id`, `freelancer2@contoh.sealed.my.id`, `freelancer3@contoh.sealed.my.id` |

## Pembayaran QRIS (Sandbox & model produksi)

- **Mode sandbox (`PAYMENT_MODE=sandbox`):** Seluruh Pembayaran memakai satu akun sandbox Midtrans Core API (`payment_type: qris`) karena mode produksi membutuhkan verifikasi merchant. Halaman Tagihan Klien menampilkan label `"Mode uji (sandbox), tidak ada uang sungguhan"` serta tombol `"Simulasikan bayar"` yang memanggil fungsi pelunasan yang sama dengan webhook Midtrans.
- **Model produksi (`PAYMENT_MODE=production`):** Tombol `"Simulasikan bayar"` ditiadakan dan pelunasan hanya terjadi lewat webhook Midtrans yang terverifikasi `signature_key`. Pada rilis produksi penuh, Pembayaran memakai model sub-akun atau split per Freelancer sehingga dana tidak pernah singgah di rekening Sealed — Sealed hanya mencatat status Tagihan dan Pembayaran.

## Secrets GitHub Actions

Isi secrets berikut di **Settings → Secrets and variables → Actions** sebelum menjalankan deploy otomatis maupun rollback:

| Secret | Isi |
|---|---|
| `DEPLOY_HOST` | IP atau hostname VPS |
| `DEPLOY_USER` | User SSH di VPS (misalnya `deploy`, masuk grup `docker` tanpa `sudo`) |
| `DEPLOY_SSH_KEY` | Private key SSH khusus deploy |
| `DEPLOY_KNOWN_HOSTS` | Output `ssh-keyscan -H <DEPLOY_HOST>` |
| `DEPLOY_DOMAIN` | Domain produksi (misalnya `sealed.my.id`) |

Rahasia aplikasi (Postgres, Garage, S3, `LINK_TOKEN_KEY`) **tidak** ditaruh di GitHub Secrets — hanya di `.env` pada VPS.

## Deploy pertama ke VPS

1. **Siapkan VPS.** Pasang Docker + Compose plugin, buat user `deploy` (grup `docker`, tanpa `sudo`), tambahkan public key deploy ke `~/.ssh/authorized_keys`, buka port `80` dan `443` (TCP/UDP untuk Caddy), lalu arahkan DNS `<domain>` dan `s3.<domain>` ke IP VPS.
2. **Buat `.env` di VPS.** Buat direktori `~/sealed`, salin `.env.example` ke `~/sealed/.env` (izin `600`), ganti seluruh rahasia (`POSTGRES_PASSWORD`, `GARAGE_RPC_SECRET`, `GARAGE_ADMIN_TOKEN`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `LINK_TOKEN_KEY`), lalu isi `DEPLOY_DOMAIN` dan `S3_PUBLIC_ENDPOINT=https://s3.<domain>` (lihat generator kunci di [CONTEXT.md](CONTEXT.md)).
3. **Pastikan package GHCR publik.** Pastikan `ghcr.io/t-mirza-khairi/sealed-api` dan `ghcr.io/t-mirza-khairi/sealed-web` bersifat publik agar VPS bisa menarik image tanpa token permanen ([ADR-0007](docs/adr/0007-image-ghcr-dan-migrasi-aditif.md)).
4. **Jalankan deploy.** Merge ke `main` (tes hijau akan membangun image `sha-<7-char>` + `latest` dan langsung deploy), atau buka **Actions → CI → Run workflow** dari branch `main` dengan input `sha` dikosongkan. Workflow menyalin `docker-compose.yml`, `docker-compose.prod.yml`, dan `infra/`, menarik image dari GHCR, menyalakan container, lalu mengecek `https://<domain>/api/health`.
5. **Verifikasi dari luar VPS:**
   - `https://<domain>` terbuka dengan sertifikat TLS valid.
   - `https://<domain>/api/health` mengembalikan `200` dengan `{"postgres":"ok","garage":"ok"}`.
   - Presigned URL dari API (`https://s3.<domain>/...`) mengembalikan `200`, sedangkan akses tanpa query string presign mengembalikan `403`.
   - Port internal (`3000`, `3900`, `3903`, `5432`, `8080`) tertutup dari luar.

## Rollback manual lewat SHA

Setiap commit di `main` yang lolos CI memiliki pasangan image `sealed-api:sha-<7-char>` dan `sealed-web:sha-<7-char>` di GHCR. Untuk mengembalikan VPS ke commit lama tanpa build ulang:

1. Buka tab **Actions → CI → Run workflow**.
2. Pilih branch **`main`**.
3. Isi input **`sha`** dengan commit SHA tujuan (7 karakter atau SHA penuh, misalnya `864078c`).
4. Klik **Run workflow**.

Workflow akan memverifikasi kedua image `sha-<7-char>` ada di GHCR sebelum menyentuh VPS (jika salah satu belum ada, alur langsung gagal), lalu menarik image tersebut dan menjalankan health check yang sama.

> **Batas aman rollback ([ADR-0007](docs/adr/0007-image-ghcr-dan-migrasi-aditif.md)):** Rollback hanya aman selama migrasi database di antara commit sekarang dan commit tujuan bersifat aditif (menambah tabel/kolom dengan default/`NULL`, tanpa menghapus atau mengganti nama kolom/tabel). Jika telanjur ada migrasi yang tidak aditif, perbaikannya maju lewat commit baru.

## Rujukan

- [Konteks lomba, prioritas, dan rincian deploy](CONTEXT.md)
- [Istilah domain](GLOSSARY.md)
- [Kontrak API](docs/api.md)
- [Keputusan arsitektur (ADR)](docs/adr/)
