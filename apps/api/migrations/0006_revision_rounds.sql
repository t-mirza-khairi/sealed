-- Paket Revisi dan Penjaga Scope (dokumen desain bagian 7 langkah 8-9 dan bagian 11).
ALTER TABLE projects ADD COLUMN ai_calls_used INT NOT NULL DEFAULT 0;

CREATE TABLE revision_rounds (
    id BIGSERIAL PRIMARY KEY,
    project_id BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    milestone_id BIGINT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'awaiting_label'
        CHECK (status IN ('awaiting_label', 'awaiting_freelancer', 'awaiting_client', 'done')),
    ai_note TEXT,
    used_quota BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX revision_rounds_milestone_id ON revision_rounds (milestone_id);
CREATE INDEX revision_rounds_project_id ON revision_rounds (project_id);

CREATE TABLE scope_items (
    id BIGSERIAL PRIMARY KEY,
    round_id BIGINT NOT NULL REFERENCES revision_rounds(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('pin', 'note')),
    file_id BIGINT REFERENCES files(id) ON DELETE CASCADE,
    x DOUBLE PRECISION,
    y DOUBLE PRECISION,
    comment TEXT NOT NULL,
    ai_label TEXT CHECK (ai_label IS NULL OR ai_label IN ('in_scope', 'out_of_scope')),
    ai_reason TEXT,
    ai_suggested_price BIGINT CHECK (ai_suggested_price IS NULL OR ai_suggested_price >= 0),
    final_label TEXT CHECK (final_label IS NULL OR final_label IN ('in_scope', 'out_of_scope')),
    final_price BIGINT CHECK (final_price IS NULL OR final_price >= 0),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    CHECK (
        (kind = 'pin' AND file_id IS NOT NULL AND x IS NOT NULL AND y IS NOT NULL)
        OR (kind = 'note' AND file_id IS NULL AND x IS NULL AND y IS NULL)
    )
);
CREATE INDEX scope_items_round_id ON scope_items (round_id);
