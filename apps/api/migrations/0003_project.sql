-- Proyek beserta Kontraknya (dokumen desain bagian 7 langkah 6 dan bagian 8).
CREATE TABLE projects (
    id BIGSERIAL PRIMARY KEY,
    freelancer_id BIGINT NOT NULL REFERENCES users(id),
    name TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('graphic_design', 'illustration', 'product_photo_editing')),
    client_name TEXT NOT NULL,
    client_whatsapp TEXT,
    -- SHA-256 dari token link `/p/{token}` untuk mencari proyek (ADR-0004).
    client_token_hash BYTEA NOT NULL UNIQUE,
    -- Token yang sama, dienkripsi ChaCha20-Poly1305 (nonce || ciphertext) dengan LINK_TOKEN_KEY,
    -- agar link bisa ditampilkan lagi ke Freelancer.
    client_token_encrypted BYTEA NOT NULL,
    contract_status TEXT NOT NULL DEFAULT 'draft' CHECK (contract_status IN ('draft', 'sent', 'approved')),
    price BIGINT NOT NULL,
    -- 8 butir scope sebagai objek JSON dengan kunci tetap, divalidasi API.
    scope JSONB NOT NULL,
    revision_quota INT NOT NULL,
    extra_revision_price BIGINT NOT NULL,
    contract_approved_name TEXT,
    contract_approved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE milestones (
    id BIGSERIAL PRIMARY KEY,
    project_id BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    position INT NOT NULL,
    title TEXT NOT NULL,
    percent INT NOT NULL,
    UNIQUE (project_id, position)
);

-- Rantai Paket Bukti per proyek: hash = sha256(prev_hash || kind || payload || created_at).
-- payload disimpan sebagai TEXT persis seperti yang di-hash (JSONB mengubah urutan kunci).
CREATE TABLE evidence_logs (
    id BIGSERIAL PRIMARY KEY,
    project_id BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    payload TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    prev_hash BYTEA,
    hash BYTEA NOT NULL,
    UNIQUE NULLS NOT DISTINCT (project_id, prev_hash)
);
