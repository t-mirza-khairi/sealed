-- Brief pada Papan Brief dan pemeriksaan Brief AI (dokumen desain bagian 7 langkah 1-2, bagian 10, dan bagian 11).
CREATE TABLE briefs (
    id BIGSERIAL PRIMARY KEY,
    client_id BIGINT NOT NULL REFERENCES users(id),
    category TEXT NOT NULL CHECK (category IN ('graphic_design', 'illustration', 'product_photo_editing')),
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    budget BIGINT NOT NULL CHECK (budget >= 1),
    deadline TEXT NOT NULL,
    city TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'closed')),
    missing_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    ai_calls_used INT NOT NULL DEFAULT 0,
    last_check_hash TEXT,
    last_check_fallback BOOLEAN NOT NULL DEFAULT false,
    is_demo BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX briefs_status_created_idx ON briefs (status, created_at DESC);
CREATE INDEX briefs_client_id_idx ON briefs (client_id);
