-- Penawaran Freelancer atas Brief terbuka dan tautan ke proyek terpilih (dokumen desain bagian 7 langkah 3-5, bagian 10).
CREATE TABLE offers (
    id BIGSERIAL PRIMARY KEY,
    brief_id BIGINT NOT NULL REFERENCES briefs(id) ON DELETE CASCADE,
    freelancer_id BIGINT NOT NULL REFERENCES users(id),
    price BIGINT NOT NULL CHECK (price >= 1),
    duration_days INT NOT NULL CHECK (duration_days >= 1),
    revision_quota INT NOT NULL CHECK (revision_quota BETWEEN 0 AND 100),
    extra_revision_price BIGINT NOT NULL CHECK (extra_revision_price >= 1),
    note TEXT NOT NULL,
    portfolio_url TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (brief_id, freelancer_id)
);

CREATE INDEX offers_brief_id_idx ON offers (brief_id, created_at ASC, id ASC);

ALTER TABLE briefs
    ADD COLUMN selected_offer_id BIGINT REFERENCES offers(id),
    ADD COLUMN project_id BIGINT REFERENCES projects(id);

ALTER TABLE projects
    ADD COLUMN brief_id BIGINT REFERENCES briefs(id);
