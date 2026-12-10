# Hero landing Sealed

Hero di halaman `/` menceritakan satu proyek contoh, "Logo kedai Kopi Senja", dalam 11 tahap dari Brief sampai Paket Bukti menggunakan tata letak **Varian B (`Split Galeri`)** yang terkunci di **Light Mode** seragam dengan `/login`. Adegan 3D dirender three.js (`@react-three/fiber` dan `@react-three/drei`) di atas meja studio horizontal mengikuti scroll native, dengan **12 poster WebP terang** berkanal alpha sebagai jalur cadangan sebelum canvas siap, saat WebGL tidak tersedia, dan saat `prefers-reduced-motion`. Spec redesign ada di issue #105 (#106, #107, #108) dan keputusan arsitekturnya di [ADR 0006](../../../docs/adr/0006-hero-threejs-dan-poster.md).

## Install dan jalankan

Dari `apps/web`:

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # tes timeline, pose, overlay, poster, material, tema (node --test)
npm run typecheck
npm run build
```

Lewat docker-compose penuh, jalankan `docker compose up web` dari root repo. Hero tidak memanggil API, jadi `npm run dev` saja sudah cukup.

Dependensi hero: `three`, `@react-three/fiber`, dan `@react-three/drei` (dimuat dinamis tanpa SSR lewat `HeroCanvas.tsx`); `motion` untuk scroll dan transform; `lenis` untuk smooth scroll yang mati saat reduced-motion; `lucide-react` untuk ikon; serta `qrcode` untuk QR yang hanya dirender di server.

## Tata letak Varian B (`Split Galeri`) dan aksesibilitas

- **Desktop (`>= 768px`):** Pada `p = 0`, kartu intro *frosted vellum* (`.introVellumCard` + aksen `.introScrollDot`) terpusat vertikal di kiri berdampingan dengan ruang atelier 3D utuh di kanan di atas lengkung konsentris teal (`ConcentricArcs.tsx`). Saat scroll melewati `INTRO_SCROLL_THRESHOLD` (`p > 0.042`, diatur di `heroOverlay.ts`), kartu intro meluncur keluar dengan `inert` + `aria-hidden` agar bebas *ghost keyboard focus*, sementara HUD atas ringkas (`aria-live="polite"`, nomor tahap `tabular-nums` berlebar `min-w-[4.2ch]`, teks `>= 12px`, tombol cepat `Masuk`/`Daftar`) dan rail tahap vertikal kanan (`ProgressRail.tsx`) muncul dan menjadi focusable.
- **Mobile (`< 768px`):** Intro berada di kanopi atas terang (`.topStudioCanopy`) yang menciut dengan `inert` + `aria-hidden` saat scroll, prop sudut meja disembunyikan agar kartu cerita bebas halangan di tengah meja, dan bar CTA pill `Daftar`/`Masuk` (`min-h-[46px]`) tetap terjangkau di zona jempol bawah.
- **Outro non-escrow:** Tepian bawah hero memakai gradasi `.heroExitMask` yang menyambung mulus tanpa garis potong keras menuju kartu putih terpusat (`.elevatedCard`) di atas lengkung konsentris teal (`OutroSection.tsx`), dengan animasi masuk `outroEditorialLift` + `outroLineGlideUp` (menghormati `prefers-reduced-motion`), salinan domain `GLOSSARY.md` (`HERO_COPY` & `OUTRO_BODY_LINES`), catatan Klien tak perlu membuat akun, dan tanpa istilah escrow (`dana ditahan`/`saldo`).

## Mengubah timing dan kamera

Semua waktu ada di `timeline.ts`, sedangkan koreografi angkat cerita dan kamera horizontal ada di `pose.ts`.

- **`RANGES`**: rentang gerak per elemen, berupa `[mulai, selesai]` pada progress scroll `p` (0–1). Contohnya `contract.stamp: [0.25, 0.29]`, yaitu stempel Terkunci mendarat di antara 25% dan 29% panjang section.
- **`restAt`** di tiap `STEPS`: titik saat gerak utama tahap selesai. Titik indikator mendarat di sini, dan kamera desktop diam di bidikan tahap itu dari `restAt` sampai tahap berikutnya.
- **`DESK_REST_SHOT`, `storyStageLiftAt`, dan `studioCameraAt`** di `pose.ts`: pada `p = 0`, kamera duduk datar memandang meja studio horizontal (`rotateX` 52° desktop / 48° mobile) dan paralaks kursor mati (`studioIdleCameraOffset`). Pada `p = 0.002 → 0.065`, hanya panggung item cerita (`StoryStageLiftGroup`) yang terangkat menegak menghadap pembaca sementara meja studio tetap horizontal; kamera lalu menjalankan koreografi 11 tahap (`DESKTOP_SHOTS` dipetakan ke `rotateX` 48°–54° dan `rotateY` `±5°`).
- **`STEPS`**: 11 tahap dengan `captionAt` (ambang ganti caption dan tujuan klik titik indikator) beserta teks caption dan catatan istilah.
- **Panjang total cerita**: diatur tinggi section di `SealedHero.tsx` (`700vh` di desktop, `550vh` di bawah `768px`).
- **Rasa scroll**: progress dibaca langsung dari scroll; kehalusannya hanya dari Lenis (`lib/smooth-scroll.tsx`), tanpa spring kedua.

Setelah mengubah angka, jalankan `npm test`. Beberapa tes sengaja mengunci aturan cerita:

- `timeline.test.ts` memeriksa bahwa semua rentang ada di 0–1, dan bahwa ambang `captionAt` sama dengan tabel brief.
- `pose.test.ts` dan `three/*.test.ts` memeriksa urutan cerita, kurva angkat meja horizontal, proyeksi three.js, kontras WCAG AA, dan posisi kartu mobile di layar `375px`. Yang paling penting: pill "File asli terbuka" tidak pernah terlihat sebelum stempel Lunas selesai (`p <= 0.76`). Ini cermin garis keras "file asli hanya keluar setelah lunas", jadi jangan ubah tes ini supaya lolos — perbaiki rentangnya.
- `heroOverlay.test.ts` memeriksa transisi `inert`/`aria-hidden` tanpa tumpang-tindih fokus, mode `prefers-reduced-motion`, dan kepatuhan salinan hero/outro terhadap `GLOSSARY.md` serta larangan istilah escrow.
- Bila `RANGES`, `STEPS`, atau kamera mengubah pose akhir tiap tahap, perbarui juga 12 poster statisnya (lihat bagian **Membuat ulang poster**).

## Mengganti konten Kopi Senja dengan data asli

Konten contoh ditulis langsung di modul hero. Hero sengaja tidak mengambil data dari API.

| Konten | File |
|---|---|
| Judul Brief, kebutuhan pekerjaan, anggaran, tenggat, Klien (`BRIEF_CONTENT`) | `three/stageCopy.ts` (dirender `BriefCard3D.tsx`) |
| Tiga Penawaran (harga · Putaran) dan yang dipilih (`OFFERS_CONTENT`, `picked`) | `three/stageCopy.ts` (dirender `OfferCards3D.tsx`) |
| Gambar dan nama di preview | `three/PreviewCard3D.tsx` dan `three/previewLayout.ts` |
| Kop, judul, pasal, kuota Putaran, Milestone, dan pihak penanda tangan Kontrak (`CONTRACT_CONTENT`) | `three/stageCopy.ts` (dirender `ContractCard3D.tsx`) |
| Judul & nominal Addendum, Pembayaran & rincian Tagihan, Paket Bukti | `three/stageCopy.ts` (dirender `AddendumCard3D.tsx`, `InvoiceCard3D.tsx`, `EvidenceCard3D.tsx`) |
| Isi QR (`DEMO_QR_PAYLOAD` / `SEALED-DEMO-INV-0001`) | `three/stageCopy.ts`, `lib/hero-qr.ts`, dan `app/page.tsx` |
| Caption dan catatan tahap | `STEPS` di `timeline.ts` |
| Judul `<h1>`, subjudul, catatan Klien, dan salinan outro (`HERO_COPY`) | `heroOverlay.ts` (dirender `SealedHero.tsx`) |
| Deskripsi sr-only alur dan benda nyata | `srSummary.ts` (dirender di `app/page.tsx`, tampil lewat `SealedHero.tsx`) |

Saat mengganti konten:

- **Angka harus konsisten.** Nominal Pembayaran sama dengan jumlah rincian Tagihan (`Rp600.000 + Rp150.000 = Rp750.000`), dan nominal Addendum sama dengan Tagihan Addendum. Deskripsi sr-only di `srSummary.ts` mengambil angka dari `INVOICE_CONTENT` secara otomatis.
- **Pakai istilah GLOSSARY persis**, misalnya Permintaan (bukan "pin revisi") dan Putaran.
- **Tetap non-escrow.** Teks hanya bicara Tagihan dan Pembayaran, tanpa saldo atau dana ditahan.
- **Ukuran kartu ada di `CARD_BOXES` di `pose.ts`.** Teks yang lebih panjang mungkin butuh kotak yang lebih besar. Jalankan `npm test` sesudahnya, karena tes mobile memeriksa semua kartu tetap muat di layar `375px`.
- **QR tetap dibuat di server.** Isinya berupa string demo, bukan link pembayaran sungguhan.
- **Buat ulang 12 poster terang setelah konten atau tema berubah**, agar poster cadangan tetap seragam dengan adegan 3D.

## Benda nyata dan ruang studio atelier

Seluruh dokumen kesepakatan dibuat dari geometri dan tekstur prosedural di kode tanpa model glTF/Blender, dipadukan dengan dinding atelier prosedural + dua foto permukaan (`/hero/window-atelier.jpg` dan `/hero/desk-smoked.jpg`, lihat ADR 0006):

- **Dinding atelier & jendela (`StudioBackdrop3D.tsx` & `studioBackdrop.ts`):** dinding cat krem linen (`#e7dece`, fBm *roller-stipple* PBR tanpa `castShadow`), plin bawah, ambang batu kapur, jendela baja hitam matte 3×3, tirai linen tipis, dan foto pemandangan *skyline* pagi berparalaks 3D (`/hero/window-atelier.jpg`).
- **Meja studio horizontal & prop (`DeskSurface3D.tsx`, `MacBookPro3D.tsx`, `DeskRightProps3D.tsx`, `deskPropsGeometry.ts`):** bidang meja horizontal selebar ruang (`24 × 9.6`) bertekstur foto *smoked teak* (`/hero/desk-smoked.jpg`) dengan `bumpMap`/`roughnessMap` turunan luminansi (`deriveWoodPbrFromRgba`), pantulan cahaya jendela, grommet kuningan, alas kulit *charcoal* (`#35393f`) berjahit pelana bertab teal, MacBook Pro Space Black 14" di kiri (layar menampilkan workspace non-escrow Sealed), serta cangkir porselen barista bertulip *latte art* dan pulpen *rollerball* hitam-emas di kanan. Meja, dinding, dan bidang bayangan berada di luar `StoryStageLiftGroup` sehingga tidak pernah ikut terangkat; prop meja dan grommet disembunyikan di mobile.
- **Kartu Brief minimalis (`BriefCard3D.tsx` & `briefGeometry.ts`):** lembar kartu putih (`CARD_BOXES.brief`) duduk di atas alas folio matte (`BRIEF_FOLIO_BOX`, token `briefFolio` `#e6ecee`) dengan klip logam silver tipis (`briefClip` `#cfd6dc`), pill `BRIEF` / `Terbuka`, daftar kebutuhan, kotak `ANGGARAN` tanpa overflow teks, dan monogram `KS`.
- **Lembar kertas:** `createCurledPaperGeometry` di `three/paperMaterial.ts` membuat lembar bersudut tajam dan bersegmen yang tepi bawahnya melengkung (`paperCurlZ`); serat dan roughness diatur `PAPER_FINISH` (bawaan `matte`).
- **Cetakan foto:** Preview memakai lembar melengkung dengan `finish="photo"` dan sudut tajam. Gambar beserta watermark, pin Permintaan, dan segel lilin ada di bagian rata; keterangan di margin bawah memakai `previewFrontZ`.
- **Amplop Penawaran:** `three/envelope.ts` memuat ukuran amplop (`ENVELOPE`), geometri kantong bertakik dan lidah amplop, serta `slipCenterY`. Warnanya token `envelope`, `envelopeFlap`, dan `envelopeInner`.
- **Tanda tangan:** `createSignatureGeometry(seed, ...)` di `three/signature.ts` membuat goresan tinta prosedural yang deterministik dari `seed` dengan warna `signatureInk` (kontras `>= 4.5:1`, dijaga tes).
- **Stempel dan segel:** stempel Terkunci dan Lunas memakai tinta biru `stampInk`; segel lilin memakai emboss dua setengah lingkaran logo sealed (`createWaxEmblemGeometry`).
- **Tema Light Mode tunggal (`three/theme.ts`):** seluruh warna, chip Penjaga Scope (`#4ad0be`/`#11786c` dan terkonfirmasi `#158477`/`#ffffff`), benang hash (`#158477`), dan pencahayaan studio terang (`Lightformer` PMREM) hanya memiliki satu tema Light Mode tanpa mode gelap, disinkronkan dengan `hero.module.css` dan dijaga kontras WCAG AA (`>= 4.5:1`) di `three/theme.test.ts`.
- **Addendum ter-staples:** lembar Addendum menempel di depan Kontrak lewat `stapledOn` di `pose.ts` dengan staples logam dari `three/stapleGeometry.ts`.
- **Struk thermal:** prop `finish="thermal"` di `PaperCard3D` memberi tepi atas dan bawah bergerigi, serat `generateThermalTextureData`, dan token `thermal*` (kontras `>= 4.5:1`, dijaga `three/receipt.test.ts`).
- **Map Paket Bukti:** `three/folder.ts` memuat ukuran map (`FOLDER`), panel belakang bertab, sampul depan, dan posisi tiga dokumen terselip (Kontrak, Addendum, struk Pembayaran) dengan label dari `EVIDENCE_CONTENT`.

## Membuat ulang 12 poster terang

12 poster WebP terang berlatar transparan (`step-01-light.webp`..`step-11-light.webp` ditambah `step-01-desktop-light.webp`) disimpan di `apps/web/public/hero-posters/`. Poster dirender dari adegan three.js Varian B lewat rute dev-only `/hero-poster?step=0..10&variant=mobile|desktop` (`notFound()` di production) pada ukuran `880×560` @ `1.5x` (`1320×840`).

Jalankan dari `apps/web` (membutuhkan Google Chrome / Chromium lokal):

```bash
npm run capture:posters
```

Variabel opsional: `CHROME_PATH` (path binary Chrome/Chromium), `BASE_URL` (pakai server dev yang sudah berjalan), `PORT` (default `3100`), `CDP_PORT` (default `9231`), dan `POSTER_VARIANT=desktop` (tangkap ulang poster desktop saja). Setelah selesai, jalankan `npm test` — `posters.test.ts` memverifikasi tepat 12 file terang ada, bertipe `RIFF/WEBP`, dan memiliki kanal alpha (`VP8X`).
