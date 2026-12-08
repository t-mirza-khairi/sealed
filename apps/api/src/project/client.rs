//! Rute Klien lewat link `/p/{token}`, tanpa login (ADR-0004). Setiap rute hanya
//! menyentuh proyek yang hash token-nya cocok.

use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::PgConnection;

use super::{
    load, milestone, required,
    revision::{
        create_round, has_active_round, respond_round, CreateRevisionRoundBody,
        RespondRevisionRoundBody,
    },
    Project,
};
use crate::{
    error::{ApiError, JsonBody},
    evidence, token, AppState,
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
    body["payment_mode"] = json!(s.payment_mode.as_str());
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
    let project_id = project_id_by_token(&mut tx, &token).await?;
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
    if has_active_round(&mut tx, milestone_id).await? {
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
    let project_id = project_id_by_token(&mut tx, &token).await?;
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

/// Klien menyetujui atau menolak tiap Permintaan `out_of_scope` dan biaya Putaran tambahan (langkah 11).
pub async fn respond_revision_round(
    State(s): State<AppState>,
    Path((token, round_id)): Path<(String, i64)>,
    JsonBody(b): JsonBody<RespondRevisionRoundBody>,
) -> Result<Json<Value>, ApiError> {
    let validated = b.validate()?;
    let mut tx = s.db.begin().await?;
    let project_id = project_id_by_token(&mut tx, &token).await?;
    respond_round(&mut tx, project_id, round_id, validated).await?;
    tx.commit().await?;
    view(&s, project_id).await
}

/// Klien membuat satu Pembayaran QRIS untuk seluruh Tagihan belum lunas di satu Milestone
/// yang belum terikat QR pending; nominal dikunci saat QR dibuat.
pub async fn create_payment(
    State(s): State<AppState>,
    Path((token, milestone_id)): Path<(String, i64)>,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    let project_id = project_id_by_token(&mut *s.db.acquire().await?, &token).await?;
    let exists: bool = sqlx::query_scalar!(
        r#"SELECT EXISTS (SELECT 1 FROM milestones WHERE id = $1 AND project_id = $2) AS "exists!""#,
        milestone_id,
        project_id,
    )
    .fetch_one(&s.db)
    .await?;
    if !exists {
        return Err(ApiError(
            StatusCode::NOT_FOUND,
            "Milestone tidak ditemukan.",
        ));
    }

    let candidate_invoices = sqlx::query!(
        "SELECT i.id, i.amount
         FROM invoices i
         WHERE i.milestone_id = $1
           AND i.status = 'unpaid'
           AND NOT EXISTS (
               SELECT 1 FROM payment_invoices pi
               JOIN payments p ON p.id = pi.payment_id
               WHERE pi.invoice_id = i.id AND p.status = 'pending'
           )
         ORDER BY i.id",
        milestone_id,
    )
    .fetch_all(&s.db)
    .await?;

    if candidate_invoices.is_empty() {
        let has_pending: bool = sqlx::query_scalar!(
            r#"SELECT EXISTS (
                   SELECT 1 FROM payments WHERE milestone_id = $1 AND status = 'pending'
               ) AS "exists!""#,
            milestone_id,
        )
        .fetch_one(&s.db)
        .await?;
        if has_pending {
            return Ok((StatusCode::OK, view(&s, project_id).await?));
        }
        return Err(ApiError(
            StatusCode::CONFLICT,
            "Tidak ada Tagihan yang perlu dibayar untuk Milestone ini.",
        ));
    }

    let gross_amount: i64 = candidate_invoices.iter().map(|i| i.amount).sum();
    if gross_amount <= 0 {
        return Err(ApiError(
            StatusCode::CONFLICT,
            "Nominal Tagihan tidak valid untuk Pembayaran QRIS.",
        ));
    }

    let candidate_ids: Vec<i64> = candidate_invoices.iter().map(|i| i.id).collect();
    let suffix: String = token::new().chars().take(12).collect();
    let order_id = format!("sealed-{milestone_id}-{suffix}");
    let qris = s
        .payment
        .create_qris(&order_id, gross_amount)
        .await
        .map_err(|e| {
            eprintln!("create_qris {order_id}: {e}");
            ApiError(
                StatusCode::BAD_GATEWAY,
                "Gagal membuat QRIS Pembayaran, coba lagi.",
            )
        })?;

    let mut tx = s.db.begin().await?;
    sqlx::query!(
        "SELECT id FROM milestones WHERE id = $1 AND project_id = $2 FOR UPDATE",
        milestone_id,
        project_id,
    )
    .fetch_one(&mut *tx)
    .await?;

    let still_payable = sqlx::query!(
        "SELECT i.id, i.amount
         FROM invoices i
         WHERE i.milestone_id = $1
           AND i.id = ANY($2)
           AND i.status = 'unpaid'
           AND NOT EXISTS (
               SELECT 1 FROM payment_invoices pi
               JOIN payments p ON p.id = pi.payment_id
               WHERE pi.invoice_id = i.id AND p.status = 'pending'
           )
         ORDER BY i.id",
        milestone_id,
        &candidate_ids,
    )
    .fetch_all(&mut *tx)
    .await?;

    if still_payable.is_empty() {
        tx.rollback().await?;
        return Ok((StatusCode::OK, view(&s, project_id).await?));
    }
    let locked_amount: i64 = still_payable.iter().map(|i| i.amount).sum();
    if locked_amount != gross_amount {
        return Err(ApiError(
            StatusCode::CONFLICT,
            "Status Tagihan berubah saat membuat QRIS, silakan coba lagi.",
        ));
    }

    let payment_id: i64 = sqlx::query_scalar!(
        "INSERT INTO payments (project_id, milestone_id, order_id, gross_amount, qr_url)
         VALUES ($1, $2, $3, $4, $5) RETURNING id",
        project_id,
        milestone_id,
        &order_id,
        gross_amount,
        &qris.qr_url,
    )
    .fetch_one(&mut *tx)
    .await?;
    for inv in still_payable {
        sqlx::query!(
            "INSERT INTO payment_invoices (payment_id, invoice_id) VALUES ($1, $2)",
            payment_id,
            inv.id,
        )
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;

    Ok((StatusCode::CREATED, view(&s, project_id).await?))
}

/// "Simulasikan bayar" khusus `PAYMENT_MODE=sandbox`; memanggil fungsi pelunasan yang sama dengan webhook.
pub async fn simulate_payment(
    State(s): State<AppState>,
    Path((token, payment_id)): Path<(String, i64)>,
) -> Result<Json<Value>, ApiError> {
    if !s.payment_mode.is_sandbox() {
        return Err(ApiError(
            StatusCode::NOT_FOUND,
            "Simulasi Pembayaran hanya tersedia di mode sandbox.",
        ));
    }
    let mut tx = s.db.begin().await?;
    let project_id = project_id_by_token(&mut tx, &token).await?;
    let owned: bool = sqlx::query_scalar!(
        r#"SELECT EXISTS (
               SELECT 1 FROM payments WHERE id = $1 AND project_id = $2
           ) AS "exists!""#,
        payment_id,
        project_id,
    )
    .fetch_one(&mut *tx)
    .await?;
    if !owned {
        return Err(ApiError(
            StatusCode::NOT_FOUND,
            "Pembayaran tidak ditemukan.",
        ));
    }
    crate::payment::settle_payment(&mut tx, payment_id, "simulate_pay").await?;
    tx.commit().await?;
    view(&s, project_id).await
}
