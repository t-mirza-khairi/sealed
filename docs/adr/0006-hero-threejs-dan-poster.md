# Hero landing dirender three.js (R3F + drei) dengan poster sebagai jalur cadangan

Adegan hero di `/` sebelumnya memakai elemen HTML di CSS 3D, sehingga cahaya tidak jatuh ke kertas, kartu tidak bertebal, dan pecahnya segel hanya berupa potongan SVG. Kami memindahkan renderer adegan ke three.js lewat React Three Fiber dan `@react-three/drei`, sambil mempertahankan `pose.ts` dan `timeline.ts` sebagai satu-satunya sumber waktu dan gerak (`poseAt`, `RANGES`, `STEPS`) serta menjaga teks headline, CTA, caption, dan rail tetap HTML.

## Consequences

- **Biaya bundle:** `three`, `@react-three/fiber`, `@react-three/drei`, dan `troika-three-text` menambah chunk dinamis (~1073.2 kB raw / ~297.1 kB gzip) ditambah dua file font WOFF1 (~61 kB) yang di-host sendiri untuk teks SDF. Karena `HeroCanvas` dimuat lewat `next/dynamic` dengan `ssr: false` dan adegan DOM lama dihapus, JS awal halaman `/` justru sedikit lebih kecil (~196.5 kB gzip / 617.4 kB raw dibanding ~202.8 kB gzip / 638.4 kB raw di `main`).
- **Poster sebagai jalur cadangan:** 11 poster statis (terang dan gelap) dari pose akhir tiap tahap menjadi tampilan sebelum canvas siap (ukuran sama agar CLS 0), saat WebGL tidak tersedia, dan saat `prefers-reduced-motion` (berganti per tahap lewat crossfade mengikuti caption). Poster perlu diperbarui bila tata letak kartu atau konten contoh berubah.
- **Kecepatan muat dari HP:** Headline, kalimat manfaat, CTA, caption, dan poster tahap 1 tampil seketika di jaringan seluler tanpa menunggu unduhan three.js. Di HP, ada jeda sesaat sebelum adegan 3D interaktif aktif, sementara `frameloop="demand"` dan penghentian render saat hero di luar viewport mencegah pemborosan CPU dan baterai.
