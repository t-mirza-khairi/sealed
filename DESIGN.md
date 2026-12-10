---
name: Sealed
description: Sistem desain meja kerja modern yang menjaga kesepakatan Freelancer dan Klien dari Brief sampai lunas.
colors:
  seal-teal: "#4ad0be"
  seal-teal-dark: "#5ee0ce"
  seal-teal-deep: "#158477"
  ai-ink: "#11786c"
  ai-ink-dark: "#4ad0be"
  ai-confirmed: "#11786c"
  ai-confirmed-border: "#0e6359"
  signature-ink: "#0051a8"
  verified-green: "#3b6d11"
  verified-green-deep: "#27500a"
  verified-green-bg: "#eef6e7"
  verified-green-text: "#27500a"
  verified-green-border: "#3b6d11"
  scan-green: "#30d158"
  pending-amber-bg: "#fef3c7"
  pending-amber-text: "#92400e"
  pending-amber-border: "#d97706"
  stage-brief-accent: "#c4935c"
  stage-brief-tint: "#f8f3eb"
  stage-offer-border: "#dcc49c"
  stage-contract-accent: "#0051a8"
  stage-contract-tint: "#eef4fc"
  stage-preview-accent: "#11786c"
  stage-evidence-accent: "#bccde3"
  stage-evidence-tint: "#f3f6fa"
  error-light: "#b91c1c"
  error-dark: "#f87171"
  desk-light: "#f5f5f7"
  desk-dark: "#1d1d1f"
  ink-primary: "#1d1d1f"
  ink-muted: "#6e6e73"
  ink-primary-dark: "#f5f5f7"
  ink-muted-dark: "#aaaaaa"
  rail-dot: "#8e8e93"
  paper-white: "#ffffff"
  paper-thermal: "#fbfbfd"
  paper-border: "#d2d2d7"
  paper-edge: "#e5e5ea"
  card-muted: "#48484d"
  chip-surface-dark: "#2c2c2e"
  cork-warm: "#c4935c"
  envelope-kraft: "#dcc49c"
  folder-slate: "#bccde3"
  pin-crimson: "#b3261e"
typography:
  display:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "3rem"
    fontWeight: 600
    lineHeight: 1.08
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.015em"
  title:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.33
    letterSpacing: "-0.01em"
  body:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  label:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.43
    letterSpacing: "0em"
  caption:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.33
    letterSpacing: "0em"
  document-3d:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0em"
rounded:
  xs: "4px"
  sm: "6px"
  md: "8px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  "2xl": "32px"
  "3xl": "64px"
components:
  button-primary:
    backgroundColor: "{colors.ink-primary}"
    textColor: "{colors.desk-light}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    height: "44px"
    padding: "0 20px"
  button-primary-hover:
    backgroundColor: "{colors.ink-muted}"
    textColor: "{colors.desk-light}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.ink-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    height: "44px"
    padding: "0 20px"
  input-field:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    height: "44px"
    padding: "8px 12px"
  chip-ai-suggestion:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.ai-ink}"
    typography: "{typography.caption}"
    rounded: "{rounded.full}"
    padding: "4px 12px"
  chip-ai-confirmed:
    backgroundColor: "{colors.ai-confirmed}"
    textColor: "{colors.paper-white}"
    typography: "{typography.caption}"
    rounded: "{rounded.full}"
    padding: "4px 12px"
  pill-status-unlocked:
    backgroundColor: "{colors.verified-green}"
    textColor: "{colors.paper-white}"
    typography: "{typography.caption}"
    rounded: "{rounded.full}"
    padding: "6px 14px"
  pill-status-pending:
    backgroundColor: "{colors.pending-amber-bg}"
    textColor: "{colors.pending-amber-text}"
    borderColor: "{colors.pending-amber-border}"
    typography: "{typography.caption}"
    rounded: "{rounded.full}"
    padding: "4px 10px"
  tooltip-step:
    backgroundColor: "{colors.ink-primary}"
    textColor: "{colors.desk-light}"
    typography: "{typography.caption}"
    rounded: "{rounded.sm}"
    padding: "4px 8px"
---

# Design System: Sealed

## Overview

**Creative North Star: "Meja Kerja Tersegel"**

Sealed memadukan ketenangan antarmuka modern bernuansa netral terang/gelap dengan kejujuran benda kerja nyata di atas meja: memo Brief di papan gabus, tiga slip Penawaran dalam amplop kraft, lembar Kontrak A4 bertanda tangan tinta biru dan stempel Terkunci, cetakan foto Preview bersegel lilin, lembar Addendum ter-staples, struk kertas thermal Pembayaran QRIS berstempel Lunas, hingga map dokumen Paket Bukti. Bahasa visual ini membuat kesepakatan antara Freelancer dan Klien terasa sah, tenang, dan bisa ditelusuri—bukan seperti aplikasi chat kasual atau dompet escrow.

Di seluruh halaman web, antarmuka memakai fondasi netral berkontras tinggi (kanvas meja abu terang di mode terang, arang gelap di mode gelap) dengan satu aksen teal utama (`#4AD0BE`) sebagai penanda aktif dan identitas merek, serta hijau hutan khusus untuk status sah dan lunas. Mode gelap sengaja hanya meredupkan ruangan—permukaan meja, pencahayaan, dan kontrol UI—sementara dokumen fisik (kertas Kontrak, Addendum, struk thermal, amplop, map) tetap tampil alami dengan pemisahan cahaya tepi (rim light) sehingga dokumen selalu langsung terbaca.

Kami secara tegas menolak estetika "kartu dalam kartu" yang ramai, gradien dekoratif mencolok, emoji sebagai ikon, serta bahasa visual atau salinan yang menyiratkan escrow (saldo, dompet, dana ditahan).

**Key Characteristics:**
- **Kanvas netral terpadu:** Halaman fungsional (`/login`, `/register`, `/dashboard`, `/p/[token]`) dan seksi penutup memakai kanvas terang `#f5f5f7` (`desk-light`), sedangkan adegan 3D hero menampilkan ruang studio atelier siang hari (dinding krem linen berjendela baja 3×3, meja kayu *smoked teak*, dan alas kulit arang `#35393f`) yang menyambung mulus ke `#f5f5f7` lewat gradasi `.heroExitMask`.
- **Taktil namun terkendali:** Tekstur nyata dan PBR (kertas, amplop kraft, stempel karet, cat dinding fBm, serat kayu *smoked teak*, dan kulit berjahit pelana) hidup pada panggung 3D hero, sedangkan antarmuka kontrol aplikasi dan formulir tetap bersih, datar, dan fungsional.
- **Kontras teruji otomatis:** Semua pasangan teks dan permukaan kunci diuji memenuhi WCAG AA (≥ 4,5:1), termasuk saat kertas miring terkena lampu kunci di adegan 3D.
- **Non-escrow dan taat GLOSSARY:** Warna status dan label UI selalu membedakan saran AI dari konfirmasi Freelancer, serta hanya membicarakan Tagihan dan Pembayaran.

## Colors

Palet Sealed bertumpu pada netral monokrom tinggi-kontras untuk teks dan kontrol utama, satu keluarga teal (`#4AD0BE`) untuk identitas merek dan penandaan AI/verifikasi, hijau hutan untuk status terkunci/lunas, serta warna material alami khusus benda kerja di meja.

### Primary
- **Seal Teal** (`seal-teal` `#4ad0be` / `seal-teal-dark` `#5ee0ce`): Warna primer identitas merek (setengah lingkaran atas pada `LogoMark`, titik dan bilah aktif pada `ProgressRail`, bingkai chip saran AI, aksen grafis/lengkung, serta benang rantai hash pada Paket Bukti).
- **Seal Teal Deep, AI Ink & Confirmed Teal** (`seal-teal-deep` `#158477`, `ai-ink` `#11786c`, `ai-ink-dark` `#4ad0be`, `ai-confirmed` `#11786c`, `ai-confirmed-border` `#0e6359`): Turunan gelap dari `#4AD0BE` untuk kontrol primer berteks putih (pil/tombol aktif `#158477`–`#11786c`, kontras `4,57–5,35:1`), teks chip saran AI ("Saran AI: di luar scope?", `4,91–5,35:1` di terang, `7,34–8,86:1` di gelap), dan latar penuh chip setelah dikonfirmasi Freelancer ("Di luar scope").
- **Signature Ink** (`signature-ink` `#0051a8`): Tinta pena tanda tangan Freelancer dan Klien serta tinta stempel karet resmi di atas kertas putih (`7,66:1`).

### Secondary
- **Verified Green** (`verified-green` / `verified-green-deep` serta token permukaan `verified-green-bg` `#eef6e7`, `verified-green-text` `#27500a`, `verified-green-border` `#3b6d11`): Status persetujuan dan pelunasan—tanda "Disetujui Klien" pada Addendum, bingkai Penawaran terpilih, stempel "Lunas", dan pill "File asli terbuka" dengan teks putih (`6,21:1`), serta badge/pita lunas (`8,48:1` pada `#27500a` di atas `#eef6e7`).
- **Pending Amber** (`pending-amber-bg` `#fef3c7`, `pending-amber-text` `#92400e`, `pending-amber-border` `#d97706`): Status menunggu di halaman aplikasi—Tagihan belum lunas, Permintaan menunggu jawaban, dan Putaran hampir habis. Kontras terukur teks `#92400e` di atas `#fef3c7` mencapai `6,37:1` (`7,09:1` di atas `paper-white` `#ffffff`, `6,51:1` di atas `desk-light` `#f5f5f7`), dan border `#d97706` di atas `paper-white` mencapai `3,19:1`. Setiap pemakaiannya wajib disertai label teks.
- **Scan Green** (`scan-green`): Aksen garis pemindai QRIS pada layar gelap ponsel di adegan Pembayaran.

Arti warna status aplikasi terkunci pada tiga warna tetap: `pending-amber` = menunggu, `verified-green` = sah/lunas, dan `error-light` = galat.

### Aksen Tahap Aplikasi (Mode Operate)
Setiap tahap memakai warna dari palet material/tinta yang sudah ada sebagai garis aksen kiri (`4px`), bingkai tipis, atau tint header (tidak mengisi seluruh kartu) dan selalu disertai label nama tahap:
- **Brief** (`stage-brief-accent` `#c4935c`, `stage-brief-tint` `#f8f3eb` — disesuaikan dari perkiraan `#f6efe4` agar teks sekunder tetap ≥ 4,5:1): Kontras terukur di atas `#f8f3eb`: `ink-primary` `#1d1d1f` = `15,24:1`, `ink-muted` `#6e6e73` = `4,59:1`.
- **Penawaran** (`stage-offer-border` `#dcc49c`): Bingkai kartu atau penanda ringkasan Penawaran.
- **Kontrak / Addendum** (`stage-contract-accent` `#0051a8`, `stage-contract-tint` `#eef4fc` — disesuaikan dari perkiraan `#eaf1fb` agar teks sekunder tetap ≥ 4,5:1): Kontras terukur di atas `#eef4fc`: `ink-primary` `#1d1d1f` = `15,21:1`, `ink-muted` `#6e6e73` = `4,58:1`, `signature-ink` `#0051a8` = `6,92:1`.
- **Preview / Putaran** (`stage-preview-accent` `#11786c`): Penghitung Putaran dan bilah progress (`5,35:1` di atas `paper-white` `#ffffff`).
- **Tagihan / Pembayaran**: Status menunggu memakai `pending-amber` lalu beralih ke `verified-green` saat lunas.
- **Paket Bukti** (`stage-evidence-accent` `#bccde3`, `stage-evidence-tint` `#f3f6fa`): Header map dan latar tipis timeline (`ink-primary` = `15,53:1`, `ink-muted` = `4,68:1`, `ai-ink` = `4,93:1` di atas `#f3f6fa`).

### Tertiary
- **Error Crimson** (`error-light` di terang / `error-dark` di gelap): Pesan galat formulir (`role="alert"`) pada autentikasi dan validasi masukan (`5,94:1` terang, `6,08:1` gelap).
- **Material Benda Meja** (`cork-warm`, `envelope-kraft`, `folder-slate`, `pin-crimson`): Warna fisik khusus objek kerja di adegan (papan gabus Brief, amplop Penawaran, map Paket Bukti, kepala peniti/pin Permintaan); tidak dipakai sebagai warna tombol atau navigasi UI umum.

### Neutral
- **Desk Surface** (`desk-light` di terang / `desk-dark` di gelap): Kanvas utama seluruh halaman (`--page-bg`, `--hero-desk-base`).
- **Primary Ink** (`ink-primary` di terang / `ink-primary-dark` di gelap): Teks utama, judul, serta latar tombol primer monokrom (`15,46:1` terhadap kanvas meja).
- **Muted Ink** (`ink-muted` di terang / `ink-muted-dark` di gelap): Subjudul, keterangan tahap, petunjuk scroll, dan teks sekunder (`4,66:1` terang, `7,24:1` gelap).
- **Paper & Card Surfaces** (`paper-white`, `paper-thermal`, `paper-border`, `paper-edge`, `card-muted`, `chip-surface-dark`): Permukaan lembar dokumen, garis batas tipis, dan latar chip pada mode gelap (`card-muted` di atas kertas mencapai `9,09:1`).
- **Rail Neutral** (`rail-dot`): Titik non-aktif pada navigasi tahap cerita.

### Named Rules
**The Graphic-vs-Text Primary Rule.** `seal-teal` (`#4ad0be`) hanya dipakai untuk elemen grafis, aksen latar, border (logo, titik/garis progress, bingkai chip, benang hash), atau teks pada permukaan gelap (`8,86:1` di atas `desk-dark`), karena kontrasnya terhadap permukaan terang berada di `1,74–1,90:1`. Setiap teks berwarna primer di latar terang wajib memakai `ai-ink` (`#11786c`, `4,91:1` di meja terang / `5,35:1` di kertas putih), sedangkan permukaan solid berteks putih wajib memakai `seal-teal-deep` (`#158477`, `4,57:1`) atau `ai-confirmed` (`#11786c`, `5,35:1`). Di mode gelap, `ai-ink-dark` (`#4ad0be`) mencapai `7,34–8,86:1`.

**The Dim-Room Paper Rule.** Mode gelap hanya meredupkan ruang kerja (meja, vignette, cahaya, dan kontrol UI). Dokumen kerja fisik di atas meja tetap putih bersih dengan pemisahan rim light agar kesan kertas nyata terjaga di kedua tema.

**The AI-vs-Human Signal Rule.** Saran AI selalu tampil dengan latar ringan dan garis tepi putus-putus/tipis (`chip-ai-suggestion`), sedangkan label yang sudah dikonfirmasi Freelancer tampil padat terisi penuh (`chip-ai-confirmed`). Pembedaan visual ini menjaga garis keras bahwa AI hanya memberi saran.

## Typography

**Display & UI Font:** Tumpukan system sans bawaan Tailwind v4 (`ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`) — tanpa unduhan webfont tambahan agar waktu muat awal halaman `/` dan akses dari jaringan seluler tetap cepat.
**3D Document Font:** `Inter` Regular (`400`) dan Medium (`500`) dalam format WOFF1 yang di-host sendiri (`/fonts/inter-latin-*.woff`, total ~61 kB, dimuat dinamis bersama `HeroCanvas`) khusus untuk teks SDF di atas dokumen 3D.

**Character:** Sans-serif geometris-humanis yang netral, tajam, dan hemat bandwidth; hierarki dibangun lewat kontras bobot (`400` / `500` / `600`, plus `800` khusus wordmark `sealed` dengan tracking rapat `-0.04em`), ukuran tegas, dan angka tabular pada penghitung tahap maupun nominal rupiah.

### Hierarchy
- **Display** (`600`, `2rem` di mobile → `3rem` di desktop, line-height `1.08`, tracking `-0.025em`, `text-balance`): Judul utama hero `<h1>` ("File asli tetap tersegel sampai pembayaran lunas").
- **Headline** (`600`, `1.5rem` di mobile → `1.875rem` di desktop, line-height `1.2`): Judul seksi penutup `<h2>` ("Mulai proyek pertamamu").
- **Title** (`600`, `1.5rem`, line-height `1.33`): Judul halaman fungsional (`Daftar`, `Masuk`, `Kebijakan privasi`, heading `Dashboard`).
- **Body** (`400`, `1rem`–`1.125rem`, line-height `1.5`, `text-pretty`, batas lebar `46ch` pada kalimat manfaat hero dan `max-w-2xl` / ~`65ch` pada halaman bacaan): Teks penjelasan, daftar poin, dan pesan umpan balik.
- **Label** (`500`, `0.875rem`, line-height `1.43`): Teks tombol CTA, label formulir, dan judul tahap pada `StepCaption`.
- **Caption** (`400`, `0.75rem`, line-height `1.33`): Catatan istilah di bawah judul tahap (`line-clamp-2`, tinggi minimum `2lh`), tooltip rail, dan petunjuk scroll.
- **Wordmark** (`800`, tracking `-0.04em`, leading `1`): Khusus komponen `Logo` ("sealed").

### Named Rules
**The Tabular Counter Rule.** Setiap penghitung numerik yang berubah saat interaksi (seperti `9/11` → `10/11` pada `StepCaption`) dan kolom nominal Rupiah wajib memakai `tabular-nums` dan lebar kolom terpesan (misalnya `grid-cols-[5ch_1fr]`) agar perubahan digit tidak menimbulkan pergeseran tata letak (CLS = 0).

**The Zero-Blocking-Font Rule.** Halaman awal `/` tidak boleh memblokir render dengan unduhan Google Fonts eksternal. Font khusus dokumen 3D (`Inter` WOFF1) hanya dimuat bersama chunk dinamis `HeroCanvas`.

## Layout

Sistem tata letak bersifat **mobile-first** dengan satu breakpoint struktural utama di `768px` (`md:`).

- **Landing Hero (`/` — Varian B `Split Galeri`):** Seksi scroll vertikal tinggi (`550vh` di mobile, `700vh` di desktop) dengan kanvas `sticky top-0 h-svh overflow-hidden` yang diakhiri gradasi `.heroExitMask`. Overlay HTML ditempatkan agar panggung atelier dan dokumen 3D tetap terbaca jelas:
  - Desktop (`>= 768px`, `p <= 0.042`): Kartu intro *frosted vellum* terpusat vertikal di kiri (`left-8`, `.introVellumCard`), memuat `Logo`, `<h1>` (`#hero-title`), kalimat manfaat, tombol pill `Daftar`/`Masuk`, catatan Klien, dan petunjuk scroll `.introScrollDot`. Saat scroll melewati `0.042`, kartu bergeser keluar dengan `inert` + `aria-hidden` sehingga bebas *ghost focus*.
  - Mobile (`< 768px`): Kanopi atas terang (`.topStudioCanopy`) untuk `Logo`, judul, ringkasan, dan petunjuk scroll, sementara bar tombol pill `Daftar`/`Masuk` (`min-h-[46px]`) disematkan di tepi bawah (`bottom-5`) dalam zona jempol dan prop sudut meja disembunyikan.
  - HUD atas & rel tahap (`p > 0.042`): Bar status atas (`aria-live="polite"`) menampilkan `Logo`, penghitung tahap `tabular-nums`, `StepCaption`, dan tautan cepat `Masuk`/`Daftar` di desktop; `ProgressRail` muncul sebagai rel vertikal di sisi kanan pada desktop (`right-5`) dengan area klik yang nyaman.
- **Penutup (Outro):** Seksi terpusat di atas `#f5f5f7` dan lengkung konsentris teal (`ConcentricArcs`) dengan transisi puncak `.outroEntryMask`, menampilkan kartu putih terpusat `max-w-2xl` (`.elevatedCard`) berisi `Logo`, `<h2>` (*"Mulai proyek pertamamu"*), tiga baris ringkasan (`OUTRO_BODY_LINES`, dilengkapi `.sr-only`), tombol pill `Daftar`/`Masuk`, dan catatan Klien.
- **Halaman Formulir & Bacaan (`/login`, `/register`, `/dashboard`, `/privacy`):** Kontainer berpusat `mx-auto` dengan padding seragam `32px` (`p-8`), lebar sempit untuk formulir (`max-w-sm`, `384px`), sedang untuk ringkasan (`max-w-md`, `448px`), dan lebar bacaan (`max-w-2xl`, `672px`).
- **Ritme Spasi:** Kelipatan dasar `4px` (`4`, `8`, `12`, `16`, `24`, `32`, `64`). Jarak antar tombol sejajar minimal `12px` (`gap-3`), jarak antar field formulir `16px` (`gap-4`).

## Elevation & Depth

Sealed menerapkan **kedalaman hibrida**: kontrol antarmuka HTML bersifat **datar secara bawaan** (dipisahkan lewat kontras permukaan dan garis tepi `1px`, tanpa drop shadow berat), sementara adegan dokumen 3D di hero menggunakan **pencahayaan fisik nyata** (key light dari kiri atas, bayangan jatuh ke permukaan meja, ambient occlusion lembut, dan rim light pada mode gelap).

- **Lapisan atmosfer meja (CSS):** Tersusun dari 4 lapis tak-interaktif (`pointer-events-none`) di belakang konten: warna dasar meja + noise SVG halus (`opacity 0.04`), lampu kunci radial kiri-atas (`--hero-key-light`), wash warna babak cerita (`opacity 0.16` terang / `0.2` gelap: gabus → biru → amber → hijau), dan vignette tepi (`--hero-vignette`).
- **Z-index terkendali:** Latar meja dan canvas berada di lapisan dasar; seluruh overlay teks, CTA, dan `ProgressRail` berada satu lapis di atasnya (`z-10`).
- **Gerak & reduced-motion:** Transisi UI kontrol aplikasi dan hover berlangsung cepat dan sopan (`120ms–200ms`). Di seksi penutup (`OutroSection`), kemunculan teks memakai animasi editorial berjenjang satu kali saat masuk viewport (`outroEditorialLift` `680ms` dengan *soft-focus blur* `11px → 0` dan `outroLineGlideUp` `820ms`, jeda `115ms` per baris). Semua animasi wajib menghormati `prefers-reduced-motion` (`@media (prefers-reduced-motion: reduce)` meniadakan `animation`, `transform`, dan `filter` sehingga konten tampil penuh seketika, smooth scroll Lenis dimatikan, dan hero beralih ke 12 poster statis per tahap).

### Named Rules
**The Flat-Chrome, Tactile-Artifact Rule.** Komponen kontrol aplikasi (tombol, input, navigasi, banner, halaman `/dashboard` & `/p/[token]`) tetap datar tanpa *drop shadow* dekoratif; pengecualian terkendali hanya diberikan pada kartu panggung penceritaan di landing hero (`.introVellumCard` bermaterial *frosted vellum* dan `.elevatedCard` di `OutroSection`) agar teks HTML tetap memiliki pemisahan optik yang nyaman di atas tekstur ruang kerja 3D.

## Shapes

Bahasa bentuk Sealed bersifat **bersih, moderat, dan membedakan kontrol dari dokumen**:

- **Tombol & Input UI:** Sudut membulat lembut (`8px` / `rounded-lg` untuk tombol CTA standar; target seragam `8px` untuk input formulir dan tombol aksi di seluruh halaman). *(Catatan audit: `AuthForm.tsx` dan `LogoutButton.tsx` sementara masih memakai `4px` / `rounded`—saat halaman autentikasi & fitur Fase A/B dirapikan, seragamkan ke `8px` dan tinggi `44px`.)*
- **Tooltip:** Sudut kompak (`6px` / `rounded-md`).
- **Chip Status, Pill, & Titik Progress:** Bentuk kapsul penuh (`9999px` / `rounded-full`) untuk membedakan status/penanda dari tombol aksi persegi-membulat.
- **Dokumen Fisik:** Kertas A4 (Kontrak, Addendum) dan cetakan foto Preview bersudut tajam dengan lengkungan halus di tepi bawah; struk thermal memiliki tepi atas-bawah bergerigi; map Paket Bukti memiliki tab indeks di kiri atas.
- **Ikonografi:** Hanya SVG bersih (Lucide `14px–20px` atau SVG kustom seperti `LogoMark`), tanpa emoji sebagai ikon.

## Components

Komponen UI Sealed terasa **tegas, ringan, dan bebas ornamen**—prioritas pada keterbacaan instan, area sentuh nyaman (`44px`), dan indikator fokus keyboard yang jelas.

### Buttons
- **Shape:** Sudut membulat lembut (`8px`), tinggi tetap `44px` (`h-11`), padding horizontal `20px` (`px-5`), `inline-flex items-center`, tipografi `label` (`14px`, bobot `500`).
- **Primary:** Latar `ink-primary` (`#1d1d1f` di terang, `#f5f5f7` di gelap) dengan teks `desk-light` / `desk-dark` berkontras `15,46:1`. Hover beralih halus (`transition-colors`) ke `ink-muted`.
- **Secondary:** Latar transparan, garis tepi `1px` `ink-muted`, teks `ink-primary`. Hover mengisi tipis dengan track netral (`rgba(29,29,31,0.18)` terang / `rgba(245,245,247,0.2)` gelap).
- **Focus & Disabled:** Fokus keyboard menampilkan garis luar `2px solid` warna tinta utama dengan `outline-offset: 2px` (`focus-visible` saja, tidak muncul saat klik mouse). Keadaan non-aktif/sibuk memakai `opacity: 0.5`.

### Inputs / Fields
- **Style:** Label terlihat di atas field (`flex-col gap-1`), garis tepi `1px` (`paper-border` di terang, batas netral lembut di gelap), padding `8px 12px`, tinggi minimum `44px` agar nyaman di mobile, radius `8px` (`4px` pada prototipe `AuthForm.tsx` saat ini—target diseragamkan ke `8px`).
- **Focus:** Garis luar `2px` `focus-visible` berwarna tinta utama atau `seal-teal-deep` (`#158477`) dengan offset `2px`; jangan pernah menghapus outline fokus tanpa pengganti.
- **Error:** Teks pesan galat ditempatkan tepat di dekat form/field dengan `role="alert"` berwarna `error-light` (`#b91c1c`) di terang dan `error-dark` (`#f87171`) di gelap.

### Chips & Status Pills
- **Saran AI (`chip-ai-suggestion`):** Bentuk kapsul penuh (`9999px`), latar `paper-white` (terang) atau `chip-surface-dark` (gelap), garis tepi putus-putus/tipis `seal-teal` / `seal-teal-dark`, teks `ai-ink` / `ai-ink-dark`.
- **Konfirmasi Freelancer (`chip-ai-confirmed`):** Kapsul penuh terisi solid `ai-confirmed` (`#11786c`), batas `ai-confirmed-border` (`#0e6359`), teks putih dengan ikon centang.
- **Status Lunas / File Terbuka (`pill-status-unlocked`):** Kapsul penuh solid `verified-green`, batas `verified-green-deep`, teks putih dengan ikon unduh.
- **Status Menunggu (`pill-status-pending`):** Kapsul penuh `pending-amber-bg` (`#fef3c7`), batas `pending-amber-border` (`#d97706`), teks `pending-amber-text` (`#92400e`, `6,37:1`). Dipakai untuk Tagihan belum lunas, Permintaan menunggu jawaban, dan Putaran hampir habis, selalu dengan label teks.

### Navigation (`ProgressRail`)
- **Style:** Deretan 11 tombol tahap (`nav[aria-label="Tahap cerita"]`) dipasangkan dengan bilah progress `3px` (`rounded-full`, track netral, isi `seal-teal` / `seal-teal-dark`).
- **States:** Area klik tiap titik minimal `24×24px` (`size-6`) dengan dot visual `8px` (`size-2`). Tahap aktif (`aria-current="step"`) membesar `1.5×` dan berubah ke `seal-teal` / `seal-teal-dark` agar jelas berbeda dari titik yang sekadar di-hover (`ink-primary`).
- **Desktop Tooltip:** Muncul di sisi kiri titik saat `:hover` atau `:focus-visible` dengan latar tinta utama, teks warna meja, radius `6px`, `12px`, `whitespace-nowrap`.

### Signature Component: `Logo` & `LogoMark`
- **Bentuk:** Dua setengah lingkaran saling berhadapan (`viewBox="0 0 57 93"`): bagian kiri atas tetap `seal-teal` (`#4ad0be`), bagian kanan bawah mengikuti `currentColor` agar otomatis adaptif di mode terang maupun gelap.
- **Wordmark:** Teks huruf kecil `sealed` dengan bobot `800`, `tracking-[-0.04em]`, `leading-none`, jarak `0.35em` dari ikon (`h-[1.4em]`).

### Signature Component: `StepCaption`
- **Struktur:** Grid dua kolom tetap `grid-cols-[5ch_1fr]` (`aria-live="polite"`) dengan nomor tahap `tabular-nums` di kolom kiri, judul tahap (`14px`) di kolom kanan baris pertama, dan catatan istilah (`12px`, `line-clamp-2`, `min-h-[2lh]`) di baris kedua agar tinggi blok tidak pernah melompat saat pengguna scroll.

## Do's and Don'ts

### Do:
- **Do** pakai token warna dari sistem ini (`--page-bg`, `--page-ink`, `--hero-*` / `HERO_THEME`) dan promosikan token yang dipakai ulang ke `:root` di `globals.css` saat membangun halaman baru (Papan Brief, Kontrak, Preview, Pembayaran).
- **Do** jaga kontras teks ≥ 4,5:1 di mode terang dan gelap; gunakan `ai-ink` (`#11786c`) / `seal-teal-deep` (`#158477`) / `ai-confirmed` untuk teks atau tombol berteks putih di latar terang, bukan `seal-teal` (`#4ad0be`) mentah sebagai warna teks di atas latar terang.
- **Do** pertahankan target klik tombol utama minimal `44px` (`h-11`), jarak antar tombol minimal `12px`, dan indikator `focus-visible` `2px` dengan `outline-offset: 2px`.
- **Do** hormati `prefers-reduced-motion` pada setiap animasi dan sediakan jalur cadangan statis (poster WebP) untuk adegan WebGL.
- **Do** pakai istilah persis dari `GLOSSARY.md` (`Brief`, `Penawaran`, `Kontrak`, `Addendum`, `Permintaan`, `Paket Revisi`, `Putaran`, `Milestone`, `Tagihan`, `Pembayaran`, `Paket Bukti`).

### Don't:
- **Don't** tampilkan istilah atau metafora escrow ("saldo", "dompet", "dana ditahan", "cairkan dana") di UI, badge, maupun ilustrasi.
- **Don't** samakan gaya visual saran AI dengan keputusan yang sudah dikonfirmasi Freelancer; saran AI harus selalu terbaca sebagai usulan yang menunggu konfirmasi.
- **Don't** tambahkan font web eksternal pemblokir render pada halaman `/` atau masukkan library `three` / `qrcode` ke JS awal klien.
- **Don't** gunakan emoji sebagai ikon antarmuka, kartu bertumpuk tanpa alasan, atau warna gelap pada kertas dokumen fisik di adegan 3D saat mode gelap.
- **Don't** ubah palet status atau warna dokumen di `hero.module.css` dan `three/theme.ts` tanpa menjaga keterbacaan `>= 4,5:1`; setiap perubahan warna di hero wajib lolos `theme.test.ts` (sementara pencahayaan atmosfer hangat atelier di `HeroCanvas.tsx` dan cat krem `.introVellumCard` tetap diselaraskan dengan terang studio).
