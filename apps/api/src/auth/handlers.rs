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

#[derive(Deserialize)]
pub struct RegisterBody {
    email: String,
    password: String,
    role: String,
}

impl RegisterBody {
    fn validate(&mut self) -> Result<(), ApiError> {
        let bad = |msg| ApiError(StatusCode::BAD_REQUEST, msg);
        self.email = self.email.trim().to_lowercase();
        if !self.email.contains('@') || self.email.len() > 254 {
            return Err(bad("Email tidak valid."));
        }
        if self.password.chars().count() < 8 || self.password.len() > 256 {
            return Err(bad("Password minimal 8 karakter."));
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
    let email = b.email;
    let hash = password::hash(b.password).await?;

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
    let cookie = session::create(&s, id).await?;
    Ok((
        StatusCode::CREATED,
        [(header::SET_COOKIE, cookie)],
        Json(CurrentUser {
            id,
            email,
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
    let row: Option<(i64, String, String)> =
        sqlx::query_as("SELECT id, password_hash, role FROM users WHERE email = $1")
            .bind(&email)
            .fetch_optional(&s.db)
            .await?;
    let (id, hash, role) = row.ok_or_else(invalid)?;
    if !password::verify(b.password, hash).await {
        return Err(invalid());
    }
    let cookie = session::create(&s, id).await?;
    Ok((
        [(header::SET_COOKIE, cookie)],
        Json(CurrentUser { id, email, role }),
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
