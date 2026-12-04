//! Akun: daftar, masuk, keluar, dan extractor `CurrentUser` untuk rute yang butuh login.

use argon2::{
    password_hash::{rand_core::OsRng, rand_core::RngCore, PasswordHash, SaltString},
    Argon2, PasswordHasher, PasswordVerifier,
};
use axum::{
    extract::{FromRequestParts, State},
    http::{header, request::Parts, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sha2::{Digest, Sha256};

use crate::AppState;

const COOKIE: &str = "session";
const SESSION_MAX_AGE_SECS: i64 = 30 * 24 * 3600;
// Atribut cookie sesi dari dokumen desain bagian 12.
const COOKIE_ATTRS: &str = "Path=/; HttpOnly; Secure; SameSite=Lax";
const SERVER_ERROR: &str = "Terjadi galat di server.";

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/auth/register", post(register))
        .route("/api/auth/login", post(login))
        .route("/api/auth/logout", post(logout))
        .route("/api/auth/me", get(me))
}

pub struct ApiError(StatusCode, &'static str);

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (self.0, Json(json!({ "message": self.1 }))).into_response()
    }
}

impl From<sqlx::Error> for ApiError {
    fn from(e: sqlx::Error) -> Self {
        eprintln!("galat db: {e}");
        ApiError(StatusCode::INTERNAL_SERVER_ERROR, SERVER_ERROR)
    }
}

/// Pengguna yang sudah masuk; rute yang memintanya menolak request tanpa sesi sah dengan 401.
#[derive(Serialize)]
pub struct CurrentUser {
    #[serde(skip)]
    pub id: i64,
    pub email: String,
    pub role: String,
}

impl FromRequestParts<AppState> for CurrentUser {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, s: &AppState) -> Result<Self, ApiError> {
        let unauthorized = || ApiError(StatusCode::UNAUTHORIZED, "Silakan masuk dulu.");
        let token = session_token(&parts.headers).ok_or_else(unauthorized)?;
        let row: Option<(i64, String, String)> = sqlx::query_as(
            "SELECT u.id, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id
             WHERE s.token_hash = $1 AND s.expires_at > now()",
        )
        .bind(hash_token(&token))
        .fetch_optional(&s.db)
        .await?;
        let (id, email, role) = row.ok_or_else(unauthorized)?;
        Ok(CurrentUser { id, email, role })
    }
}

#[derive(Deserialize)]
struct RegisterBody {
    email: String,
    password: String,
    role: String,
}

#[derive(Deserialize)]
struct LoginBody {
    email: String,
    password: String,
}

async fn register(State(s): State<AppState>, Json(b): Json<RegisterBody>) -> Result<Response, ApiError> {
    let email = b.email.trim().to_lowercase();
    if !email.contains('@') || email.len() > 254 {
        return Err(ApiError(StatusCode::BAD_REQUEST, "Email tidak valid."));
    }
    if b.password.chars().count() < 8 || b.password.len() > 256 {
        return Err(ApiError(StatusCode::BAD_REQUEST, "Password minimal 8 karakter."));
    }
    if b.role != "freelancer" && b.role != "client" {
        return Err(ApiError(StatusCode::BAD_REQUEST, "Peran harus Freelancer atau Klien."));
    }
    let password = b.password;
    let hash = tokio::task::spawn_blocking(move || {
        Argon2::default()
            .hash_password(password.as_bytes(), &SaltString::generate(&mut OsRng))
            .map(|h| h.to_string())
    })
    .await
    .expect("hash task panicked")
    .map_err(|_| ApiError(StatusCode::INTERNAL_SERVER_ERROR, SERVER_ERROR))?;

    let id: i64 = match sqlx::query_scalar(
        "INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id",
    )
    .bind(&email)
    .bind(&hash)
    .bind(&b.role)
    .fetch_one(&s.db)
    .await
    {
        Ok(id) => id,
        Err(sqlx::Error::Database(e)) if e.is_unique_violation() => {
            return Err(ApiError(StatusCode::CONFLICT, "Email sudah terdaftar."))
        }
        Err(e) => return Err(e.into()),
    };
    let cookie = create_session(&s, id).await?;
    Ok((
        StatusCode::CREATED,
        [(header::SET_COOKIE, cookie)],
        Json(CurrentUser { id, email, role: b.role }),
    )
        .into_response())
}

async fn login(State(s): State<AppState>, Json(b): Json<LoginBody>) -> Result<Response, ApiError> {
    let invalid = || ApiError(StatusCode::UNAUTHORIZED, "Email atau password salah.");
    let email = b.email.trim().to_lowercase();
    let row: Option<(i64, String, String)> =
        sqlx::query_as("SELECT id, password_hash, role FROM users WHERE email = $1")
            .bind(&email)
            .fetch_optional(&s.db)
            .await?;
    let (id, hash, role) = row.ok_or_else(invalid)?;
    let password = b.password;
    let matches = tokio::task::spawn_blocking(move || {
        PasswordHash::new(&hash)
            .is_ok_and(|h| Argon2::default().verify_password(password.as_bytes(), &h).is_ok())
    })
    .await
    .expect("verify task panicked");
    if !matches {
        return Err(invalid());
    }
    let cookie = create_session(&s, id).await?;
    Ok((
        [(header::SET_COOKIE, cookie)],
        Json(CurrentUser { id, email, role }),
    )
        .into_response())
}

async fn logout(State(s): State<AppState>, headers: HeaderMap) -> Result<Response, ApiError> {
    if let Some(token) = session_token(&headers) {
        sqlx::query("DELETE FROM sessions WHERE token_hash = $1")
            .bind(hash_token(&token))
            .execute(&s.db)
            .await?;
    }
    let clear = format!("{COOKIE}=; {COOKIE_ATTRS}; Max-Age=0");
    Ok((StatusCode::NO_CONTENT, [(header::SET_COOKIE, clear)]).into_response())
}

async fn me(p: CurrentUser) -> Json<CurrentUser> {
    Json(p)
}

/// Simpan sesi baru dan kembalikan nilai header `Set-Cookie`-nya.
async fn create_session(s: &AppState, user_id: i64) -> Result<String, ApiError> {
    let mut bytes = [0u8; 32];
    OsRng.fill_bytes(&mut bytes);
    let token: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
    sqlx::query(
        "INSERT INTO sessions (token_hash, user_id, expires_at)
         VALUES ($1, $2, now() + make_interval(secs => $3))",
    )
    .bind(hash_token(&token))
    .bind(user_id)
    .bind(SESSION_MAX_AGE_SECS as f64)
    .execute(&s.db)
    .await?;
    Ok(format!(
        "{COOKIE}={token}; {COOKIE_ATTRS}; Max-Age={SESSION_MAX_AGE_SECS}"
    ))
}

fn hash_token(token: &str) -> Vec<u8> {
    Sha256::digest(token.as_bytes()).to_vec()
}

fn session_token(headers: &HeaderMap) -> Option<String> {
    headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(';'))
        .find_map(|c| c.trim().strip_prefix(&format!("{COOKIE}=")).map(str::to_owned))
        .filter(|t| !t.is_empty())
}
