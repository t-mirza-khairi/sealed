-- Profil Freelancer dan portofolio (dokumen desain bagian 6). Nama tetap di users.full_name.
CREATE TABLE freelancer_profiles (
    user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    city TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('graphic_design', 'illustration', 'product_photo_editing')),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Butir portofolio: gambar di bucket privat (keluar lewat presigned URL) atau link luar.
CREATE TABLE portfolio_items (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('image', 'link')),
    image_key TEXT,
    url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((kind = 'image') = (image_key IS NOT NULL) AND (kind = 'link') = (url IS NOT NULL))
);
CREATE INDEX portfolio_items_user_id ON portfolio_items (user_id);

-- Akun Klien pemilik proyek, untuk dashboard Klien. Diisi saat Klien memilih Penawaran;
-- proyek jalur pintas tidak punya akun Klien. Aksi Klien tetap lewat /p/{token} (ADR-0004).
ALTER TABLE projects ADD COLUMN client_id BIGINT REFERENCES users(id);
CREATE INDEX projects_client_id ON projects (client_id);
