use axum::{
    extract::{rejection::JsonRejection, FromRequest, Request},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::de::DeserializeOwned;
use serde_json::json;

/// Body JSON request. Bila gagal di-parse, klien mendapat 400 `{message}`, bukan teks 422 bawaan axum.
pub struct JsonBody<T>(pub T);

impl<T: DeserializeOwned, S: Send + Sync> FromRequest<S> for JsonBody<T> {
    type Rejection = ApiError;

    async fn from_request(req: Request, state: &S) -> Result<Self, Self::Rejection> {
        let Json(v) = Json::<T>::from_request(req, state)
            .await
            .map_err(|_: JsonRejection| {
                ApiError(StatusCode::BAD_REQUEST, "Data yang dikirim tidak valid.")
            })?;
        Ok(JsonBody(v))
    }
}

/// Galat yang dikirim ke klien sebagai `{ "message": ... }` berbahasa Indonesia.
#[derive(Debug)]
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
