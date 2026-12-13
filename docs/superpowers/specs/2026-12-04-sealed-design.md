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
- Moderasi Kategori: Kategori baru dibuat Klien tanpa peninjauan; penonaktifan lewat SQL operator (lihat ADR 0008).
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
  docker-compose.yml   postgres, garage, api, web
  docs/
```

- **Next.js memanggil API dari server** (server components / route handlers). Sesi login berupa cookie httpOnly yang dikeluarkan API. *Usulanku:* web dan API berada di satu domain lewat reverse proxy (misalnya `/api/*` ke Axum) supaya cookie sederhana dan tidak perlu mengurus CORS.
- **Storage:** Garage (S3-compatible, Rust) satu node dengan `replication_factor = 1`, dipakai di lokal dan VPS, dengan bucket privat. Dipilih ketimbang RustFS karena Garage sudah stabil (rilis 1.x) dan ringan di RAM, sedangkan web harus hidup sampai Januari 2027. Konsekuensinya: client S3 memakai path-style dan region `garage`, dan Garage tidak membuat bucket/kunci dari env, jadi perlu skrip bootstrap sekali jalan (`garage layout assign` + `layout apply`, `bucket create`, `key create`, `bucket allow`) yang idempoten. Dua objek per upload: `original/` (tidak pernah dilayani langsung) dan `preview/` (sudah ber-watermark). Preview juga disajikan lewat presigned URL berumur pendek. Endpoint S3 Garage diekspos lewat Caddy di host publik, dan API menandatangani presigned URL dengan host publik itu (signature SigV4 mengikat host).
- **Hosting:** satu VPS dengan Docker Compose dan reverse proxy ber-TLS (Caddy). *Usulanku*, builder boleh mengganti.

Library Rust yang disarankan (keputusan akhir di tangan builder): `axum`, `sqlx`, `tokio`, `argon2` (password), `image` + `imageproc` + `ab_glyph` (watermark), `sha2` (hash), `aws-sdk-s3` atau `rust-s3` (Garage + presign), `reqwest` (Midtrans dan LLM), `serde`, `uuid`, `rand` (token).

## 6. Pengguna dan akses

- **Freelancer:** punya akun (email + password). Profil berisi nama, kota, kategori, dan portofolio (beberapa gambar atau link).
- **Klien:** punya akun untuk memposting brief dan memilih penawaran. Setelah proyek terbentuk, klien mengakses proyek lewat **link token** `/p/{token}` tanpa login. Token berupa 32 byte acak (base64url) dan disimpan hashed di DB.
- **Jalur pintas:** freelancer membuat proyek sendiri (klien dari WhatsApp). Ia mengisi data klien (nama, no. WA opsional) dan butir scope, lalu mengirim link `/p/{token}` ke klien. Klien jalur ini tidak perlu akun.
- Persetujuan klien (kontrak, paket revisi, addendum) dicatat dengan identitas "pemegang link proyek", ditambah nama yang diketik klien saat menyetujui kontrak pertama kali.

## 7. Alur dan perilaku

### Fase A — Papan Brief (tipis)

1. **Posting brief:** kategori (tiga awal: **Desain grafis, Ilustrasi, Edit foto produk**; Klien bisa menambah Kategori baru lewat "Kategori lain…", lihat ADR 0008), judul, deskripsi, anggaran (angka), tenggat (tanggal), dan kota. Klien boleh melampirkan 0–3 **Gambar referensi** PNG/JPG (logo lama, moodboard, foto produk) dengan catatan agar tidak mengunggah data pribadi, karena Papan Brief dilihat semua Freelancer. Server membuat thumbnail ±600px untuk kartu Papan; detail Brief menampilkan galerinya. Gambar tidak ikut pemeriksaan AI (pemeriksaan hanya membaca teks). Presigned URL gambar berumur 1 jam dan dibuat ulang setiap daftar atau detail dimuat (issue #154).
2. **Pemeriksaan brief (satu panggilan AI saat submit):**
   - **Filter joki:** daftar kata dicek *dulu* tanpa AI (skripsi, tugas kuliah, makalah, push rank, joki, followers, dst.). Jika cocok, brief ditolak dengan pesan alasan. AI juga diminta menandai indikasi joki yang tidak tertangkap daftar kata; jika AI menandainya, brief juga ditolak dengan alasan dari AI, tanpa override.
   - **Butir yang kurang:** AI memetakan isi brief ke 8 butir template scope (bagian 8) dan mengembalikan daftar butir yang kosong. Klien melihatnya sebagai checklist ("Belum disebut: format file, kuota revisi"), bisa melengkapi, atau tetap memposting.
3. **Papan:** daftar brief terbuka, dengan filter kategori dan kota. Halaman detail brief menampilkan tombol "Ajukan penawaran" untuk freelancer.
4. **Penawaran:** harga total, durasi (hari), kuota revisi, harga per revisi tambahan, satu catatan, dan satu link/gambar portofolio.
5. **Klien memilih satu penawaran.** Brief tertutup dan proyek terbentuk. Butir scope kontrak diisi dari brief + penawaran, lalu freelancer bisa menyunting draft kontrak sebelum dikirim ke klien.

### Fase B — Penjaga Kesepakatan

6. **Kontrak:** berisi 8 butir scope, milestone, kuota revisi, dan harga revisi tambahan. Default milestone 2 tahap (50% konsep dipilih, 50% final), bisa disunting. "Kirim kontrak" oleh Freelancer dihitung sebagai persetujuan Freelancer, dan sejak itu kontrak hanya bisa dibaca. Sebelum Klien setuju, Freelancer boleh "Tarik kembali" untuk menyunting. Persetujuan Klien langsung mengunci kontrak; perubahan setelahnya hanya lewat Addendum.
7. **Upload hasil per milestone:** freelancer mengunggah gambar (PNG/JPG). Server menyimpan file asli secara privat dan membuat preview ber-watermark (teks diagonal berulang "Sealed · PREVIEW · {nama proyek}", resolusi dikecilkan). File non-gambar (SVG, PDF, ZIP) boleh diunggah sebagai lampiran final; klien hanya melihat nama file dan statusnya terkunci, tanpa preview.
8. **Paket Revisi:** Klien menaruh pin di gambar preview (koordinat x,y relatif 0–1) dan mengetik komentar per pin, ditambah catatan umum opsional. Setiap pin atau catatan adalah satu **Permintaan**. Semuanya dikirim sekaligus sebagai **satu Paket Revisi**. Paket hanya bisa dikirim untuk Milestone berstatus `submitted`, dan pin-nya boleh tersebar di beberapa file dalam Milestone itu.
9. **Penjaga Scope (async, satu panggilan AI per paket):** setelah Paket Revisi tersimpan, API menjalankan AI lewat `tokio::spawn`, dan Klien langsung melihat "Terkirim". Setiap Permintaan diberi label:
   - `in_scope`: perbaikan atas deliverable yang disepakati.
   - `out_of_scope`: pekerjaan baru (misalnya stiker, padahal kontrak menyebut stiker di "Tidak termasuk"). Disertai alasan singkat yang merujuk butir kontrak dan **usulan harga** yang dibulatkan ke Rp10.000. Harga diusulkan AI berdasarkan harga penawaran, butir kontrak, dan isi Permintaan; tidak ada rumus di kode.

   Paket yang punya minimal satu Permintaan `in_scope` memakai 1 **Putaran** dari kuota (satu paket = satu Putaran, berapa pun jumlah pinnya). Jika kuota sudah habis, Putaran itu dikenai harga revisi tambahan dari kontrak.
10. **Konfirmasi Freelancer:** Freelancer melihat label AI sebagai saran. Ia bisa mengubah label setiap Permintaan dan menetapkan harga final, lalu mengirimkannya ke Klien. AI tidak pernah mengirim apa pun langsung ke Klien. Klien hanya melihat label final, alasan, dan harga final; label asli AI hanya tampil di sisi Freelancer dan di Paket Bukti.
11. **Persetujuan Klien:** untuk Permintaan `out_of_scope` dan biaya Putaran tambahan, Klien memilih **Setuju** atau **Tolak** per item. Jika minimal satu item disetujui, terbentuk **satu Addendum** untuk paket itu beserta satu Tagihan. Item yang ditolak berstatus `rejected` dan tercatat di Paket Bukti. Jika biaya Putaran tambahan ditolak, semua Permintaan `in_scope` di paket itu ikut `rejected` dan Putaran tidak terpakai. Jika semua Permintaan `in_scope` dan kuota masih ada, langkah ini dilewati.
12. **Tagihan dan Pembayaran QRIS:** satu Tagihan dibuat untuk setiap Milestone dan setiap Addendum. Satu **Pembayaran** (satu QR, satu order Midtrans) melunasi semua Tagihan milik satu Milestone, termasuk Tagihan Addendum yang menempel padanya. Nominal dikunci saat QR dibuat. Klien membuka halaman tagihan dan QR tampil (Midtrans Core API `payment_type: qris`, sandbox). Webhook memverifikasi signature, lalu status berubah menjadi lunas.
13. **Buka file:** ketika **Milestone final disetujui Klien dan semua Tagihan proyek lunas**, tombol unduh file asli muncul. Unduhan memakai presigned URL berumur pendek yang dibuat API setelah mengecek status. Unlock dilakukan per proyek, bukan per Milestone.
14. **Paket Bukti:** setiap peristiwa penting ditulis ke `evidence_logs` sebagai rantai hash. Peristiwa itu meliputi kontrak disetujui, file diunggah (beserta sha256 file asli), paket revisi dikirim, label final, addendum disetujui/ditolak, dan tagihan lunas. Rumusnya: `hash = sha256(prev_hash || kind || payload_json || created_at)`. Rantai dibuat per proyek, bukan global. Halaman Paket Bukti menampilkan linimasa beserta hash, tombol "Verifikasi rantai" (menghitung ulang di server), dan ekspor PDF.

### Aturan detail (diputuskan saat review; ditandai "usulanku")

- **Status Milestone:** `in_progress → submitted → approved`. Freelancer mengunggah hasil lalu menekan "Kirim milestone". Klien hanya bisa menyetujui atau mengirim Paket Revisi saat statusnya `submitted`. Setelah Paket Revisi selesai, status kembali ke `in_progress`. Status `approved` mengunci Milestone. Untuk Milestone konsep, Klien sekaligus memilih satu gambar sebagai konsep terpilih lewat tombol "Pilih" di setiap preview, tanpa layar terpisah. Persetujuan menerbitkan Tagihan Milestone itu. Milestone berikutnya bisa dikerjakan sebelum Tagihan sebelumnya lunas.
- **Status Paket Revisi:** `awaiting_label → awaiting_freelancer → awaiting_client → done`. Jika semua Permintaan `in_scope` dan kuota masih ada, status melompat dari `awaiting_freelancer` ke `done`. Saat API start, paket yang masih `awaiting_label` langsung diberi label cadangan.
- **Pembayaran per Milestone:** halaman tagihan mengelompokkan Tagihan per Milestone. Di video, Milestone konsep dibayar di luar kamera; di akhir, satu QR melunasi Milestone final + Addendum stiker.
- **Kuota per proyek:** kuota Putaran berlaku untuk seluruh proyek, bukan per Milestone.
- **Paket campuran:** paket memakai 1 Putaran jika minimal satu Permintaan berlabel final `in_scope`. Permintaan `out_of_scope` tidak memakai kuota. Jika kuota sudah habis, biaya Putaran tambahan menjadi satu item di Addendum paket itu.
- **Addendum menempel ke Milestone:** Addendum menempel ke Milestone tempat Paket Revisinya dikirim, dan menambah butir ke Milestone itu. Klien baru bisa menyetujui Milestone setelah butir Addendum dikirim.
- **Semua aksi Klien lewat `/p/{token}`:** Klien yang punya akun melihat daftar proyek di dashboard, dan setiap proyek menautkan ke link token-nya. Tidak ada jalur aksi kedua.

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

- **Tombol "Coba demo"** di beranda: setiap pengunjung mendapat **Salinan Demo** miliknya sendiri, sehingga juri tidak saling bertabrakan. Salinan dimulai dari brief yang sudah diposting dengan 3 Penawaran; juri memilih penawaran lalu menjalani alur penuh. Brief salinan tidak tampil di Papan publik. Halaman upload Freelancer punya tombol "Pakai gambar contoh". Salinan dihapus otomatis setelah 24 jam.
- **Berpindah peran (diperbarui 13 Des, issue #17):** memilih Penawaran butuh Klien yang login, dan link `/p/{token}` baru ada setelah itu. Karena itu salinan dibuat dengan akun Klien dan tiga akun Freelancer sementara, dan pengunjung mulai dengan sesi cookie Klien. Toggle "Lihat sebagai: Klien | Freelancer" memanggil `POST /api/demo/switch`, yang menukar cookie ke akun lain di salinan yang sama: Freelancer pemilik Penawaran terpilih, atau Klien (diarahkan ke `/p/{token}` bila proyek sudah ada). Akun seed adalah satu salinan permanen, sehingga aturan isolasinya sama.
- **Satu fungsi seed:** `seed_demo()` dipakai untuk data seed awal (akun tetap yang dicantumkan di README) dan untuk Salinan Demo. Data akun seed direset setiap kali API start dan sekali sehari. README menulis: "Untuk mencoba alur penuh, pakai tombol Coba demo; akun seed bisa sudah dipakai juri lain."
- **Tombol "Simulasikan bayar"** di halaman tagihan, **hanya muncul saat `PAYMENT_MODE=sandbox`**. Tombol ini memanggil jalur pelunasan yang sama dengan webhook (status lunas, catatan di Paket Bukti, aturan unlock), jadi tidak ada jalan pintas yang membuka file tanpa status lunas. QR Midtrans sandbox tetap tampil di sebelahnya.
- Halaman tagihan memasang label jelas: "Mode uji (sandbox), tidak ada uang sungguhan". README dan video menjelaskan alasannya: mode produksi butuh verifikasi merchant, dan versi produksi memakai sub-akun per freelancer. Rulebook tidak mengatur soal payment gateway.
- README mencantumkan cara memakai mode coba.

## 10. Data inti

`users` (+ `demo_copy_id`), `demo_copies` (expires_at; NULL untuk akun seed), `categories` (slug, label, isi default butir scope, `is_active`), `freelancer_profiles`, `briefs`, `brief_images` (original_key, thumbnail_key, posisi 0–2), `offers`, `projects` (+ `client_token_hash`), `contract_items` (atau kolom kontrak di `projects`), `milestones`, `files` (original_key, preview_key, sha256), `revision_rounds`, `revision_pins`, `scope_items` (label AI, label final, harga usulan/final, status), `addendums`, `invoices` (milestone_id atau addendum_id, gateway_order_id, status), `evidence_logs` (prev_hash, hash). Builder bebas menormalisasi detailnya.

## 11. AI

- Dua tugas: **pemeriksaan brief** dan **Penjaga Scope**. Keduanya meminta output JSON terstruktur yang divalidasi oleh API, dan semua prompt berbahasa Indonesia.
- Input Penjaga Scope: 8 butir kontrak, addendum yang sudah ada, harga penawaran, sisa kuota, serta daftar item (pin dan catatan).
- **Cadangan bila AI gagal atau timeout:** pemeriksaan brief jatuh ke filter kata + cek field kosong secara sederhana. Penjaga Scope jatuh ke label `in_scope` untuk semua Permintaan dengan harga kosong (wajib diisi Freelancer bila labelnya diubah), dengan pesan "AI tidak tersedia, silakan beri label manual". Label tetap bisa disunting Freelancer di langkah 10, jadi alur tidak pernah macet.
- **Penjaga Scope async lewat `tokio::spawn`, bukan message broker (Kafka dsb.):** bebannya hanya satu panggilan per Paket Revisi, VPS-nya satu, dan tim harus bisa menjelaskan setiap komponen. Status disimpan di Postgres (lihat Status Paket Revisi).
- Panggilan AI dibatasi per proyek dan per brief (misalnya maks 20/proyek) untuk menjaga kuota selama penjurian.
- Penyedia LLM (Gemini atau Claude) diserahkan ke builder, dengan mempertimbangkan biaya dan kuota gratis.

## 12. Keamanan

- Password di-hash dengan argon2. Cookie sesi httpOnly, Secure, SameSite=Lax.
- Token proyek klien disimpan dalam bentuk hash. Seluruh rute `/p/{token}` hanya bisa membaca dan mengubah data proyek itu.
- Risiko yang diterima untuk lomba: siapa pun yang memegang link bisa bertindak sebagai Klien. Tidak ada fitur ganti token; README mencatatnya sebagai pekerjaan produksi.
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
