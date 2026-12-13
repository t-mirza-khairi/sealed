//! Sesi login: token acak di cookie, hash SHA-256 di tabel `sessions`.

use axum::{
    extract::FromRequestParts,
    http::{header, request::Parts, HeaderMap, StatusCode},
};
use serde::Serialize;

use crate::{error::ApiError, token, AppState};

const COOKIE: &str = "session";
const MAX_AGE_SECS: i64 = 30 * 24 * 3600;
// Atribut cookie sesi dari dokumen desain bagian 12.
const COOKIE_ATTRS: &str = "Path=/; HttpOnly; Secure; SameSite=Lax";

/// Pengguna yang sudah masuk; rute yang memintanya menolak request tanpa sesi sah dengan 401.
#[derive(Serialize)]
pub struct CurrentUser {
    #[serde(skip)]
    pub id: i64,
    pub full_name: String,
    pub email: String,
    pub phone: String,
    /// `None` sampai pengguna memilih Peran lewat `POST /api/auth/role`.
    pub role: Option<String>,
}

impl FromRequestParts<AppState> for CurrentUser {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, s: &AppState) -> Result<Self, ApiError> {
        let unauthorized = || ApiError(StatusCode::UNAUTHORIZED, "Silakan masuk dulu.");
        let token = token_from(&parts.headers).ok_or_else(unauthorized)?;
        let row = sqlx::query!(
            "SELECT u.id, u.full_name, u.email, u.phone, u.role
             FROM sessions s JOIN users u ON u.id = s.user_id
             WHERE s.token_hash = $1 AND s.expires_at > now()",
            &token::hash(&token),
        )
        .fetch_optional(&s.db)
        .await?
        .ok_or_else(unauthorized)?;
        Ok(CurrentUser {
            id: row.id,
            full_name: row.full_name,
            email: row.email,
            phone: row.phone,
            role: row.role,
        })
    }
}

/// Simpan sesi baru dan kembalikan nilai header `Set-Cookie`-nya.
pub async fn create(s: &AppState, user_id: i64) -> Result<String, ApiError> {
    let token = token::new();
    sqlx::query!(
        "INSERT INTO sessions (token_hash, user_id, expires_at)
         VALUES ($1, $2, now() + make_interval(secs => $3))",
        &token::hash(&token),
        user_id,
        MAX_AGE_SECS as f64,
    )
    .execute(&s.db)
    .await?;
    Ok(format!(
        "{COOKIE}={token}; {COOKIE_ATTRS}; Max-Age={MAX_AGE_SECS}"
    ))
}

/// Hapus sesi dari cookie request (bila ada) dan kembalikan `Set-Cookie` yang mengosongkannya.
pub async fn end(s: &AppState, headers: &HeaderMap) -> Result<String, ApiError> {
    if let Some(token) = token_from(headers) {
        sqlx::query!(
            "DELETE FROM sessions WHERE token_hash = $1",
            &token::hash(&token),
        )
        .execute(&s.db)
        .await?;
    }
    Ok(format!("{COOKIE}=; {COOKIE_ATTRS}; Max-Age=0"))
}

pub fn demo_hint_cookie() -> String {
    format!("sealed_demo=1; Path=/; SameSite=Lax; Max-Age={MAX_AGE_SECS}")
}

pub fn clear_demo_hint_cookie() -> &'static str {
    "sealed_demo=; Path=/; SameSite=Lax; Max-Age=0"
}

pub(super) fn cookie_value(headers: &HeaderMap, name: &str) -> Option<String> {
    let prefix = format!("{name}=");
    headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(';'))
        .find_map(|c| c.trim().strip_prefix(&prefix).map(str::to_owned))
        .filter(|t| !t.is_empty())
}

fn token_from(headers: &HeaderMap) -> Option<String> {
    cookie_value(headers, COOKIE)
}
