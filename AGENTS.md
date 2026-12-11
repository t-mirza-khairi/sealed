# Sealed

Web app lomba TECHCOMFEST 2027 yang menjaga kesepakatan Freelancer dan Klien dari Brief sampai lunas. Tenggat submit 18 Des 2026, 23.59 WIB; fitur dibekukan 13 Des.

## Rujukan

- **Desain dan keputusan produk:** `docs/superpowers/specs/2026-12-04-sealed-design.md`. Baca sebelum mengubah alur, status, aturan Putaran, pembayaran, atau Paket Bukti.
- **Istilah domain:** `GLOSSARY.md`. Pakai istilahnya persis di UI, dokumen, commit, dan issue; kolom _Avoid_ menandai sinonim yang harus diganti.
- **Keputusan teknis dan alasannya:** `docs/adr/`. Baca ADR yang menyentuh area kerja sebelum mengganti stack, storage, cara async, akses Klien, atau pembayaran.
- **Kontrak API (endpoint, body, respons, error):** `docs/api.md`, dengan spec OpenAPI-nya di `docs/openapi.yml`. Baca sebelum `apps/web` memanggil API; perbarui keduanya di PR yang sama saat rute, body, respons, atau status di `apps/api` berubah.
- **Lomba, tenggat, penilaian, dan pembagian tim:** `CONTEXT.md`. Baca saat menimbang prioritas atau memotong scope.
- **Spec dan pekerjaan:** GitHub Issues di repo ini. Issue berlabel `ready-for-agent` siap dikerjakan tanpa triage lagi.

## Garis keras

Ini kriteria gagal walau kode jalan. Setiap perubahan menjaga semuanya:

- File asli hanya keluar lewat presigned URL yang dibuat API setelah Milestone final disetujui dan semua Tagihan proyek lunas.
- Label dan harga dari AI hanya saran; yang sampai ke Klien selalu sudah dikonfirmasi Freelancer.
- Setiap panggilan AI punya jalur cadangan, sehingga alur tetap jalan saat AI gagal.
- Sealed tampil sebagai non-escrow: UI dan teks hanya bicara Tagihan dan Pembayaran, tanpa saldo atau dana ditahan.
- "Simulasikan bayar" dan webhook memakai satu fungsi pelunasan yang sama.
- Kunci hanya di `.env`; yang di-commit `.env.example`.

## Arsitektur

Monorepo: `apps/api` (Rust, Axum, sqlx, Postgres) dan `apps/web` (Next.js App Router, Tailwind), dijalankan dengan docker-compose (postgres, garage, api, web). Object storage memakai Garage satu node: client S3 path-style, region `garage`, presigned URL ditandatangani dengan host publik. LLM dan Midtrans berada di belakang trait (`LlmClient`, `PaymentGateway`).

## Tes

- Seam utama: request HTTP ke router Axum terhadap Postgres dan Garage asli dari docker, dengan `LlmClient` dan `PaymentGateway` diganti fake.
- Acceptance: satu tes Playwright yang menjalankan naskah demo (bagian 9 dokumen desain) di docker-compose penuh.
- Respons fake LLM dan gambar contoh ada di `apps/api/fixtures/`; README-nya memuat kontrak JSON AI.
- Tes memeriksa perilaku lewat seam itu. Setiap garis keras di atas punya tes.

## Branch

Format `<tipe>/<area>-<fitur>`, misalnya `feat/api-paket-revisi`, `fix/api-webhook-idempoten`, `feat/web-papan-brief`.

- Tipe: `feat`, `fix`, `refactor`, `test`, `chore`, `docs`.
- Area: `api` untuk backend, `web` untuk frontend.
- Fitur: istilah dari `GLOSSARY.md` dalam kebab-case; tambahkan nomor issue di akhir bila ada (`feat/api-kontrak-12`).
- Jangan bercabang langsung dari `main` dan jangan merge PR fitur langsung ke `main` (merge ke `main` memicu deploy otomatis).
- Cabang dari `dev` (`main` → `dev` → branch fitur `api`/`web`/infra), lalu merge lewat PR kecil ke `dev`. Backend dan frontend berbagi `dev`; tidak ada branch integrasi per area.
- `dev` digabung ke `main` lewat PR saat siap deploy.
- Bila kontributor meminta merge ke `main`, tanyakan dan pastikan dulu apakah memang ingin memperbarui produksi sekarang atau hanya menambah fitur kecil yang belum perlu di-deploy ulang (jika belum, arahkan ke `dev`).

## Agent skills

### Issue tracker

GitHub Issues di repo ini lewat `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

Lima label default (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` dan `docs/adr/` di root. See `docs/agents/domain.md`.

### Caveman

Wajib: muat skill `caveman` di awal setiap sesi dan pakai di semua balasan ke pengguna. Ringkas, tanpa basa-basi; istilah teknis, kode, dan pesan error tetap persis.

- Hanya untuk balasan chat. Dokumen, issue, PR, commit, teks UI, dan prompt AI tetap ditulis kalimat utuh sesuai bagian Bahasa.
- Bila skill `caveman` tidak terpasang, tetap tulis balasan dengan gaya yang sama.

## Bahasa

Dokumen, UI, dan prompt AI berbahasa Indonesia. Kode berbahasa Inggris: nama file, folder rute, variabel, fungsi, tipe, nama tes, path API, kunci JSON, dan kolom DB (`CurrentUser`, `/api/auth/login`, `role`); istilah GLOSSARY diterjemahkan di kode, teks yang tampil ke pengguna tetap Indonesia. Pesan commit memakai prefix tipe lalu kalimat Indonesia (`docs: kunci keputusan ...`). Nilai status memakai ejaan dokumen desain (`in_progress`, `in_scope`, `awaiting_label`); nama tabel mengikuti bagian 10 dokumen desain.
