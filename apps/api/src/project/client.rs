//! Rute Klien lewat link `/p/{token}`, tanpa login (ADR-0004). Setiap rute hanya
//! menyentuh proyek yang hash token-nya cocok.

use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use serde::Deserialize;
use serde_json::json;
use sqlx::{PgConnection, Postgres, Transaction};

use super::{
    load, required,
    snapshot::{self, ClientProjectView, OriginalDownloadUrl},
    Project,
};
use crate::{
    error::{ApiError, JsonBody},
    evidence,
    milestone::{self, ApproveMilestoneBody},
    payment,
    revision::{
        create_round, respond_round, scope_guard, CreateRevisionRoundBody, RespondRevisionRoundBody,
    },
    token, AppState,
};

fn not_found() -> ApiError {
    ApiError(StatusCode::NOT_FOUND, "Link proyek tidak ditemukan.")
}

async fn project_id_by_token(conn: &mut PgConnection, token: &str) -> Result<i64, ApiError> {
    sqlx::query_scalar!(
        "SELECT id FROM projects WHERE client_token_hash = $1",
        &token::hash(token),
    )
    .fetch_optional(&mut *conn)
    .await?
    .ok_or_else(not_found)
}

async fn client_project_id_ready(s: &AppState, token: &str) -> Result<i64, ApiError> {
    let row = sqlx::query!(
        "SELECT id, contract_status FROM projects WHERE client_token_hash = $1",
        &token::hash(token),
    )
    .fetch_optional(&s.db)
    .await?
    .ok_or_else(not_found)?;
    // Draft yang belum dikirim atau sudah ditarik kembali bukan untuk dibaca Klien.
    if row.contract_status == "draft" {
        return Err(ApiError(
            StatusCode::CONFLICT,
            "Kontrak sedang disiapkan Freelancer.",
        ));
    }
    Ok(row.id)
}

pub async fn get(
    State(s): State<AppState>,
    Path(token): Path<String>,
) -> Result<Json<ClientProjectView>, ApiError> {
    let id = client_project_id_ready(&s, &token).await?;
    view(&s, id).await
}

pub async fn evidence(
    State(s): State<AppState>,
    Path(token): Path<String>,
) -> Result<Json<evidence::EvidencePackage>, ApiError> {
    let id = client_project_id_ready(&s, &token).await?;
    Ok(Json(evidence::load_package(&s.db, id).await?))
}

pub async fn verify_evidence(
    State(s): State<AppState>,
    Path(token): Path<String>,
) -> Result<Json<evidence::EvidenceVerification>, ApiError> {
    let id = client_project_id_ready(&s, &token).await?;
    Ok(Json(evidence::verify(&s.db, id).await?))
}

/// Proyek seperti yang dilihat Klien: Kontrak dan Milestone beserta Tagihannya.
async fn view(s: &AppState, id: i64) -> Result<Json<ClientProjectView>, ApiError> {
    Ok(Json(snapshot::client_project(s, id).await?))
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
    let id: Option<i64> = sqlx::query_scalar!(
        "UPDATE projects
         SET contract_status = 'approved', contract_approved_name = $2, contract_approved_at = now()
         WHERE client_token_hash = $1 AND contract_status = 'sent' RETURNING id",
        &hash,
        &name,
    )
    .fetch_optional(&mut *tx)
    .await?;
    let Some(id) = id else {
        let exists: Option<i64> = sqlx::query_scalar!(
            "SELECT id FROM projects WHERE client_token_hash = $1",
            &hash,
        )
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

/// Buka transaksi, cocokkan link token ke `project_id`, jalankan mutasi, commit, lalu muat ulang tampilan Klien.
async fn with_project_tx<T>(
    s: &AppState,
    token: &str,
    f: impl AsyncFnOnce(&mut Transaction<'_, Postgres>, i64) -> Result<T, ApiError>,
) -> Result<(i64, T, Json<ClientProjectView>), ApiError> {
    let mut tx = s.db.begin().await?;
    let project_id = project_id_by_token(&mut tx, token).await?;
    let out = f(&mut tx, project_id).await?;
    tx.commit().await?;
    Ok((project_id, out, view(s, project_id).await?))
}

/// Klien menyetujui Milestone `submitted`: Milestone terkunci dan Tagihannya terbit.
pub async fn approve_milestone(
    State(s): State<AppState>,
    Path((token, milestone_id)): Path<(String, i64)>,
    JsonBody(b): JsonBody<ApproveMilestoneBody>,
) -> Result<Json<ClientProjectView>, ApiError> {
    let (_, (), resp) = with_project_tx(&s, &token, async |tx, project_id| {
        milestone::approve(tx, project_id, milestone_id, b).await
    })
    .await?;
    Ok(resp)
}

/// Klien mengirim satu Paket Revisi (pin + catatan opsional) untuk Milestone `submitted`.
pub async fn create_revision_round(
    State(s): State<AppState>,
    Path((token, milestone_id)): Path<(String, i64)>,
    JsonBody(b): JsonBody<CreateRevisionRoundBody>,
) -> Result<(StatusCode, Json<ClientProjectView>), ApiError> {
    let validated = b.validate()?;
    let (project_id, round_id, resp) = with_project_tx(&s, &token, async |tx, project_id| {
        Ok(create_round(tx, project_id, milestone_id, validated).await?)
    })
    .await?;
    tokio::spawn(scope_guard::run(
        s.db.clone(),
        s.llm.clone(),
        s.llm_timeout,
        project_id,
        round_id,
    ));
    Ok((StatusCode::CREATED, resp))
}

/// Klien menyetujui atau menolak tiap Permintaan `out_of_scope` dan biaya Putaran tambahan (langkah 11).
pub async fn respond_revision_round(
    State(s): State<AppState>,
    Path((token, round_id)): Path<(String, i64)>,
    JsonBody(b): JsonBody<RespondRevisionRoundBody>,
) -> Result<Json<ClientProjectView>, ApiError> {
    let validated = b.validate()?;
    let (_, (), resp) = with_project_tx(&s, &token, async |tx, project_id| {
        Ok(respond_round(tx, project_id, round_id, validated).await?)
    })
    .await?;
    Ok(resp)
}

/// Klien membuat satu Pembayaran QRIS untuk seluruh Tagihan belum lunas di satu Milestone.
pub async fn create_payment(
    State(s): State<AppState>,
    Path((token, milestone_id)): Path<(String, i64)>,
) -> Result<(StatusCode, Json<ClientProjectView>), ApiError> {
    let project_id = project_id_by_token(&mut *s.db.acquire().await?, &token).await?;
    let created = payment::create_for_milestone(&s, project_id, milestone_id).await?;
    let status = if created {
        StatusCode::CREATED
    } else {
        StatusCode::OK
    };
    Ok((status, view(&s, project_id).await?))
}

/// "Simulasikan bayar" khusus `PAYMENT_MODE=sandbox`.
pub async fn simulate_payment(
    State(s): State<AppState>,
    Path((token, payment_id)): Path<(String, i64)>,
) -> Result<Json<ClientProjectView>, ApiError> {
    let project_id = project_id_by_token(&mut *s.db.acquire().await?, &token).await?;
    payment::simulate_for_project(&s, project_id, payment_id).await?;
    view(&s, project_id).await
}

/// Membuat presigned URL berumur pendek untuk mengunduh file asli setelah proyek lunas.
pub async fn download_file(
    State(s): State<AppState>,
    Path((token, file_id)): Path<(String, i64)>,
) -> Result<Json<OriginalDownloadUrl>, ApiError> {
    let project_id = project_id_by_token(&mut *s.db.acquire().await?, &token).await?;
    Ok(Json(
        snapshot::original_download_url(&s, project_id, file_id).await?,
    ))
}
