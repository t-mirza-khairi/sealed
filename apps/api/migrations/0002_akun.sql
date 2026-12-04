CREATE TABLE users (
    id BIGSERIAL PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    peran TEXT NOT NULL CHECK (peran IN ('freelancer', 'klien')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Token sesi disimpan sebagai SHA-256; nilai mentahnya hanya ada di cookie.
CREATE TABLE sessions (
    token_hash BYTEA PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL
);
