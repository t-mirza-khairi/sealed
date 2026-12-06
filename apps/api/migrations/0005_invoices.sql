-- Persetujuan Milestone dan Tagihan (dokumen desain bagian 7 langkah 12 dan aturan Status Milestone).
-- Gambar konsep yang dipilih Klien saat menyetujui Milestone konsep.
ALTER TABLE milestones ADD COLUMN selected_file_id BIGINT REFERENCES files(id);

-- Tagihan selalu milik satu Milestone; Tagihan Addendum nanti menempel ke Milestone yang sama.
CREATE TABLE invoices (
    id BIGSERIAL PRIMARY KEY,
    milestone_id BIGINT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
    amount BIGINT NOT NULL CHECK (amount >= 0),
    status TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'paid')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX invoices_milestone_id ON invoices (milestone_id);
