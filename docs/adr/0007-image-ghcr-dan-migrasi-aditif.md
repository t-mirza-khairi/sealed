# Image dibangun di GitHub Actions ke GHCR publik, dan migrasi DB hanya menambah

Build Rust dan Next.js terlalu berat untuk VPS 2 GB RAM, sehingga VPS tidak pernah menjalankan `docker build` atau menyimpan clone repo. Image `sealed-api` dan `sealed-web` (`linux/amd64`) dibangun oleh GitHub Actions di setiap `push` ke `main` yang semua tesnya lulus, lalu disimpan di GHCR sebagai package publik dengan tag `sha-<commit>` dan `latest`.

Saat start, API menjalankan `sqlx::migrate!("./migrations")` otomatis tanpa mekanisme down-migration. Karena itu, sampai tenggat submit 18 Des 2026 semua perubahan skema database hanya boleh bersifat aditif (menambah tabel atau kolom baru dengan nilai default/`NULL`, tanpa menghapus atau mengganti nama kolom/tabel yang sudah ada).

## Consequences

- **VPS tanpa login GHCR dan tanpa build:** `docker-compose.prod.yml` cukup menarik image publik `ghcr.io/t-mirza-khairi/sealed-api:${IMAGE_TAG}` dan `sealed-web:${IMAGE_TAG}` tanpa `docker login` atau token permanen di VPS.
- **Pasangan SHA lengkap per commit:** Bila hanya satu sisi yang berubah di `main`, sisi yang dilewati path filter tetap diberi tag `sha-<commit>` dari `latest`-nya lewat `docker buildx imagetools create`, sehingga rollback cukup menunjuk satu `sha-<commit>`.
- **Rollback aman tanpa down-migration:** Selama aturan migrasi aditif dijaga, image lama `sha-<commit>` tetap berjalan di skema Postgres yang sudah maju. Bila ada migrasi yang telanjur merusak kompatibilitas mundur, perbaikannya maju lewat commit baru.
