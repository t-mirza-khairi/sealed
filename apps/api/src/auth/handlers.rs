//! Handler HTTP `/api/auth/*`: validasi input, lalu panggil `password` dan `session`.

use axum::{
    extract::State,
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;

use super::{password, session, CurrentUser};
use crate::{
    error::{ApiError, JsonBody},
    AppState,
};

fn default_role() -> String {
    "freelancer".to_owned()
}

#[derive(Deserialize)]
pub struct RegisterBody {
    full_name: String,
    email: String,
    phone: String,
    password: String,
    password_confirmation: String,
    #[serde(default = "default_role")]
    role: String,
}

impl RegisterBody {
    fn validate(&mut self) -> Result<(), ApiError> {
        let bad = |msg| ApiError(StatusCode::BAD_REQUEST, msg);
        self.full_name = self.full_name.trim().to_owned();
        let name_len = self.full_name.chars().count();
        if name_len < 2 {
            return Err(bad("Nama lengkap minimal 2 karakter."));
        }
        if name_len > 120 {
            return Err(bad("Nama lengkap terlalu panjang."));
        }
        self.email = self.email.trim().to_lowercase();
        if !self.email.contains('@') || self.email.len() > 254 {
            return Err(bad("Email tidak valid."));
        }
        self.phone = self.phone.trim().to_owned();
        let digits = self.phone.chars().filter(|c| c.is_ascii_digit()).count();
        if digits < 9 || self.phone.chars().count() > 30 {
            return Err(bad("Nomor telepon tidak valid (minimal 9 digit)."));
        }
        if self.password.chars().count() < 8 || self.password.len() > 256 {
            return Err(bad("Password minimal 8 karakter."));
        }
        if self.password_confirmation != self.password {
            return Err(bad("Konfirmasi password tidak cocok."));
        }
        if self.role != "freelancer" && self.role != "client" {
            return Err(bad("Peran harus Freelancer atau Klien."));
        }
        Ok(())
    }
}

#[derive(Deserialize)]
pub struct LoginBody {
    email: String,
    password: String,
}

pub async fn register(
    State(s): State<AppState>,
    JsonBody(mut b): JsonBody<RegisterBody>,
) -> Result<Response, ApiError> {
    b.validate()?;
    let full_name = b.full_name;
    let email = b.email;
    let phone = b.phone;
    let hash = password::hash(b.password).await?;

    let id: i64 = match sqlx::query_scalar!(
        "INSERT INTO users (full_name, email, phone, password_hash, role)
         VALUES ($1, $2, $3, $4, $5) RETURNING id",
        &full_name,
        &email,
        &phone,
        &hash,
        &b.role,
    )
    .fetch_one(&s.db)
    .await
    {
        Ok(id) => id,
        Err(sqlx::Error::Database(e)) if e.is_unique_violation() => {
            return Err(ApiError(StatusCode::CONFLICT, "Email sudah terdaftar."))
        }
        Err(e) => return Err(e.into()),
    };
    let cookie = session::create(&s, id).await?;
    Ok((
        StatusCode::CREATED,
        [(header::SET_COOKIE, cookie)],
        Json(CurrentUser {
            id,
            full_name,
            email,
            phone,
            role: b.role,
        }),
    )
        .into_response())
}

pub async fn login(
    State(s): State<AppState>,
    JsonBody(b): JsonBody<LoginBody>,
) -> Result<Response, ApiError> {
    let invalid = || ApiError(StatusCode::UNAUTHORIZED, "Email atau password salah.");
    let email = b.email.trim().to_lowercase();
    let row = sqlx::query!(
        "SELECT id, full_name, phone, password_hash, role FROM users WHERE email = $1",
        &email,
    )
    .fetch_optional(&s.db)
    .await?
    .ok_or_else(invalid)?;
    if !password::verify(b.password, row.password_hash).await {
        return Err(invalid());
    }
    let cookie = session::create(&s, row.id).await?;
    Ok((
        [(header::SET_COOKIE, cookie)],
        Json(CurrentUser {
            id: row.id,
            full_name: row.full_name,
            email,
            phone: row.phone,
            role: row.role,
        }),
    )
        .into_response())
}

pub async fn logout(State(s): State<AppState>, headers: HeaderMap) -> Result<Response, ApiError> {
    let clear = session::end(&s, &headers).await?;
    Ok((StatusCode::NO_CONTENT, [(header::SET_COOKIE, clear)]).into_response())
}

pub async fn me(user: CurrentUser) -> Json<CurrentUser> {
    Json(user)
}
