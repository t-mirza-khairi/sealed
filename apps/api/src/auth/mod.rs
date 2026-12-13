//! Akun: daftar, masuk, keluar, dan extractor `CurrentUser` untuk rute yang butuh login.

pub mod google;
mod handlers;
pub(crate) mod password;
pub(crate) mod session;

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
        .route("/api/auth/role", post(handlers::choose_role))
        .route("/api/auth/google", get(handlers::google_start))
        .route("/api/auth/google/callback", get(handlers::google_callback))
}
