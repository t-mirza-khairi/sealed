-- Tambah identitas Google OAuth2 pada akun dan penyimpanan state PKCE sementara.
-- Bersifat aditif (ADR-0007).
ALTER TABLE users
    ADD COLUMN google_sub TEXT;

CREATE UNIQUE INDEX users_google_sub_uidx
    ON users (google_sub)
    WHERE google_sub IS NOT NULL;

CREATE TABLE oauth_states (
    state_hash BYTEA PRIMARY KEY,
    code_verifier TEXT NOT NULL,
    mode TEXT NOT NULL CHECK (mode IN ('login', 'register')),
    redirect_uri TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL
);
