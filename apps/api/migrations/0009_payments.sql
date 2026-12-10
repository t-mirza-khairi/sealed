-- Pembayaran QRIS per Milestone dan penguncian Tagihan saat QR dibuat (Issue #11).
-- Semua perubahan bersifat aditif (ADR-0007).

CREATE TABLE payments (
    id BIGSERIAL PRIMARY KEY,
    project_id BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    milestone_id BIGINT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
    order_id TEXT NOT NULL UNIQUE,
    gross_amount BIGINT NOT NULL CHECK (gross_amount > 0),
    qr_url TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
    paid_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX payments_project_id ON payments (project_id);
CREATE INDEX payments_milestone_id ON payments (milestone_id);

CREATE TABLE payment_invoices (
    payment_id BIGINT NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
    invoice_id BIGINT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    PRIMARY KEY (payment_id, invoice_id)
);
CREATE INDEX payment_invoices_invoice_id ON payment_invoices (invoice_id);
