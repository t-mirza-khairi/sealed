-- Penanda deterministik bahwa Milestone menunggu unggahan hasil Addendum baru sebelum dikirim ulang.
-- Bersifat aditif (ADR-0007).
ALTER TABLE milestones
    ADD COLUMN pending_addendum_upload BOOLEAN NOT NULL DEFAULT false;
