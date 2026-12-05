# Hero landing dirender three.js (R3F + drei) dengan poster sebagai jalur cadangan

Adegan hero di `/` sebelumnya memakai elemen HTML di CSS 3D, sehingga cahaya tidak jatuh ke kertas, kartu tidak bertebal, dan pecahnya segel hanya berupa potongan SVG. Kami memindahkan renderer adegan ke three.js lewat React Three Fiber dan `@react-three/drei`, sambil mempertahankan `pose.ts` dan `timeline.ts` sebagai satu-satunya sumber waktu dan gerak (`poseAt`, `RANGES`, `STEPS`) serta menjaga teks headline, CTA, caption, dan rail tetap HTML.

## Consequences

- **Biaya bundle:** `three`, `@react-three/fiber`, `@react-three/drei`, dan `troika-three-text` menambah satu chunk dinamis (~1010.9 kB raw / ~277.1 kB gzip) ditambah dua file font WOFF1 (~61 kB) yang di-host sendiri untuk teks SDF. Karena `HeroCanvas` dimuat lewat `next/dynamic` dengan `ssr: false`, JS awal halaman `/` tidak membengkak (~233.1 kB gzip dibanding ~237.4 kB gzip sebelum migrasi).
- **Poster sebagai jalur cadangan:** 11 poster statis (terang dan gelap) dari pose akhir tiap tahap menjadi tampilan sebelum canvas siap (ukuran sama agar CLS 0), saat WebGL tidak tersedia, dan saat `prefers-reduced-motion` (berganti per tahap lewat crossfade mengikuti caption). Poster perlu diperbarui bila tata letak kartu atau konten contoh berubah.
- **Kecepatan muat dari HP:** Headline, kalimat manfaat, CTA, caption, dan poster tahap 1 tampil seketika di jaringan seluler tanpa menunggu unduhan three.js. Di HP, ada jeda sesaat sebelum adegan 3D interaktif aktif, sementara `frameloop="demand"` dan penghentian render saat hero di luar viewport mencegah pemborosan CPU dan baterai.
