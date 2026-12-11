-- Akun baru lahir tanpa Peran dan memilihnya sekali lewat POST /api/auth/role (issue #135). CHECK tetap berlaku untuk nilai non-NULL.
ALTER TABLE users ALTER COLUMN role DROP NOT NULL;
