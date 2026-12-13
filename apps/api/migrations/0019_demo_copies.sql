-- Salinan Demo (issue #17, dokumen desain bagian 9): akun sementara per pengunjung. Akun seed juga satu salinan,
-- dengan expires_at NULL, agar aturan isolasi yang sama menjaga data sungguhan saat seed direset.
CREATE TABLE demo_copies (
    id BIGSERIAL PRIMARY KEY,
    expires_at TIMESTAMPTZ
);

ALTER TABLE users ADD COLUMN demo_copy_id BIGINT REFERENCES demo_copies(id);
CREATE INDEX users_demo_copy_id_idx ON users (demo_copy_id) WHERE demo_copy_id IS NOT NULL;
