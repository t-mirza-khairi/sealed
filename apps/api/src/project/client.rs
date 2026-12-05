//! Rute Klien lewat link `/p/{token}`, tanpa login (ADR-0004). Setiap rute hanya
//! menyentuh proyek yang hash token-nya cocok.

use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};

use super::{load, milestone, required, Project};
use crate::{
    error::{ApiError, JsonBody},
    evidence, token, AppState,
};

fn not_found() -> ApiError {
    ApiError(StatusCode::NOT_FOUND, "Link proyek tidak ditemukan.")
}

pub async fn get(
    State(s): State<AppState>,
    Path(token): Path<String>,
) -> Result<Json<Value>, ApiError> {
    let (id, status): (i64, String) =
        sqlx::query_as("SELECT id, contract_status FROM projects WHERE client_token_hash = $1")
            .bind(token::hash(&token))
            .fetch_optional(&s.db)
            .await?
            .ok_or_else(not_found)?;
    // Draft yang belum dikirim atau sudah ditarik kembali bukan untuk dibaca Klien.
    if status == "draft" {
        return Err(ApiError(
            StatusCode::CONFLICT,
            "Kontrak sedang disiapkan Freelancer.",
        ));
    }
    let project = load(&mut *s.db.acquire().await?, id).await?;
    let mut body = serde_json::to_value(project).map_err(|_| ApiError::internal())?;
    body["milestones"] = json!(milestone::list(&s, id).await?);
    Ok(Json(body))
}

#[derive(Deserialize)]
pub struct ApproveBody {
    name: String,
}

impl ApproveBody {
    fn validate(&mut self) -> Result<(), ApiError> {
        self.name = required(&self.name, 100, "Ketik nama Anda untuk menyetujui Kontrak.")?;
        Ok(())
    }
}

/// Klien menyetujui Kontrak yang sudah dikirim: Kontrak terkunci dan rantai Paket Bukti dimulai.
pub async fn approve(
    State(s): State<AppState>,
    Path(token): Path<String>,
    JsonBody(mut b): JsonBody<ApproveBody>,
) -> Result<Json<Project>, ApiError> {
    b.validate()?;
    let name = b.name;
    let hash = token::hash(&token);
    let mut tx = s.db.begin().await?;
    let id: Option<i64> = sqlx::query_scalar(
        "UPDATE projects
         SET contract_status = 'approved', contract_approved_name = $2, contract_approved_at = now()
         WHERE client_token_hash = $1 AND contract_status = 'sent' RETURNING id",
    )
    .bind(&hash)
    .bind(&name)
    .fetch_optional(&mut *tx)
    .await?;
    let Some(id) = id else {
        let exists: Option<i64> =
            sqlx::query_scalar("SELECT id FROM projects WHERE client_token_hash = $1")
                .bind(&hash)
                .fetch_optional(&mut *tx)
                .await?;
        return Err(match exists {
            Some(_) => ApiError(
                StatusCode::CONFLICT,
                "Kontrak belum dikirim Freelancer atau sudah disetujui.",
            ),
            None => not_found(),
        });
    };
    let project = load(&mut tx, id).await?;
    evidence::append(
        &mut tx,
        id,
        evidence::CONTRACT_APPROVED,
        &json!({
            "approved_by": "pemegang link proyek",
            "client_name": name,
            "contract": project.contract,
        }),
    )
    .await?;
    tx.commit().await?;
    Ok(Json(project))
}
