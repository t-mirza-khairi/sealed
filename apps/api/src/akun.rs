//! Akun: daftar, masuk, keluar, dan extractor `Pengguna` untuk rute yang butuh login.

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

const COOKIE: &str = "sesi";
const UMUR_SESI_DETIK: i64 = 30 * 24 * 3600;
// Atribut cookie sesi dari dokumen desain bagian 12.
const ATRIBUT_COOKIE: &str = "Path=/; HttpOnly; Secure; SameSite=Lax";
const GALAT_SERVER: &str = "Terjadi galat di server.";

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/akun/daftar", post(daftar))
        .route("/api/akun/masuk", post(masuk))
        .route("/api/akun/keluar", post(keluar))
        .route("/api/akun/saya", get(saya))
}

pub struct Galat(StatusCode, &'static str);

impl IntoResponse for Galat {
    fn into_response(self) -> Response {
        (self.0, Json(json!({ "pesan": self.1 }))).into_response()
    }
}

impl From<sqlx::Error> for Galat {
    fn from(e: sqlx::Error) -> Self {
        eprintln!("galat db: {e}");
        Galat(StatusCode::INTERNAL_SERVER_ERROR, GALAT_SERVER)
    }
}

/// Pengguna yang sudah masuk; rute yang memintanya menolak request tanpa sesi sah dengan 401.
#[derive(Serialize)]
pub struct Pengguna {
    #[serde(skip)]
    pub id: i64,
    pub email: String,
    pub peran: String,
}

impl FromRequestParts<AppState> for Pengguna {
    type Rejection = Galat;

    async fn from_request_parts(parts: &mut Parts, s: &AppState) -> Result<Self, Galat> {
        let belum_masuk = || Galat(StatusCode::UNAUTHORIZED, "Silakan masuk dulu.");
        let token = token_dari_cookie(&parts.headers).ok_or_else(belum_masuk)?;
        let row: Option<(i64, String, String)> = sqlx::query_as(
            "SELECT u.id, u.email, u.peran FROM sessions s JOIN users u ON u.id = s.user_id
             WHERE s.token_hash = $1 AND s.expires_at > now()",
        )
        .bind(hash_token(&token))
        .fetch_optional(&s.db)
        .await?;
        let (id, email, peran) = row.ok_or_else(belum_masuk)?;
        Ok(Pengguna { id, email, peran })
    }
}

#[derive(Deserialize)]
struct Daftar {
    email: String,
    password: String,
    peran: String,
}

#[derive(Deserialize)]
struct Masuk {
    email: String,
    password: String,
}

async fn daftar(State(s): State<AppState>, Json(b): Json<Daftar>) -> Result<Response, Galat> {
    let email = b.email.trim().to_lowercase();
    if !email.contains('@') || email.len() > 254 {
        return Err(Galat(StatusCode::BAD_REQUEST, "Email tidak valid."));
    }
    if b.password.chars().count() < 8 || b.password.len() > 256 {
        return Err(Galat(StatusCode::BAD_REQUEST, "Password minimal 8 karakter."));
    }
    if b.peran != "freelancer" && b.peran != "klien" {
        return Err(Galat(StatusCode::BAD_REQUEST, "Peran harus freelancer atau klien."));
    }
    let password = b.password;
    let hash = tokio::task::spawn_blocking(move || {
        Argon2::default()
            .hash_password(password.as_bytes(), &SaltString::generate(&mut OsRng))
            .map(|h| h.to_string())
    })
    .await
    .expect("tugas hash panik")
    .map_err(|_| Galat(StatusCode::INTERNAL_SERVER_ERROR, GALAT_SERVER))?;

    let id: i64 = match sqlx::query_scalar(
        "INSERT INTO users (email, password_hash, peran) VALUES ($1, $2, $3) RETURNING id",
    )
    .bind(&email)
    .bind(&hash)
    .bind(&b.peran)
    .fetch_one(&s.db)
    .await
    {
        Ok(id) => id,
        Err(sqlx::Error::Database(e)) if e.is_unique_violation() => {
            return Err(Galat(StatusCode::CONFLICT, "Email sudah terdaftar."))
        }
        Err(e) => return Err(e.into()),
    };
    let cookie = buat_sesi(&s, id).await?;
    Ok((
        StatusCode::CREATED,
        [(header::SET_COOKIE, cookie)],
        Json(Pengguna { id, email, peran: b.peran }),
    )
        .into_response())
}

async fn masuk(State(s): State<AppState>, Json(b): Json<Masuk>) -> Result<Response, Galat> {
    let salah = || Galat(StatusCode::UNAUTHORIZED, "Email atau password salah.");
    let email = b.email.trim().to_lowercase();
    let row: Option<(i64, String, String)> =
        sqlx::query_as("SELECT id, password_hash, peran FROM users WHERE email = $1")
            .bind(&email)
            .fetch_optional(&s.db)
            .await?;
    let (id, hash, peran) = row.ok_or_else(salah)?;
    let password = b.password;
    let cocok = tokio::task::spawn_blocking(move || {
        PasswordHash::new(&hash)
            .is_ok_and(|h| Argon2::default().verify_password(password.as_bytes(), &h).is_ok())
    })
    .await
    .expect("tugas verifikasi panik");
    if !cocok {
        return Err(salah());
    }
    let cookie = buat_sesi(&s, id).await?;
    Ok((
        [(header::SET_COOKIE, cookie)],
        Json(Pengguna { id, email, peran }),
    )
        .into_response())
}

async fn keluar(State(s): State<AppState>, headers: HeaderMap) -> Result<Response, Galat> {
    if let Some(token) = token_dari_cookie(&headers) {
        sqlx::query("DELETE FROM sessions WHERE token_hash = $1")
            .bind(hash_token(&token))
            .execute(&s.db)
            .await?;
    }
    let hapus = format!("{COOKIE}=; {ATRIBUT_COOKIE}; Max-Age=0");
    Ok((StatusCode::NO_CONTENT, [(header::SET_COOKIE, hapus)]).into_response())
}

async fn saya(p: Pengguna) -> Json<Pengguna> {
    Json(p)
}

/// Simpan sesi baru dan kembalikan nilai header `Set-Cookie`-nya.
async fn buat_sesi(s: &AppState, user_id: i64) -> Result<String, Galat> {
    let mut bytes = [0u8; 32];
    OsRng.fill_bytes(&mut bytes);
    let token: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
    sqlx::query(
        "INSERT INTO sessions (token_hash, user_id, expires_at)
         VALUES ($1, $2, now() + make_interval(secs => $3))",
    )
    .bind(hash_token(&token))
    .bind(user_id)
    .bind(UMUR_SESI_DETIK as f64)
    .execute(&s.db)
    .await?;
    Ok(format!(
        "{COOKIE}={token}; {ATRIBUT_COOKIE}; Max-Age={UMUR_SESI_DETIK}"
    ))
}

fn hash_token(token: &str) -> Vec<u8> {
    Sha256::digest(token.as_bytes()).to_vec()
}

fn token_dari_cookie(headers: &HeaderMap) -> Option<String> {
    headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(';'))
        .find_map(|c| c.trim().strip_prefix(&format!("{COOKIE}=")).map(str::to_owned))
        .filter(|t| !t.is_empty())
}
