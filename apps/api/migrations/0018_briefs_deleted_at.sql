-- Hapus Brief sebagai soft delete (issue #174): baris dan Penawarannya tetap ada, hanya disembunyikan.
ALTER TABLE briefs ADD COLUMN deleted_at TIMESTAMPTZ;
