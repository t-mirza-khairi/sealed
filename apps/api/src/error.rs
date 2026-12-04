use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;

/// Galat yang dikirim ke klien sebagai `{ "message": ... }` berbahasa Indonesia.
pub struct ApiError(pub StatusCode, pub &'static str);

impl ApiError {
    pub fn internal() -> Self {
        ApiError(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Terjadi galat di server.",
        )
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (self.0, Json(json!({ "message": self.1 }))).into_response()
    }
}

impl From<sqlx::Error> for ApiError {
    fn from(e: sqlx::Error) -> Self {
        eprintln!("galat db: {e}");
        ApiError::internal()
    }
}
