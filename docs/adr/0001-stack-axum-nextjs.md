# Stack Axum + Next.js + Postgres, bukan Laravel atau Gin

Draft awal mengusulkan Laravel + Inertia + React, dan Gin sempat dipertimbangkan karena punya SDK resmi Midtrans. Kami memilih Rust/Axum + sqlx untuk API dan Next.js untuk web karena tim sudah menguasainya, sedangkan 14 hari tidak cukup untuk belajar stack baru. Rulebook juga mewajibkan tim bisa menjelaskan setiap baris saat verifikasi.

## Consequences

- Tidak ada SDK Midtrans untuk Rust: integrasi QRIS dan verifikasi webhook ditulis sendiri di atas REST lewat `reqwest`.
- Waktu compile Rust ikut masuk anggaran; build Docker memakai mode offline sqlx.
