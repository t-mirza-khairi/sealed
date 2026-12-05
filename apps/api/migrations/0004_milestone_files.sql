-- Status Milestone dan hasil unggahan (dokumen desain bagian 7 langkah 7).
ALTER TABLE milestones
    ADD COLUMN status TEXT NOT NULL DEFAULT 'in_progress'
        CHECK (status IN ('in_progress', 'submitted', 'approved'));

CREATE TABLE files (
    id BIGSERIAL PRIMARY KEY,
    milestone_id BIGINT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
    -- Nama file dari Freelancer, hanya untuk ditampilkan.
    name TEXT NOT NULL,
    -- `image` punya preview ber-watermark; `attachment` (SVG, PDF, ZIP) tidak.
    kind TEXT NOT NULL CHECK (kind IN ('image', 'attachment')),
    size BIGINT NOT NULL,
    -- Object key di bucket privat; original tidak pernah dilayani langsung.
    original_key TEXT NOT NULL,
    preview_key TEXT,
    sha256 BYTEA NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((kind = 'image') = (preview_key IS NOT NULL))
);
CREATE INDEX files_milestone_id ON files (milestone_id);
