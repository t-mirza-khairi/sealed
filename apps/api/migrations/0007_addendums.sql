-- Konfirmasi Freelancer, persetujuan Klien, dan Addendum (dokumen desain bagian 7 langkah 10-11).
-- Semua perubahan bersifat aditif (ADR-0007).

ALTER TABLE scope_items
    ADD COLUMN final_reason TEXT;

ALTER TABLE revision_rounds
    ADD COLUMN extra_round_price BIGINT CHECK (extra_round_price IS NULL OR extra_round_price >= 0),
    ADD COLUMN extra_round_status TEXT CHECK (extra_round_status IS NULL OR extra_round_status IN ('pending', 'approved', 'rejected'));

CREATE TABLE addendums (
    id BIGSERIAL PRIMARY KEY,
    project_id BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    milestone_id BIGINT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
    round_id BIGINT NOT NULL UNIQUE REFERENCES revision_rounds(id) ON DELETE CASCADE,
    total_amount BIGINT NOT NULL CHECK (total_amount >= 0),
    includes_extra_round BOOLEAN NOT NULL DEFAULT false,
    extra_round_price BIGINT CHECK (extra_round_price IS NULL OR extra_round_price >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX addendums_project_id ON addendums (project_id);
CREATE INDEX addendums_milestone_id ON addendums (milestone_id);

ALTER TABLE invoices
    ADD COLUMN addendum_id BIGINT UNIQUE REFERENCES addendums(id) ON DELETE CASCADE;
