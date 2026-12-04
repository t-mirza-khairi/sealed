# Sealed — Dokumen Desain

Tanggal: 4 Desember 2026 · Sumber: draft proyek BriefKu (nama lama; PDF, 3 Des) + sheet "Cakupan Freelancer dan Template Scope" + diskusi brainstorming.

## 1. Maksud dan alasan

Sealed adalah web app untuk lomba **Web Application TECHCOMFEST 2027** (sub-tema 2: Economy & Digital Empowerment; SDG 8.3 dan 8.8). Tenggat submit **18 Desember 2026, 23.59 WIB**. Build dimulai dari nol pada 4 Desember: 14 hari, 3 orang.

Masalah: freelancer kreatif lokal bekerja dengan kesepakatan yang cuma ada di chat. Akibatnya revisi tidak berujung, scope melebar, dan pembayaran telat atau hilang. Di sisi lain, UMKM tidak tahu di mana mencari freelancer lokal.

Solusi: satu alur dari brief sampai lunas.
- **Papan Brief (Fase A, dibuat tipis):** klien memposting brief, freelancer menawar, klien memilih.
- **Penjaga Kesepakatan (Fase B, inti dan tempat semua polish):** kontrak, preview ber-watermark, revisi dengan pin, Penjaga Scope AI, addendum, tagihan QRIS, buka file setelah lunas, dan Paket Bukti.

Pembedanya bukan fitur satuan, melainkan alur yang tersambung: **deteksi scope → persetujuan klien → addendum → tagihan QRIS → file terbuka**.

Penilaian: fungsionalitas 30%, video demo 20%. Karena itu semua yang ada di alur video harus berjalan tanpa bug di link hosting publik.

## 2. Tujuan, bukan tujuan, anti-tujuan

**Tujuan**
- Satu proyek demo bisa dijalankan ujung ke ujung di web yang di-hosting, sesuai naskah video (bagian 9).
- Penjaga Scope bisa diandalkan saat demo: labelnya masuk akal untuk kasus "sekalian desain stiker".
- Klien bisa ikut proyek lewat link tanpa login.

**Bukan tujuan (dipotong untuk lomba)**
- Login Google (hanya email + password).
- Filter anggaran di Papan Brief.
- AI yang menulis ulang brief (AI hanya menandai yang kurang).
- Revisi video, cek harga pasar, notifikasi real-time.
- Kategori di luar MVP: edit video, copywriting, UI/UX/web.
- Sub-akun pembayaran per freelancer (hanya dijelaskan sebagai rencana produksi).
- Integrasi PSrE/e-Meterai.

**"Kalau sempat" (dipotong pertama bila waktu habis):** pengingat tagihan via link wa.me, rating dua arah (hanya dari proyek lunas).

**Anti-tujuan (dianggap gagal walau secara teknis jalan)**
- AI mengirim tagihan atau mengubah kontrak tanpa konfirmasi manusia.
- File asli bisa diunduh sebelum lunas, termasuk lewat URL storage yang ditebak atau diakses langsung.
- Platform terlihat menahan dana (escrow). Pitch dan UI tidak boleh mengklaim atau menyiratkan Sealed memegang uang.
- Brief joki (tugas, skripsi, akun game, followers) lolos ke papan.
- Demo bergantung pada AI yang sedang down atau kuotanya habis tanpa jalur cadangan.

## 3. Batasan

- Rulebook: framework bebas, tapi website builder dan template dilarang. Submit berupa monorepo GitHub, link hosting publik, dan video di Google Drive.
- Peserta bertanggung jawab atas data pengguna: link klien memakai token acak, file asli hanya lewat presigned URL setelah lunas, dan semua kunci ada di `.env` (tidak di-commit).
- Kepatuhan hukum (gambaran umum, bukan nasihat hukum): non-escrow, larangan joki, Paket Bukti sebagai bukti elektronik (bukan tanda tangan tersertifikasi), dan data pribadi diambil seperlunya dengan halaman kebijakan privasi.
- Web harus tetap hidup dan cepat sampai pengumuman 6 Januari 2027, termasuk saat diakses dari HP lewat jaringan seluler. Jika lolos, web tetap hidup sampai final luring 27 Januari 2027. Kecepatan pemuatan ikut dinilai.
- Rulebook (bagian G): AI boleh dipakai, tetapi tim harus memahami, menjelaskan, dan mempertanggungjawabkan kode saat verifikasi atau final. Template dilarang, jadi jangan memakai template UI atau tema jadi; komponen dibuat sendiri. Karya tidak boleh mengandung unsur promosi.
- Pendaftaran gelombang II ditutup 17 Desember 2026. Verifikasi berkas bisa memakan waktu sampai 7 hari, dan hanya tim terverifikasi yang boleh mengumpulkan karya.

## 4. Pendekatan yang dipertimbangkan

| Pendekatan | Kelebihan | Kekurangan |
|---|---|---|
| Laravel + Inertia + React (usulan draft) | Auth, queue, storage, dan signed URL bawaan; SDK pembayaran ada | Tim tidak menguasainya; 14 hari tidak cukup untuk belajar |
| Next.js + Supabase | Setup paling cepat | Logika tersebar di RLS/DB; tim tidak memilihnya |
| **Next.js + Rust/Axum + Postgres + Docker (dipilih)** | Stack yang dikuasai tim, jadi tidak ada waktu belajar | Tidak ada SDK resmi Midtrans/Xendit untuk Rust (pakai REST); waktu compile Rust |

Dipilih oleh user: **Axum + Next.js + Postgres + Docker**, karena ini stack yang mereka kuasai. Gin sempat dipertimbangkan (SDK pembayaran resmi tersedia), tapi user memilih Axum.

Keputusan produk yang diambil bersama user:
- **Papan Brief tipis**, bukan penuh dan bukan dipotong. Alasannya: Fase A cukup untuk 45 detik video dan menjaga sisi UMKM (sub-tema lomba), sedangkan tenaga difokuskan ke Fase B.
- **Permintaan baru diketik langsung oleh klien** di halaman proyek, bukan ditempel dari chat WhatsApp.

## 5. Arsitektur

```
lomba-web/
  apps/api/      Rust, Axum, sqlx (Postgres), migrations
  apps/web/      Next.js (App Router), Tailwind
  docker-compose.yml   postgres, minio, api, web
  docs/
```

- **Next.js memanggil API dari server** (server components / route handlers). Sesi login berupa cookie httpOnly yang dikeluarkan API. *Usulanku:* web dan API berada di satu domain lewat reverse proxy (misalnya `/api/*` ke Axum) supaya cookie sederhana dan tidak perlu mengurus CORS.
- **Storage:** MinIO (lokal dan VPS) atau R2, dengan bucket privat. Dua objek per upload: `original/` (tidak pernah dilayani langsung) dan `preview/` (sudah ber-watermark). Preview juga disajikan lewat presigned URL berumur pendek.
- **Hosting:** satu VPS dengan Docker Compose dan reverse proxy ber-TLS (Caddy). *Usulanku*, builder boleh mengganti.

Library Rust yang disarankan (keputusan akhir di tangan builder): `axum`, `sqlx`, `tokio`, `argon2` (password), `image` + `imageproc` + `ab_glyph` (watermark), `sha2` (hash), `aws-sdk-s3` atau `rust-s3` (MinIO/R2 + presign), `reqwest` (Midtrans dan LLM), `serde`, `uuid`, `rand` (token).

## 6. Pengguna dan akses

- **Freelancer:** punya akun (email + password). Profil berisi nama, kota, kategori, dan portofolio (beberapa gambar atau link).
- **Klien:** punya akun untuk memposting brief dan memilih penawaran. Setelah proyek terbentuk, klien mengakses proyek lewat **link token** `/p/{token}` tanpa login. Token berupa 32 byte acak (base64url) dan disimpan hashed di DB.
- **Jalur pintas:** freelancer membuat proyek sendiri (klien dari WhatsApp). Ia mengisi data klien (nama, no. WA opsional) dan butir scope, lalu mengirim link `/p/{token}` ke klien. Klien jalur ini tidak perlu akun.
- Persetujuan klien (kontrak, paket revisi, addendum) dicatat dengan identitas "pemegang link proyek", ditambah nama yang diketik klien saat menyetujui kontrak pertama kali.

## 7. Alur dan perilaku

### Fase A — Papan Brief (tipis)

1. **Posting brief:** kategori (hanya **Desain grafis, Ilustrasi, Edit foto produk**), judul, deskripsi, anggaran (angka), tenggat (tanggal), dan kota.
2. **Pemeriksaan brief (satu panggilan AI saat submit):**
   - **Filter joki:** daftar kata dicek *dulu* tanpa AI (skripsi, tugas kuliah, makalah, push rank, joki, followers, dst.). Jika cocok, brief ditolak dengan pesan alasan. AI juga diminta menandai indikasi joki yang tidak tertangkap daftar kata.
   - **Butir yang kurang:** AI memetakan isi brief ke 8 butir template scope (bagian 8) dan mengembalikan daftar butir yang kosong. Klien melihatnya sebagai checklist ("Belum disebut: format file, kuota revisi"), bisa melengkapi, atau tetap memposting.
3. **Papan:** daftar brief terbuka, dengan filter kategori dan kota. Halaman detail brief menampilkan tombol "Ajukan penawaran" untuk freelancer.
4. **Penawaran:** harga total, durasi (hari), kuota revisi, harga per revisi tambahan, satu catatan, dan satu link/gambar portofolio.
5. **Klien memilih satu penawaran.** Brief tertutup dan proyek terbentuk. Butir scope kontrak diisi dari brief + penawaran, lalu freelancer bisa menyunting draft kontrak sebelum dikirim ke klien.

### Fase B — Penjaga Kesepakatan

6. **Kontrak:** berisi 8 butir scope, milestone, kuota revisi, dan harga revisi tambahan. Default milestone 2 tahap (50% konsep dipilih, 50% final), bisa disunting. Kedua pihak menekan "Setuju". Setelah itu kontrak terkunci; perubahan hanya lewat addendum.
7. **Upload hasil per milestone:** freelancer mengunggah gambar (PNG/JPG). Server menyimpan file asli secara privat dan membuat preview ber-watermark (teks diagonal berulang "Sealed · PREVIEW · {nama proyek}", resolusi dikecilkan). File non-gambar (SVG, PDF, ZIP) boleh diunggah sebagai lampiran final; klien hanya melihat nama file dan statusnya terkunci, tanpa preview.
8. **Revisi Terkumpul:** klien menaruh pin di gambar preview (koordinat x,y relatif 0–1) dan mengetik komentar per pin, ditambah catatan umum opsional. Semua dikirim sebagai **satu paket revisi**.
9. **Penjaga Scope (berjalan saat paket revisi dikirim, satu panggilan AI per paket):** setiap pin dan catatan umum diberi label:
   - `revisi` — perbaikan atas deliverable yang disepakati.
   - `di_luar_kesepakatan` — pekerjaan baru (misalnya stiker, padahal kontrak menyebut stiker di "Tidak termasuk"). Disertai alasan singkat yang merujuk butir kontrak dan **usulan harga** berdasarkan harga penawaran freelancer itu sendiri.
   
   Paket berlabel `revisi` mengurangi kuota sebesar 1 putaran (satu paket = satu putaran, berapa pun jumlah pinnya). Jika kuota sudah habis, putaran itu dikenai harga revisi tambahan dari kontrak.
10. **Konfirmasi freelancer:** freelancer melihat label AI sebagai saran. Ia bisa mengubah label setiap item dan menetapkan harga final, lalu mengirimkannya ke klien. AI tidak pernah mengirim apa pun langsung ke klien.
11. **Persetujuan klien:** untuk item di luar kesepakatan dan revisi berbayar, klien memilih **Setuju** (terbentuk addendum dan tagihan) atau **Tolak** (item dibatalkan dan tercatat). Item `revisi` dalam kuota langsung dikerjakan.
12. **Tagihan QRIS:** tagihan dibuat untuk setiap milestone dan setiap addendum. Klien membuka halaman tagihan dan QR tampil (Midtrans Core API `payment_type: qris`, sandbox). Webhook memverifikasi signature, lalu status berubah menjadi lunas.
13. **Buka file:** ketika **semua tagihan proyek lunas** dan milestone final sudah diunggah, tombol unduh file asli muncul. Unduhan memakai presigned URL berumur pendek yang dibuat API setelah mengecek status. *Usulanku:* unlock dilakukan per proyek, bukan per milestone, karena lebih sederhana dan sesuai alur video.
14. **Paket Bukti:** setiap peristiwa penting ditulis ke `evidence_logs` sebagai rantai hash. Peristiwa itu meliputi kontrak disetujui, file diunggah (beserta sha256 file asli), paket revisi dikirim, label final, addendum disetujui/ditolak, dan tagihan lunas. Rumusnya: `hash = sha256(prev_hash || jenis || payload_json || waktu)`. Halaman Paket Bukti menampilkan linimasa beserta hash, tombol "Verifikasi rantai" (menghitung ulang di server), dan ekspor PDF.

### Aturan detail (diputuskan saat review; ditandai "usulanku")

- **Milestone dan tagihan (usulanku):** freelancer mengunggah hasil lalu menekan "Kirim milestone". Klien menekan "Setujui milestone". Untuk milestone konsep, klien sekaligus memilih satu gambar sebagai konsep terpilih; tidak ada layar terpisah, cukup tombol "Pilih" di setiap preview. Persetujuan itu menerbitkan tagihan milestone tersebut. Milestone berikutnya bisa dikerjakan sebelum tagihan sebelumnya lunas.
- **Satu QR untuk beberapa tagihan (usulanku):** halaman tagihan menampilkan semua tagihan yang belum lunas, dan klien membayar sekaligus dengan satu QR (satu order Midtrans → banyak `invoices`). Di video, milestone 1 dibayar di luar kamera; di akhir, satu QR melunasi milestone final + addendum stiker.
- **Kuota revisi per proyek (usulanku):** kuota berlaku untuk seluruh proyek, bukan per milestone. Setiap paket revisi terikat ke satu file (versi) yang di-pin.
- **Paket campuran (usulanku):** paket memakai 1 putaran jika minimal satu item berlabel final `revisi`. Item `di_luar_kesepakatan` tidak memakai kuota. Jika kuota sudah habis, biaya revisi tambahan menjadi satu item addendum per paket, dan ditagih lewat jalur addendum yang sama.
- **Addendum menambah deliverable (usulanku):** addendum yang disetujui menambah butir ke milestone final. File asli terbuka jika semua tagihan lunas **dan** freelancer sudah menekan "Tandai selesai" pada milestone final.

**Jalur pintas:** alurnya mulai dari langkah 6. Freelancer membuat proyek dan mengisi kontrak sendiri, lalu mengirim link.

### Kebijakan non-escrow

Untuk lomba, dipakai satu akun sandbox Midtrans. README dan pitch menyatakan bahwa versi produksi memakai model sub-akun/split per freelancer, sehingga dana tidak pernah singgah di rekening Sealed. UI tidak menampilkan saldo, dompet, atau "dana ditahan".

## 8. Template scope (bentuk kontrak)

Diambil dari sheet "Template Scope (Logo)". Kontrak setiap proyek berisi 8 butir ini sebagai field terstruktur (teks), dan butir ini menjadi acuan Penjaga Scope:

| Butir | Contoh (logo) |
|---|---|
| Hasil akhir (deliverable) | 1 logo final + variasi hitam-putih |
| Jumlah konsep awal | 3 konsep, klien memilih 1 |
| Format dan ukuran | PNG transparan, SVG, 3000×3000 px |
| Kuota revisi | 3 kali; berikutnya Rp50.000/putaran |
| Milestone dan pembayaran | 50% setelah konsep dipilih, 50% setelah final |
| Tenggat | 7 hari kerja |
| Tidak termasuk | Kartu nama, stiker, kemasan, mockup tambahan |
| Hak penggunaan | Hak pakai penuh untuk klien setelah lunas |

Ketiga kategori MVP mendapat isi default masing-masing untuk butir-butir ini. Isinya disusun builder dengan pola yang sama.

## 9. Naskah demo (acuan uji ujung ke ujung)

Durasi 3–5 menit, satu proyek:
1. Masalah (30 dtk), termasuk satu angka dari survei freelancer.
2. UMKM kopi memposting brief logo. AI menandai butir yang kurang, tiga freelancer menawar, klien memilih (45 dtk).
3. Preview ber-watermark, revisi dengan pin, kuota "2 dari 3" (90 dtk).
4. Klien menulis "sekalian desain stiker". Penjaga Scope menandainya di luar kesepakatan + Rp150.000, freelancer mengonfirmasi, klien setuju, addendum tercatat (45 dtk).
5. Bayar QRIS sandbox, watermark hilang, file asli terunduh, Paket Bukti diekspor (30 dtk).
6. Pembeda dari pesaing dan kaitan SDG 8 (30 dtk).

Data seed menyediakan akun klien, tiga freelancer berportofolio, dan brief contoh.

### Mode coba untuk juri (diputuskan user)

- **Tombol "Coba demo"** di beranda: setiap pengunjung mendapat **salinan baru** proyek demo milik sendiri (klien + freelancer demo, brief, penawaran, kontrak, dan upload contoh), sehingga juri tidak saling bertabrakan. Pengunjung bisa berpindah peran (klien ↔ freelancer) di proyek salinannya. Salinan lama dihapus otomatis, misalnya setelah 24 jam (usulanku).
- **Tombol "Simulasikan bayar"** di halaman tagihan, **hanya muncul saat `PAYMENT_MODE=sandbox`**. Tombol ini memanggil jalur pelunasan yang sama dengan webhook (status lunas, catatan di Paket Bukti, aturan unlock), jadi tidak ada jalan pintas yang membuka file tanpa status lunas. QR Midtrans sandbox tetap tampil di sebelahnya.
- Halaman tagihan memasang label jelas: "Mode uji (sandbox), tidak ada uang sungguhan". README dan video menjelaskan alasannya: mode produksi butuh verifikasi merchant, dan versi produksi memakai sub-akun per freelancer. Rulebook tidak mengatur soal payment gateway.
- README mencantumkan cara memakai mode coba.

## 10. Data inti

`users`, `freelancer_profiles`, `briefs`, `offers`, `projects` (+ `client_token_hash`), `contract_items` (atau kolom kontrak di `projects`), `milestones`, `files` (original_key, preview_key, sha256), `revision_rounds`, `revision_pins`, `scope_items` (label AI, label final, harga usulan/final, status), `addendums`, `invoices` (milestone_id atau addendum_id, gateway_order_id, status), `evidence_logs` (prev_hash, hash). Builder bebas menormalisasi detailnya.

## 11. AI

- Dua tugas: **pemeriksaan brief** dan **Penjaga Scope**. Keduanya meminta output JSON terstruktur yang divalidasi oleh API, dan semua prompt berbahasa Indonesia.
- Input Penjaga Scope: 8 butir kontrak, addendum yang sudah ada, harga penawaran, sisa kuota, serta daftar item (pin dan catatan).
- **Cadangan bila AI gagal atau timeout:** pemeriksaan brief jatuh ke filter kata + cek field kosong secara sederhana. Penjaga Scope jatuh ke label `revisi` untuk semua item, dengan pesan "AI tidak tersedia, silakan beri label manual". Kontrak tetap bisa disunting freelancer di langkah 10, jadi alur tidak pernah macet.
- Panggilan AI dibatasi per proyek dan per brief (misalnya maks 20/proyek) untuk menjaga kuota selama penjurian.
- Penyedia LLM (Gemini atau Claude) diserahkan ke builder, dengan mempertimbangkan biaya dan kuota gratis.

## 12. Keamanan

- Password di-hash dengan argon2. Cookie sesi httpOnly, Secure, SameSite=Lax.
- Token proyek klien disimpan dalam bentuk hash. Seluruh rute `/p/{token}` hanya bisa membaca dan mengubah data proyek itu.
- File asli tidak pernah mendapat URL sebelum semua tagihan lunas. Pengecekan dilakukan di API setiap kali presigned URL dibuat.
- Webhook Midtrans diverifikasi dengan `signature_key` (SHA512 dari order_id + status_code + gross_amount + server key) dan dibuat idempoten.
- Validasi upload: tipe dan ukuran (misalnya maks 20 MB).
- `.env.example` di-commit, `.env` tidak.

## 13. Jadwal (dimampatkan, 4–18 Des)

| Tanggal | A: backend + pembayaran | B: frontend/UI | C: AI, data, video |
|---|---|---|---|
| 4–5 Des | Monorepo, docker-compose, skema + migrasi, auth | Design system, layout, halaman auth | Survei freelancer, prompt pemeriksaan brief |
| 6–8 Des | Brief, penawaran, proyek, kontrak, token klien | Papan Brief, form brief, form penawaran, halaman kontrak | Endpoint pemeriksaan brief + filter joki, prompt Penjaga Scope |
| 9–11 Des | Upload + watermark, revisi + kuota, scope items, addendum | Viewer pin, halaman proyek klien, konfirmasi label | Penjaga Scope + uji akurasi, evidence log |
| 12–13 Des | QRIS sandbox, webhook, unlock file, "Simulasikan bayar", kloning "Coba demo" | Halaman tagihan, addendum, Paket Bukti, tombol Coba demo | Ekspor PDF Paket Bukti, data seed demo |
| **13 Des** | **Fitur dibekukan** | | |
| 14–15 Des | Deploy VPS, uji dari jaringan seluler, perbaikan bug | Responsif mobile, polish | Naskah video |
| 16–17 Des | Bug fix, README | Bug fix | Rekam + edit video |
| 18 Des | Cek semua link, submit < 23.59 | Cek di HP | Unggah video (akses viewer) |

Deploy pertama ke VPS sudah dilakukan pada **8 Des** (walau masih kosong), supaya masalah hosting ketahuan lebih awal.

## 14. Diserahkan ke builder

- Library Rust final, struktur modul API, dan bentuk endpoint.
- Bentuk persis skema (selama mencakup bagian 10).
- Penyedia LLM dan teks prompt.
- Cara membuat PDF Paket Bukti (misalnya halaman cetak Next.js atau library PDF).
- Desain visual, selama tidak memakai template.
- Isi default template scope untuk ilustrasi dan edit foto produk.
