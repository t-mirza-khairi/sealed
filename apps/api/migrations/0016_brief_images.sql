-- Gambar referensi Brief (issue #154): diunggah Klien sebelum Brief diposting, lalu ditempelkan
-- lewat `image_ids` di POST /api/briefs. Gambar yang belum ditempel punya brief_id dan position NULL.
CREATE TABLE brief_images (
    id BIGSERIAL PRIMARY KEY,
    client_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    brief_id BIGINT REFERENCES briefs(id) ON DELETE CASCADE,
    position SMALLINT CHECK (position BETWEEN 0 AND 2),
    original_key TEXT NOT NULL,
    thumbnail_key TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((brief_id IS NULL) = (position IS NULL)),
    UNIQUE (brief_id, position)
);

CREATE INDEX brief_images_client_id_idx ON brief_images (client_id);
