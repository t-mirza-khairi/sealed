//! Akun: daftar, masuk, keluar, dan extractor `CurrentUser` untuk rute yang butuh login.

mod handlers;
mod password;
mod session;

use axum::{
    routing::{get, post},
    Router,
};

use crate::AppState;

pub use session::CurrentUser;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/auth/register", post(handlers::register))
        .route("/api/auth/login", post(handlers::login))
        .route("/api/auth/logout", post(handlers::logout))
        .route("/api/auth/me", get(handlers::me))
}
