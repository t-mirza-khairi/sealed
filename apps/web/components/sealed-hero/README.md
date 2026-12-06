# Hero landing Sealed

Hero di halaman `/` menceritakan satu proyek contoh, "Logo kedai Kopi Senja", dalam 11 tahap dari Brief sampai Paket Bukti. Adegan 3D dirender three.js (`@react-three/fiber` dan `@react-three/drei`) mengikuti scroll native, dengan poster WebP statis sebagai jalur cadangan sebelum canvas siap, saat WebGL tidak tersedia, dan saat `prefers-reduced-motion`. Spec lengkapnya ada di issue #45 (lanjutan dari #33) dan keputusan arsitekturnya di [ADR 0006](../../../docs/adr/0006-hero-threejs-dan-poster.md).

## Install dan jalankan

Dari `apps/web`:

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # tes timeline, pose, poster, material, tema (node --test)
npm run typecheck
npm run build
```

Lewat docker-compose penuh, jalankan `docker compose up web` dari root repo. Hero tidak memanggil API, jadi `npm run dev` saja sudah cukup.

Dependensi hero: `three`, `@react-three/fiber`, dan `@react-three/drei` (dimuat dinamis tanpa SSR lewat `HeroCanvas.tsx`); `motion` untuk scroll, spring, dan transform; `lenis` untuk smooth scroll yang mati saat reduced-motion; `lucide-react` untuk ikon; serta `qrcode` untuk QR yang hanya dirender di server.

## Mengubah timing

Semua waktu ada di `timeline.ts`. Komponen 3D dan `pose.ts` membaca rentang lewat nama, jadi kamu cukup mengubah angkanya di satu tempat.

- **`RANGES`**: rentang gerak per elemen, berupa `[mulai, selesai]` pada progress scroll `p` (0–1). Contohnya `contract.stamp: [0.25, 0.29]`, yaitu stempel Terkunci mendarat di antara 25% dan 29% panjang section.
- **`restAt`** di tiap `STEPS`: titik saat gerak utama tahap selesai. Titik indikator mendarat di sini, dan kamera desktop diam di bidikan tahap itu dari `restAt` sampai tahap berikutnya.
- **`DESKTOP_SHOTS`** di `pose.ts`: satu bidikan kamera desktop per tahap (titik fokus, dorongan, sudut). Mobile dan reduced-motion tetap memakai kamera drift lama agar kartu muat di 375px.
- **`STEPS`**: 11 tahap dengan `captionAt` (ambang ganti caption dan tujuan klik titik indikator) beserta teks caption. Ambang caption terpisah dari rentang gerak.
- **Panjang total cerita**: diatur tinggi section di `SealedHero.tsx` (700vh di desktop, 550vh di bawah 768px). Section yang lebih tinggi membuat semua tahap lebih lambat tanpa mengubah urutannya.
- **Rasa scroll**: progress dibaca langsung dari scroll; kehalusannya hanya dari Lenis (`lib/smooth-scroll.tsx`), tanpa spring kedua.

Setelah mengubah angka, jalankan `npm test`. Beberapa tes sengaja mengunci aturan cerita:

- `timeline.test.ts` memeriksa bahwa semua rentang ada di 0–1, dan bahwa ambang `captionAt` sama dengan tabel brief. Bila ambang sengaja diubah, perbarui daftar ambang di tes itu.
- `pose.test.ts` dan `three/*.test.ts` memeriksa urutan cerita, proyeksi three.js, kontras WCAG AA, dan posisi kartu mobile di layar 375px. Yang paling penting: pill "File asli terbuka" tidak pernah terlihat sebelum stempel Lunas selesai. Ini cermin garis keras "file asli hanya keluar setelah lunas", jadi jangan ubah tes ini supaya lolos. Perbaiki rentangnya.
- Bila `RANGES` atau `STEPS` mengubah pose akhir tiap tahap, perbarui juga poster statisnya (lihat bagian **Membuat ulang poster**).

## Mengganti konten Kopi Senja dengan data asli

Konten contoh ditulis langsung di modul 3D hero. Hero sengaja tidak mengambil data dari API (lihat Out of Scope di #45).

| Konten | File |
|---|---|
| Judul Brief, kebutuhan pekerjaan, anggaran, tenggat, Klien (`BRIEF_CONTENT`) | `three/stageCopy.ts` (dirender `BriefCard3D.tsx`) |
| Tiga Penawaran (harga · Putaran) dan yang dipilih (`OFFERS_CONTENT`, `picked`) | `three/stageCopy.ts` (dirender `OfferCards3D.tsx`) |
| Gambar dan nama di preview | `three/PreviewCard3D.tsx` dan `three/previewLayout.ts` |
| Kop, judul, pasal, kuota Putaran, Milestone, dan pihak penanda tangan Kontrak (`CONTRACT_CONTENT`) | `three/stageCopy.ts` (dirender `ContractCard3D.tsx`) |
| Judul & nominal Addendum, Pembayaran & rincian Tagihan, Paket Bukti | `three/stageCopy.ts` (dirender `AddendumCard3D.tsx`, `InvoiceCard3D.tsx`, `EvidenceCard3D.tsx`) |
| Isi QR (`DEMO_QR_PAYLOAD` / `SEALED-DEMO-INV-0001`) | `three/stageCopy.ts`, `lib/hero-qr.ts`, dan `app/page.tsx` |
| Caption tahap | `STEPS` di `timeline.ts` |
| Judul `<h1>` dan subjudul | `SealedHero.tsx` |
| Deskripsi sr-only alur dan benda nyata | `srSummary.ts` (dirender di `app/page.tsx`, tampil lewat `SealedHero.tsx`) |

Saat mengganti konten:

- **Angka harus konsisten.** Nominal Pembayaran sama dengan jumlah rincian Tagihan (sekarang Rp600.000 + Rp150.000 = Rp750.000), dan nominal Addendum sama dengan Tagihan Addendum. Deskripsi sr-only di `srSummary.ts` mengambil angka dari `INVOICE_CONTENT` secara otomatis.
- **Pakai istilah GLOSSARY persis**, misalnya Permintaan (bukan "pin revisi") dan Putaran.
- **Tetap non-escrow.** Teks hanya bicara Tagihan dan Pembayaran, tanpa saldo atau dana ditahan.
- **Ukuran kartu ada di `CARD_BOXES` di `pose.ts`.** Teks yang lebih panjang mungkin butuh kotak yang lebih besar. Jalankan `npm test` sesudahnya, karena tes mobile memeriksa semua kartu tetap muat di layar 375px.
- **QR tetap dibuat di server.** Isinya berupa string demo, bukan link pembayaran sungguhan.
- **Buat ulang poster setelah konten atau tema berubah**, agar poster cadangan tetap seragam dengan adegan 3D.

## Benda nyata

Kartu di adegan dibuat sebagai benda fisik dari geometri dan texture yang digambar di kode, bukan foto, gambar hasil AI, atau model glTF (lihat ADR 0006). Kontrak menjadi acuan gaya:

- **Lembar kertas:** `createCurledPaperGeometry` di `three/paperMaterial.ts` membuat lembar bersudut tajam dan bersegmen yang tepi bawahnya melengkung (`paperCurlZ`), dengan tebal yang sama dengan kartu lain; serat dan roughness diatur `PAPER_FINISH` (bawaan `matte`). Aktifkan lewat prop `curl` di `PaperCard3D`. Taruh teks atau tinta di dekat tepi bawah dengan z dari `paperCurlZ` agar tidak tenggelam di lengkungan.
- **Cetakan foto:** Preview memakai lembar melengkung yang sama dengan `finish="photo"` (`PAPER_FINISH` di `three/paperMaterial.ts`) dan sudut tajam. Gambar beserta watermark, pin Permintaan, dan segel lilin ada di bagian yang rata; keterangan di margin bawah memakai z dari `previewFrontZ`.
- **Amplop Penawaran:** `three/envelope.ts` memuat ukuran amplop (`ENVELOPE`), geometri kantong bertakik dan lidah amplop, serta `slipCenterY`. `CARD_BOXES.offers` adalah badan amplop; slip yang dipilih naik keluar mengikuti `ringOpacity` pose, jadi `RANGES` tidak berubah. Warnanya token `envelope`, `envelopeFlap`, dan `envelopeInner`.
- **Tanda tangan:** `createSignatureGeometry(seed, ...)` di `three/signature.ts` membuat goresan tinta prosedural yang deterministik dari `seed`. Ganti `seed` di `CONTRACT_CONTENT.signatures` untuk bentuk lain.
- **Warna:** tinta tanda tangan memakai token `signatureInk` di `three/theme.ts` (terang dan gelap, kontras ≥ 4.5:1 terhadap kertas, dijaga tes).
- **Stempel dan segel:** stempel Terkunci dan Lunas memakai tinta biru `stampInk`; segel lilin memakai emboss dua setengah lingkaran logo sealed (`createWaxEmblemGeometry`).
- **Mode gelap:** hanya ruangan yang gelap (meja, cahaya, bayangan, chip UI). Kertas, amplop, map, dan papan gabus tetap berwarna seperti mode terang, karena benda nyata tidak berubah warna.
- **Ukuran:** Kontrak dan Addendum memakai rasio A4 di `CARD_BOXES`; struk Pembayaran memanjang ke bawah di `CARD_BOXES.invoice`.
- **Brief:** lembar memo (`CARD_BOXES.brief`) disematkan di papan gabus berbingkai (`BRIEF_BOARD_BOX` di `pose.ts`). Geometri papan, bingkai, peniti, dan butiran gabus ada di `three/briefGeometry.ts`; warnanya dari token `cork`, `boardWood`, dan `pinHead`.
- **Addendum ter-staples:** lembar Addendum menempel di depan Kontrak; posisinya diturunkan dari pose Kontrak (`stapledOn` di `pose.ts`), jadi menggeser Kontrak ikut menggeser Addendum. Staples logam dibuat `createStapleGeometry` di `three/stapleGeometry.ts`, ditaruh di `ADDENDUM_STAPLE`, dengan warna token `stapleMetal`.
- **Struk thermal:** prop `finish="thermal"` di `PaperCard3D` memberi tepi atas dan bawah bergerigi, serat `generateThermalTextureData` yang lebih licin daripada kertas katun, dan token `thermal*` di `three/theme.ts` (kontras ≥ 4.5:1, dijaga `three/receipt.test.ts`).
- **Map Paket Bukti:** `three/folder.ts` memuat ukuran map (`FOLDER`), panel belakang bertab, sampul depan, dan posisi tiga dokumen terselip (Kontrak, Addendum, struk Pembayaran). Labelnya dari `EVIDENCE_CONTENT`; warnanya token `folder` dan `folderBack` (kontras tinta ≥ 4.5:1, dijaga `three/folder.test.ts`).

## Membuat ulang poster

22 poster WebP berlatar transparan (`step-01-light.webp`..`step-11-dark.webp`) disimpan di `apps/web/public/hero-posters/`. Poster dirender dari adegan three.js itu sendiri lewat rute dev-only `/hero-poster?step=0..10` (`notFound()` di production) pada ukuran `880×560` @ `1.5x` (1320×840).

Jalankan dari `apps/web` (membutuhkan Google Chrome / Chromium lokal):

```bash
npm run capture:posters
```

Variabel opsional: `CHROME_PATH` (path binary Chrome/Chromium), `BASE_URL` (pakai server dev yang sudah berjalan), `PORT` (default `3100`), dan `CDP_PORT` (default `9231`). Setelah selesai, jalankan `npm test` — `posters.test.ts` memverifikasi ke-22 file ada, bertipe `RIFF/WEBP`, dan memiliki kanal alpha (`VP8X`).
