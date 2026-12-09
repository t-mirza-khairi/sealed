-- Tambah nama lengkap dan nomor telepon pada akun pengguna.
-- Bersifat aditif (ADR-0007).
ALTER TABLE users
    ADD COLUMN full_name TEXT NOT NULL DEFAULT '',
    ADD COLUMN phone TEXT NOT NULL DEFAULT '';
