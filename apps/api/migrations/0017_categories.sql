-- Kategori disimpan di tabel dan dibuat Klien (ADR 0008, issue #157). Aditif (ADR 0007):
-- kolom `category` tetap TEXT, CHECK tiga nilai diganti FOREIGN KEY ke slug.
CREATE TABLE categories (
    slug TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    normalized_label TEXT NOT NULL UNIQUE,
    deliverable TEXT NOT NULL,
    initial_concepts TEXT NOT NULL,
    format TEXT NOT NULL,
    exclusions TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO categories (slug, label, normalized_label, deliverable, initial_concepts, format, exclusions) VALUES
    ('graphic_design', 'Desain grafis', 'desain grafis',
     '1 logo final + variasi hitam-putih',
     '3 konsep, Klien memilih 1',
     'PNG transparan, SVG, 3000×3000 px',
     'Kartu nama, stiker, kemasan, mockup tambahan'),
    ('illustration', 'Ilustrasi', 'ilustrasi',
     '1 ilustrasi final berwarna penuh',
     '2 sketsa kasar, Klien memilih 1',
     'PNG dan JPG, 4000×4000 px, 300 dpi',
     'Animasi, ilustrasi tambahan, cetak fisik'),
    ('product_photo_editing', 'Edit foto produk', 'edit foto produk',
     '10 foto produk yang sudah diedit (latar bersih, warna dikoreksi)',
     '2 contoh gaya edit dari 1 foto, Klien memilih 1',
     'JPG 2000×2000 px untuk marketplace',
     'Pemotretan, retouch model, desain banner');

ALTER TABLE projects DROP CONSTRAINT projects_category_check,
    ADD FOREIGN KEY (category) REFERENCES categories(slug);
ALTER TABLE briefs DROP CONSTRAINT briefs_category_check,
    ADD FOREIGN KEY (category) REFERENCES categories(slug);
ALTER TABLE freelancer_profiles DROP CONSTRAINT freelancer_profiles_category_check,
    ADD FOREIGN KEY (category) REFERENCES categories(slug);
