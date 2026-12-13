//! Handler HTTP `/api/auth/*`: validasi input, lalu panggil `password` dan `session`.

use axum::{
    extract::{Query, State},
    http::{header, HeaderMap, StatusCode},
    response::{AppendHeaders, IntoResponse, Redirect, Response},
    Json,
};
use serde::Deserialize;

use super::{google, password, session, CurrentUser};
use crate::{
    error::{ApiError, JsonBody},
    token, AppState,
};

#[derive(Deserialize)]
pub struct RegisterBody {
    full_name: String,
    email: String,
    phone: String,
    password: String,
    password_confirmation: String,
    role: Option<String>,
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
        if let Some(role) = &self.role {
            validate_role(role)?;
        }
        Ok(())
    }
}

fn validate_role(role: &str) -> Result<(), ApiError> {
    if role != "freelancer" && role != "client" {
        return Err(ApiError(
            StatusCode::BAD_REQUEST,
            "Peran harus Freelancer atau Klien.",
        ));
    }
    Ok(())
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
        b.role.as_deref(),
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
        AppendHeaders([
            (header::SET_COOKIE, cookie),
            (header::SET_COOKIE, session::clear_demo_hint_cookie().into()),
        ]),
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
        "SELECT id, full_name, phone, password_hash, role, demo_copy_id FROM users WHERE email = $1",
        &email,
    )
    .fetch_optional(&s.db)
    .await?
    .ok_or_else(invalid)?;
    if row.password_hash.is_empty() || !password::verify(b.password, row.password_hash).await {
        return Err(invalid());
    }
    let cookie = session::create(&s, row.id).await?;
    let demo_cookie = if row.demo_copy_id.is_some() {
        session::demo_hint_cookie()
    } else {
        session::clear_demo_hint_cookie().into()
    };
    Ok((
        AppendHeaders([
            (header::SET_COOKIE, cookie),
            (header::SET_COOKIE, demo_cookie),
        ]),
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
    Ok((
        StatusCode::NO_CONTENT,
        AppendHeaders([
            (header::SET_COOKIE, clear),
            (header::SET_COOKIE, session::clear_demo_hint_cookie().into()),
        ]),
    )
        .into_response())
}

pub async fn me(user: CurrentUser) -> Json<CurrentUser> {
    Json(user)
}

#[derive(Deserialize)]
pub struct RoleBody {
    role: String,
}

/// Pilih Peran sekali; `WHERE role IS NULL` menolak penggantian walau dua request berlomba.
pub async fn choose_role(
    State(s): State<AppState>,
    mut user: CurrentUser,
    JsonBody(b): JsonBody<RoleBody>,
) -> Result<Json<CurrentUser>, ApiError> {
    validate_role(&b.role)?;
    let updated = sqlx::query!(
        "UPDATE users SET role = $1 WHERE id = $2 AND role IS NULL",
        &b.role,
        user.id,
    )
    .execute(&s.db)
    .await?;
    if updated.rows_affected() == 0 {
        return Err(ApiError(StatusCode::CONFLICT, "Peran sudah dipilih."));
    }
    user.role = Some(b.role);
    Ok(Json(user))
}

const OAUTH_STATE_COOKIE: &str = "oauth_state";
const OAUTH_STATE_COOKIE_ATTRS: &str = "Path=/; HttpOnly; Secure; SameSite=Lax";
const OAUTH_STATE_TTL_SECS: f64 = 600.0;

#[derive(Deserialize)]
pub struct GoogleStartQuery {
    mode: Option<String>,
}

fn normalize_auth_mode(mode: Option<&str>) -> &'static str {
    if mode == Some("register") {
        "register"
    } else {
        "login"
    }
}

fn first_header_value<'a>(headers: &'a HeaderMap, name: &str) -> Option<&'a str> {
    headers
        .get(name)?
        .to_str()
        .ok()?
        .split(',')
        .next()
        .map(str::trim)
        .filter(|v| !v.is_empty())
}

fn resolve_redirect_uri(s: &AppState, headers: &HeaderMap) -> String {
    if let Some(uri) = &s.google_redirect_uri {
        return uri.clone();
    }
    let host = first_header_value(headers, "x-forwarded-host")
        .or_else(|| first_header_value(headers, header::HOST.as_str()))
        .filter(|h| {
            !h.chars()
                .any(|c| c.is_whitespace() || matches!(c, '/' | '@' | '?' | '#'))
        })
        .unwrap_or("localhost:3000");
    let proto = match first_header_value(headers, "x-forwarded-proto") {
        Some(p) if p.eq_ignore_ascii_case("https") => "https",
        Some(p) if p.eq_ignore_ascii_case("http") => "http",
        _ if host.starts_with("localhost") || host.starts_with("127.0.0.1") => "http",
        _ => "https",
    };
    format!("{proto}://{host}/auth/callback/google")
}

pub async fn google_start(
    State(s): State<AppState>,
    Query(q): Query<GoogleStartQuery>,
    headers: HeaderMap,
) -> Result<Response, ApiError> {
    let mode = normalize_auth_mode(q.mode.as_deref());
    let Some(google) = &s.google_oauth else {
        return Ok(Redirect::to(&format!("/{mode}?error=google_not_configured")).into_response());
    };

    let state = token::new();
    let code_verifier = token::new();
    let code_challenge = google::pkce_challenge(&code_verifier);
    let redirect_uri = resolve_redirect_uri(&s, &headers);

    sqlx::query!(
        "INSERT INTO oauth_states (state_hash, code_verifier, mode, redirect_uri, expires_at)
         VALUES ($1, $2, $3, $4, now() + make_interval(secs => $5))",
        &token::hash(&state),
        &code_verifier,
        mode,
        &redirect_uri,
        OAUTH_STATE_TTL_SECS,
    )
    .execute(&s.db)
    .await?;

    let auth_url = google.authorization_url(&redirect_uri, &state, &code_challenge);
    let cookie = format!("{OAUTH_STATE_COOKIE}={state}; {OAUTH_STATE_COOKIE_ATTRS}; Max-Age=600");
    Ok((
        [(header::SET_COOKIE, cookie)],
        Redirect::to(&auth_url),
    )
        .into_response())
}

#[derive(Deserialize)]
pub struct GoogleCallbackQuery {
    code: Option<String>,
    state: Option<String>,
    error: Option<String>,
}

fn clear_oauth_cookie() -> String {
    format!("{OAUTH_STATE_COOKIE}=; {OAUTH_STATE_COOKIE_ATTRS}; Max-Age=0")
}

fn oauth_error_redirect(mode: &str, code: &str) -> Response {
    (
        [(header::SET_COOKIE, clear_oauth_cookie())],
        Redirect::to(&format!("/{mode}?error={code}")),
    )
        .into_response()
}

async fn upsert_google_user(
    db: &sqlx::PgPool,
    sub: &str,
    email: &str,
    full_name: &str,
) -> Result<Option<i64>, ApiError> {
    let mut tx = db.begin().await?;
    if let Some(id) = sqlx::query_scalar!(
        "SELECT id FROM users WHERE google_sub = $1",
        sub,
    )
    .fetch_optional(&mut *tx)
    .await?
    {
        tx.commit().await?;
        return Ok(Some(id));
    }

    // Coba insert dulu bila email belum ada; ON CONFLICT menghindari 500 saat dua callback paralel berlomba.
    if let Some(id) = sqlx::query_scalar!(
        "INSERT INTO users (full_name, email, phone, password_hash, role, google_sub)
         VALUES ($1, $2, '', '', NULL, $3)
         ON CONFLICT (email) DO NOTHING
         RETURNING id",
        full_name,
        email,
        sub,
    )
    .fetch_optional(&mut *tx)
    .await?
    {
        tx.commit().await?;
        return Ok(Some(id));
    }

    let Some(existing) = sqlx::query!(
        "SELECT id, google_sub FROM users WHERE email = $1 FOR UPDATE",
        email,
    )
    .fetch_optional(&mut *tx)
    .await?
    else {
        return Ok(None);
    };

    if let Some(existing_sub) = existing.google_sub {
        return Ok((existing_sub == sub).then_some(existing.id));
    }

    sqlx::query!(
        "UPDATE users
         SET google_sub = $1,
             full_name = CASE WHEN full_name = '' THEN $2 ELSE full_name END
         WHERE id = $3",
        sub,
        full_name,
        existing.id,
    )
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(Some(existing.id))
}

pub async fn google_callback(
    State(s): State<AppState>,
    Query(q): Query<GoogleCallbackQuery>,
    headers: HeaderMap,
) -> Result<Response, ApiError> {
    let cookie_state = session::cookie_value(&headers, OAUTH_STATE_COOKIE);
    let consumed = match (&q.state, &cookie_state) {
        (Some(state), Some(cookie)) if state == cookie => sqlx::query!(
            "DELETE FROM oauth_states
             WHERE state_hash = $1 AND expires_at > now()
             RETURNING code_verifier, mode, redirect_uri",
            &token::hash(state),
        )
        .fetch_optional(&s.db)
        .await?,
        _ => None,
    };

    let mode = normalize_auth_mode(consumed.as_ref().map(|r| r.mode.as_str()));

    if q.error.as_deref() == Some("access_denied") {
        let code = if consumed.is_some() {
            "google_cancelled"
        } else {
            "google_failed"
        };
        return Ok(oauth_error_redirect(mode, code));
    }

    let Some(google) = &s.google_oauth else {
        return Ok(oauth_error_redirect(mode, "google_not_configured"));
    };
    let Some(state_row) = consumed else {
        return Ok(oauth_error_redirect(mode, "google_failed"));
    };
    let Some(code) = q.code.as_deref().map(str::trim).filter(|c| !c.is_empty()) else {
        return Ok(oauth_error_redirect(mode, "google_failed"));
    };
    if q.error.is_some() {
        return Ok(oauth_error_redirect(mode, "google_failed"));
    }

    let info = match google
        .exchange_code(code, &state_row.code_verifier, &state_row.redirect_uri)
        .await
    {
        Ok(info) => info,
        Err(e) => {
            eprintln!("oauth google gagal: {e}");
            return Ok(oauth_error_redirect(mode, "google_failed"));
        }
    };

    let sub = info.sub.trim();
    let email = info.email.trim().to_lowercase();
    if sub.is_empty() || !info.email_verified || !email.contains('@') || email.len() > 254 {
        return Ok(oauth_error_redirect(mode, "google_failed"));
    }

    let fallback_name = email.split('@').next().unwrap_or("Pengguna Google");
    let raw_name = info.name.trim();
    let full_name: String = if raw_name.chars().count() >= 2 {
        raw_name
    } else {
        fallback_name
    }
    .chars()
    .take(120)
    .collect();

    let Some(user_id) = upsert_google_user(&s.db, sub, &email, &full_name).await? else {
        return Ok(oauth_error_redirect(mode, "google_failed"));
    };

    let session_cookie = session::create(&s, user_id).await?;
    let mut res = Redirect::to("/dashboard").into_response();
    let headers_mut = res.headers_mut();
    headers_mut.append(
        header::SET_COOKIE,
        session_cookie.parse().expect("cookie sesi valid"),
    );
    headers_mut.append(
        header::SET_COOKIE,
        clear_oauth_cookie().parse().expect("cookie oauth valid"),
    );
    headers_mut.append(
        header::SET_COOKIE,
        session::clear_demo_hint_cookie()
            .parse()
            .expect("cookie demo valid"),
    );
    Ok(res)
}
