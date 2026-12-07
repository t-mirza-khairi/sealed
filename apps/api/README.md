# Sealed API

Backend Rust (Axum + sqlx + Postgres + Garage S3).

## Alur kerja query `sqlx` (makro + mode offline)

Semua query statis di `src/` dan `tests/` memakai makro `sqlx` (`query!`, `query_as!`, `query_scalar!`) agar nama kolom, tipe data, nullability, dan parameter dicek saat compile. Cache metadata query disimpan di `.sqlx/` sehingga `docker build` dan kompilasi bisa berjalan tanpa Postgres (`SQLX_OFFLINE=true`).

Setiap kali mengubah skema migrasi (`migrations/`) atau query:

1. Pastikan Postgres lokal berjalan dan `DATABASE_URL` terisi (atau pakai `.env` / `.env.example`):
   ```bash
   docker compose up -d --wait postgres
   ```
2. Jalankan migrasi:
   ```bash
   cd apps/api
   sqlx migrate run
   ```
3. Perbarui cache `.sqlx/`:
   ```bash
   cargo sqlx prepare -- --all-targets
   ```
4. Commit perubahan `migrations/`, kode Rust, dan `.sqlx/` secara bersamaan. CI akan menjalankan `cargo sqlx prepare --check -- --all-targets` dan gagal bila `.sqlx/` tidak sinkron.

### Catatan penulisan query

- Query statis baru wajib memakai makro `sqlx`. Gunakan override nullability (`AS "col!"` untuk memaksa non-`Option`, `AS "col?"` untuk `Option`, atau `AS "col: Tipe"` untuk tipe khusus seperti `Json<T>`) bila inferensi Postgres kurang tepat.
- Query dinamis (misalnya filter opsional atau daftar `IN` dengan panjang berubah) tetap dapat memakai `QueryBuilder` + `push_bind`, atau dibuat statis dengan `($1::text IS NULL OR ...)` / `= ANY($1)`.
- Untuk memverifikasi kompilasi offline lokal tanpa menyentuh Postgres:
  ```bash
  SQLX_OFFLINE=true cargo check --all-targets
  ```
