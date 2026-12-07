//! Rute Klien lewat link `/p/{token}`, tanpa login (ADR-0004). Setiap rute hanya
//! menyentuh proyek yang hash token-nya cocok.

use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};

use super::{
    load, milestone, required,
    revision::{create_round, respond_round, CreateRevisionRoundBody, RespondRevisionRoundBody},
    Project,
};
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
    let row = sqlx::query!(
        "SELECT id, contract_status FROM projects WHERE client_token_hash = $1",
        &token::hash(&token),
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
    view(&s, row.id).await
}

/// Proyek seperti yang dilihat Klien: Kontrak dan Milestone beserta Tagihannya.
async fn view(s: &AppState, id: i64) -> Result<Json<Value>, ApiError> {
    let project = load(&mut *s.db.acquire().await?, id).await?;
    let mut body = serde_json::to_value(project).map_err(|_| ApiError::internal())?;
    body["milestones"] = json!(milestone::list_client(s, id).await?);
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

#[derive(Deserialize)]
pub struct ApproveMilestoneBody {
    /// Wajib untuk Milestone konsep, dilarang untuk Milestone lain.
    selected_file_id: Option<i64>,
}

/// Klien menyetujui Milestone `submitted`: Milestone terkunci dan Tagihannya terbit. Milestone
/// konsep (yang pertama, bila Kontrak punya lebih dari satu Milestone) sekaligus memilih gambar.
pub async fn approve_milestone(
    State(s): State<AppState>,
    Path((token, milestone_id)): Path<(String, i64)>,
    JsonBody(b): JsonBody<ApproveMilestoneBody>,
) -> Result<Json<Value>, ApiError> {
    let bad = |msg| ApiError(StatusCode::BAD_REQUEST, msg);
    let mut tx = s.db.begin().await?;
    let project_id: i64 = sqlx::query_scalar!(
        "SELECT id FROM projects WHERE client_token_hash = $1",
        &token::hash(&token),
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(not_found)?;
    // Kunci baris ini satu-satunya penjaga Tagihan ganda: `invoices` sengaja tanpa UNIQUE
    // (milestone_id) karena Tagihan Addendum nanti menempel ke Milestone yang sama.
    let milestone = sqlx::query!(
        r#"SELECT status,
                  (position = 0 AND position <> (SELECT max(position) FROM milestones
                                                 WHERE project_id = $2)) AS "is_concept!"
           FROM milestones WHERE id = $1 AND project_id = $2 FOR UPDATE"#,
        milestone_id,
        project_id,
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(ApiError(
        StatusCode::NOT_FOUND,
        "Milestone tidak ditemukan.",
    ))?;
    if milestone.status != "submitted" {
        return Err(ApiError(
            StatusCode::CONFLICT,
            "Milestone hanya bisa disetujui setelah dikirim Freelancer dan belum disetujui.",
        ));
    }
    let has_active_round: bool = sqlx::query_scalar!(
        r#"SELECT EXISTS (SELECT 1 FROM revision_rounds WHERE milestone_id = $1 AND status <> 'done') AS "exists!""#,
        milestone_id,
    )
    .fetch_one(&mut *tx)
    .await?;
    if has_active_round {
        return Err(ApiError(
            StatusCode::CONFLICT,
            "Masih ada Paket Revisi yang sedang berjalan untuk Milestone ini.",
        ));
    }
    match (milestone.is_concept, b.selected_file_id) {
        (true, None) => return Err(bad("Pilih satu gambar konsep sebelum menyetujui.")),
        (false, Some(_)) => return Err(bad("Hanya Milestone konsep yang memilih gambar.")),
        (true, Some(file_id)) => {
            let ok: bool = sqlx::query_scalar!(
                r#"SELECT EXISTS (SELECT 1 FROM files
                                  WHERE id = $1 AND milestone_id = $2 AND kind = 'image') AS "exists!""#,
                file_id,
                milestone_id,
            )
            .fetch_one(&mut *tx)
            .await?;
            if !ok {
                return Err(bad("Gambar yang dipilih bukan bagian dari Milestone ini."));
            }
        }
        (false, None) => {}
    }
    sqlx::query!(
        "UPDATE milestones SET status = 'approved', selected_file_id = $2 WHERE id = $1",
        milestone_id,
        b.selected_file_id,
    )
    .execute(&mut *tx)
    .await?;
    // Nominal = selisih harga kumulatif sampai Milestone ini dan sebelumnya, agar pembulatan
    // ke bawah tidak menghilangkan rupiah: jumlah semua Tagihan Milestone tepat sama dengan harga.
    sqlx::query!(
        "WITH c AS (
             SELECT m.id,
                    p.price * sum(m.percent) OVER w / 100
                      - p.price * (sum(m.percent) OVER w - m.percent) / 100 AS amount
             FROM milestones m JOIN projects p ON p.id = m.project_id
             WHERE m.project_id = $2
             WINDOW w AS (ORDER BY m.position))
         INSERT INTO invoices (milestone_id, amount) SELECT id, amount FROM c WHERE id = $1",
        milestone_id,
        project_id,
    )
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    view(&s, project_id).await
}

/// Klien mengirim satu Paket Revisi (pin + catatan opsional) untuk Milestone `submitted`.
pub async fn create_revision_round(
    State(s): State<AppState>,
    Path((token, milestone_id)): Path<(String, i64)>,
    JsonBody(b): JsonBody<CreateRevisionRoundBody>,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    let validated = b.validate()?;
    let mut tx = s.db.begin().await?;
    let project_id: i64 = sqlx::query_scalar!(
        "SELECT id FROM projects WHERE client_token_hash = $1",
        &token::hash(&token),
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(not_found)?;
    let round_id = create_round(&mut tx, project_id, milestone_id, validated).await?;
    tx.commit().await?;
    let resp = view(&s, project_id).await?;
    tokio::spawn(super::revision::run_scope_guard(
        s.clone(),
        project_id,
        round_id,
    ));
    Ok((StatusCode::CREATED, resp))
}

/// Klien menyetujui atau menolak tiap item `out_of_scope` dan biaya Putaran tambahan (langkah 11).
pub async fn respond_revision_round(
    State(s): State<AppState>,
    Path((token, round_id)): Path<(String, i64)>,
    JsonBody(b): JsonBody<RespondRevisionRoundBody>,
) -> Result<Json<Value>, ApiError> {
    let validated = b.validate()?;
    let mut tx = s.db.begin().await?;
    let project_id: i64 = sqlx::query_scalar!(
        "SELECT id FROM projects WHERE client_token_hash = $1",
        &token::hash(&token),
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(not_found)?;
    respond_round(&mut tx, project_id, round_id, validated).await?;
    tx.commit().await?;
    view(&s, project_id).await
}
