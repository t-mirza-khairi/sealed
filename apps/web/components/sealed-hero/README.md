# Hero landing Sealed

Hero di halaman `/` menceritakan satu proyek contoh, "Logo kedai Kopi Senja", dalam 11 tahap dari Brief sampai Paket Bukti. Gerak hero mengikuti scroll native. Spec lengkapnya ada di issue #33.

## Install dan jalankan

Dari `apps/web`:

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # tes timeline dan pose (node --test, tanpa dependensi tambahan)
npm run typecheck
npm run build
```

Lewat docker-compose penuh, jalankan `docker compose up web` dari root repo. Hero tidak memanggil API, jadi `npm run dev` saja sudah cukup.

Dependensi hero: `motion` untuk scroll, spring, dan transform; `lenis` untuk smooth scroll yang mati saat reduced-motion; `lucide-react` untuk ikon; dan `qrcode` untuk QR yang hanya dirender di server.

## Mengubah timing

Semua waktu ada di `timeline.ts`. Komponen dan `pose.ts` membaca rentang lewat nama, jadi kamu cukup mengubah angkanya di satu tempat.

- **`RANGES`**: rentang gerak per elemen, berupa `[mulai, selesai]` pada progress scroll `p` (0–1). Contohnya `contract.stamp: [0.25, 0.29]`, yaitu stempel Terkunci mendarat di antara 25% dan 29% panjang section.
- **`STEPS`**: 11 tahap dengan `captionAt` (ambang ganti caption dan tujuan klik titik indikator) beserta teks caption. Ambang caption terpisah dari rentang gerak.
- **Panjang total cerita**: diatur tinggi section di `SealedHero.tsx` (700vh di desktop, 550vh di bawah 768px). Section yang lebih tinggi membuat semua tahap lebih lambat tanpa mengubah urutannya.
- **Rasa spring**: atur `useSpring` di `SealedHero.tsx` (stiffness 120, damping 30, mass 0.4).

Setelah mengubah angka, jalankan `npm test`. Beberapa tes sengaja mengunci aturan cerita:

- `timeline.test.ts` memeriksa bahwa semua rentang ada di 0–1, dan bahwa ambang `captionAt` sama dengan tabel brief. Bila ambang sengaja diubah, perbarui daftar ambang di tes itu.
- `pose.test.ts` memeriksa urutan cerita, misalnya segel utuh sebelum retak, fragmen hilang setelah segel terbuka, dan kartu mobile muat di layar 375px. Yang paling penting: pill "File asli terbuka" tidak pernah terlihat sebelum stempel Lunas selesai. Ini cermin garis keras "file asli hanya keluar setelah lunas", jadi jangan ubah tes ini supaya lolos. Perbaiki rentangnya.

## Mengganti konten Kopi Senja dengan data asli

Konten contoh ditulis langsung di kartu. Hero sengaja tidak mengambil data dari API (lihat Out of Scope di #33).

| Konten | File |
|---|---|
| Judul Brief, anggaran, tenggat | `cards/BriefCard.tsx` |
| Tiga Penawaran (harga · Putaran) dan yang dipilih (`picked`) | `cards/OfferCards.tsx` |
| Judul Kontrak dan butir scope (`ITEMS`) | `cards/ContractCard.tsx` |
| Gambar dan nama di preview | `cards/PreviewCard.tsx` |
| Judul dan nominal Addendum | `cards/AddendumCard.tsx` |
| Nominal Pembayaran dan rincian Tagihan | `cards/InvoiceCard.tsx` |
| Paket Bukti | `cards/EvidenceCard.tsx` |
| Isi QR (`SEALED-DEMO-INV-0001`) | `app/page.tsx` |
| Caption tahap | `STEPS` di `timeline.ts` |
| Judul `<h1>`, subjudul, dan deskripsi sr-only alur | `SealedHero.tsx` |

Saat mengganti konten:

- **Angka harus konsisten.** Nominal Pembayaran sama dengan jumlah rincian Tagihan (sekarang Rp600.000 + Rp150.000 = Rp750.000), dan nominal Addendum sama dengan Tagihan Addendum. Kalimat sr-only di `SealedHero.tsx` ikut menyebut angka ini; ubah juga.
- **Pakai istilah GLOSSARY persis**, misalnya Permintaan (bukan "pin revisi") dan Putaran.
- **Tetap non-escrow.** Teks hanya bicara Tagihan dan Pembayaran, tanpa saldo atau dana ditahan.
- **Ukuran kartu ada di `CARD_BOXES` di `pose.ts`.** Teks yang lebih panjang mungkin butuh kotak yang lebih besar. Jalankan `npm test` sesudahnya, karena tes mobile memeriksa semua kartu tetap muat di layar 375px.
- **QR tetap dibuat di server.** Isinya berupa string demo, bukan link pembayaran sungguhan.
