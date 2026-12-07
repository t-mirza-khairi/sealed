//! Paket Revisi Klien dan jenis tampilannya (dokumen desain bagian 7 langkah 8-9).

use std::collections::HashMap;

use axum::http::StatusCode;
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::{PgConnection, PgPool, Postgres, Transaction};

use super::{load, required};
use crate::{error::ApiError, evidence, AppState};

#[derive(Deserialize)]
pub struct PinInput {
    pub file_id: i64,
    pub x: f64,
    pub y: f64,
    pub comment: String,
}

#[derive(Deserialize)]
pub struct CreateRevisionRoundBody {
    #[serde(default)]
    pub pins: Vec<PinInput>,
    pub note: Option<String>,
}

pub struct ValidatedRound {
    pub pins: Vec<PinInput>,
    pub note: Option<String>,
}

impl CreateRevisionRoundBody {
    pub fn validate(self) -> Result<ValidatedRound, ApiError> {
        let bad = |msg| ApiError(StatusCode::BAD_REQUEST, msg);
        if self.pins.len() > 50 {
            return Err(bad("Terlalu banyak pin dalam satu Paket Revisi."));
        }
        let mut pins = Vec::with_capacity(self.pins.len());
        for p in self.pins {
            if !p.x.is_finite() || !p.y.is_finite() || !(0.0..=1.0).contains(&p.x) || !(0.0..=1.0).contains(&p.y) {
                return Err(bad("Koordinat pin harus berada di antara 0 dan 1."));
            }
            let comment = required(&p.comment, 1000, "Komentar pin wajib diisi.")?;
            pins.push(PinInput {
                file_id: p.file_id,
                x: p.x,
                y: p.y,
                comment,
            });
        }
        let note = match self.note.as_deref().map(str::trim) {
            None | Some("") => None,
            Some(n) => Some(required(n, 2000, "Catatan terlalu panjang.")?),
        };
        if pins.is_empty() && note.is_none() {
            return Err(bad("Isi minimal satu pin atau catatan untuk mengirim Paket Revisi."));
        }
        Ok(ValidatedRound { pins, note })
    }
}

/// Tampilan Permintaan untuk Klien: tidak memuat field saran AI (`ai_label`, `ai_reason`, `ai_suggested_price`).
#[derive(Serialize)]
pub struct ClientRevisionItemView {
    pub id: i64,
    #[serde(skip)]
    pub round_id: i64,
    pub kind: String,
    pub file_id: Option<i64>,
    pub x: Option<f64>,
    pub y: Option<f64>,
    pub comment: String,
    pub final_label: Option<String>,
    pub final_price: Option<i64>,
    pub status: String,
}

#[derive(Serialize)]
pub struct ClientRevisionRoundView {
    pub id: i64,
    pub status: String,
    pub items: Vec<ClientRevisionItemView>,
}

/// Tampilan Permintaan untuk Freelancer: memuat label saran, alasan, dan usulan harga AI.
#[derive(Serialize)]
pub struct FreelancerRevisionItemView {
    pub id: i64,
    #[serde(skip)]
    pub round_id: i64,
    pub kind: String,
    pub file_id: Option<i64>,
    pub x: Option<f64>,
    pub y: Option<f64>,
    pub comment: String,
    pub ai_label: Option<String>,
    pub ai_reason: Option<String>,
    pub ai_suggested_price: Option<i64>,
    pub final_label: Option<String>,
    pub final_price: Option<i64>,
    pub status: String,
}

#[derive(Serialize)]
pub struct FreelancerRevisionRoundView {
    pub id: i64,
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ai_note: Option<String>,
    pub items: Vec<FreelancerRevisionItemView>,
}

pub async fn create_round(
    tx: &mut Transaction<'_, Postgres>,
    project_id: i64,
    milestone_id: i64,
    v: ValidatedRound,
) -> Result<i64, ApiError> {
    let conn: &mut PgConnection = tx;
    let status: String = sqlx::query_scalar!(
        "SELECT status FROM milestones WHERE id = $1 AND project_id = $2 FOR UPDATE",
        milestone_id,
        project_id,
    )
    .fetch_optional(&mut *conn)
    .await?
    .ok_or(ApiError(StatusCode::NOT_FOUND, "Milestone tidak ditemukan."))?;

    if status != "submitted" {
        return Err(ApiError(
            StatusCode::CONFLICT,
            "Paket Revisi hanya bisa dikirim untuk Milestone yang sudah dikirim Freelancer.",
        ));
    }

    let has_active: bool = sqlx::query_scalar!(
        r#"SELECT EXISTS (SELECT 1 FROM revision_rounds WHERE milestone_id = $1 AND status <> 'done') AS "exists!""#,
        milestone_id,
    )
    .fetch_one(&mut *conn)
    .await?;
    if has_active {
        return Err(ApiError(
            StatusCode::CONFLICT,
            "Masih ada Paket Revisi yang sedang berjalan untuk Milestone ini.",
        ));
    }

    for pin in &v.pins {
        let valid_image: bool = sqlx::query_scalar!(
            r#"SELECT EXISTS (SELECT 1 FROM files WHERE id = $1 AND milestone_id = $2 AND kind = 'image') AS "exists!""#,
            pin.file_id,
            milestone_id,
        )
        .fetch_one(&mut *conn)
        .await?;
        if !valid_image {
            return Err(ApiError(
                StatusCode::BAD_REQUEST,
                "Pin hanya bisa diletakkan pada gambar di Milestone ini.",
            ));
        }
    }

    let round_id: i64 = sqlx::query_scalar!(
        "INSERT INTO revision_rounds (project_id, milestone_id) VALUES ($1, $2) RETURNING id",
        project_id,
        milestone_id,
    )
    .fetch_one(&mut *conn)
    .await?;

    let mut item_count = 0usize;
    for pin in v.pins {
        sqlx::query!(
            "INSERT INTO scope_items (round_id, kind, file_id, x, y, comment)
             VALUES ($1, 'pin', $2, $3, $4, $5)",
            round_id,
            pin.file_id,
            pin.x,
            pin.y,
            &pin.comment,
        )
        .execute(&mut *conn)
        .await?;
        item_count += 1;
    }
    if let Some(note) = v.note {
        sqlx::query!(
            "INSERT INTO scope_items (round_id, kind, comment) VALUES ($1, 'note', $2)",
            round_id,
            &note,
        )
        .execute(&mut *conn)
        .await?;
        item_count += 1;
    }

    evidence::append(
        tx,
        project_id,
        evidence::REVISION_ROUND_SENT,
        &json!({
            "milestone_id": milestone_id,
            "round_id": round_id,
            "item_count": item_count,
        }),
    )
    .await?;

    Ok(round_id)
}

pub struct MilestoneRevisionRound<R> {
    pub milestone_id: i64,
    pub round: R,
}

async fn begin_read_snapshot(db: &PgPool) -> Result<Transaction<'_, Postgres>, sqlx::Error> {
    let mut tx = db.begin().await?;
    sqlx::query!("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
        .execute(&mut *tx)
        .await?;
    Ok(tx)
}

async fn group_rounds<I, R>(
    conn: &mut PgConnection,
    project_id: i64,
    mut items: Vec<I>,
    item_round_id: impl Fn(&I) -> i64,
    build_round: impl Fn(i64, String, Option<String>, Vec<I>) -> R,
) -> Result<Vec<MilestoneRevisionRound<R>>, ApiError> {
    let rounds = sqlx::query!(
        "SELECT id, milestone_id, status, ai_note
         FROM revision_rounds WHERE project_id = $1 ORDER BY id",
        project_id,
    )
    .fetch_all(&mut *conn)
    .await?;
    let mut out = Vec::with_capacity(rounds.len());
    for r in rounds {
        let (mine, rest) = items.into_iter().partition(|i| item_round_id(i) == r.id);
        items = rest;
        out.push(MilestoneRevisionRound {
            milestone_id: r.milestone_id,
            round: build_round(r.id, r.status, r.ai_note, mine),
        });
    }
    Ok(out)
}

pub async fn list_client(
    s: &AppState,
    project_id: i64,
) -> Result<Vec<MilestoneRevisionRound<ClientRevisionRoundView>>, ApiError> {
    let mut tx = begin_read_snapshot(&s.db).await?;
    let items = sqlx::query_as!(
        ClientRevisionItemView,
        "SELECT si.id, si.round_id, si.kind, si.file_id, si.x, si.y, si.comment,
                si.final_label, si.final_price, si.status
         FROM scope_items si JOIN revision_rounds rr ON rr.id = si.round_id
         WHERE rr.project_id = $1 ORDER BY si.id",
        project_id,
    )
    .fetch_all(&mut *tx)
    .await?;
    let rounds = group_rounds(
        &mut tx,
        project_id,
        items,
        |i| i.round_id,
        |id, status, _, items| ClientRevisionRoundView { id, status, items },
    )
    .await?;
    tx.commit().await?;
    Ok(rounds)
}

pub async fn list_freelancer(
    s: &AppState,
    project_id: i64,
) -> Result<Vec<MilestoneRevisionRound<FreelancerRevisionRoundView>>, ApiError> {
    let mut tx = begin_read_snapshot(&s.db).await?;
    let items = sqlx::query_as!(
        FreelancerRevisionItemView,
        "SELECT si.id, si.round_id, si.kind, si.file_id, si.x, si.y, si.comment,
                si.ai_label, si.ai_reason, si.ai_suggested_price,
                si.final_label, si.final_price, si.status
         FROM scope_items si JOIN revision_rounds rr ON rr.id = si.round_id
         WHERE rr.project_id = $1 ORDER BY si.id",
        project_id,
    )
    .fetch_all(&mut *tx)
    .await?;
    let rounds = group_rounds(
        &mut tx,
        project_id,
        items,
        |i| i.round_id,
        |id, status, ai_note, items| FreelancerRevisionRoundView {
            id,
            status,
            ai_note,
            items,
        },
    )
    .await?;
    tx.commit().await?;
    Ok(rounds)
}

pub const FALLBACK_AI_NOTE: &str = "AI tidak tersedia, silakan beri label manual";
pub const MAX_AI_CALLS_PER_PROJECT: i32 = 20;

struct ScopePromptItem {
    id: i64,
    kind: String,
    comment: String,
}

#[derive(Deserialize)]
struct AiOutput {
    requests: Vec<AiItemOutput>,
}

#[derive(Deserialize)]
struct AiItemOutput {
    id: String,
    label: String,
    reason: String,
    suggested_price: Option<i64>,
}

struct ValidatedAiItem {
    label: String,
    reason: String,
    suggested_price: Option<i64>,
}

fn parse_ai_output(raw: &str, expected_ids: &[String]) -> Option<Vec<ValidatedAiItem>> {
    let parsed: AiOutput = serde_json::from_str(raw.trim()).ok()?;
    if parsed.requests.len() != expected_ids.len() {
        return None;
    }
    let mut by_id = HashMap::with_capacity(parsed.requests.len());
    for item in parsed.requests {
        if by_id.insert(item.id.clone(), item).is_some() {
            return None;
        }
    }
    let mut out = Vec::with_capacity(expected_ids.len());
    for id in expected_ids {
        let item = by_id.remove(id)?;
        let reason = item.reason.trim();
        if reason.is_empty() {
            return None;
        }
        match (item.label.as_str(), item.suggested_price) {
            ("in_scope", None) => {}
            ("out_of_scope", Some(price)) if price > 0 && price % 10_000 == 0 => {}
            _ => return None,
        }
        out.push(ValidatedAiItem {
            label: item.label,
            reason: reason.to_owned(),
            suggested_price: item.suggested_price,
        });
    }
    Some(out)
}

pub fn build_scope_guard_prompt(input: &serde_json::Value) -> String {
    format!(
        "Kamu adalah Penjaga Scope untuk proyek kreatif di Sealed.\n\
         Analisis setiap Permintaan Klien berdasarkan 8 butir Kontrak, harga Penawaran, dan sisa kuota.\n\
         Aturan:\n\
         - Kembalikan HANYA JSON valid berbentuk {{\"requests\": [{{\"id\": \"...\", \"label\": \"in_scope\" | \"out_of_scope\", \"reason\": \"...\", \"suggested_price\": integer | null}}]}}.\n\
         - Sertakan tepat satu entri per id Permintaan masukan dengan id yang sama persis.\n\
         - Gunakan \"in_scope\" jika perbaikan masih dalam deliverable yang disepakati, dengan suggested_price = null.\n\
         - Gunakan \"out_of_scope\" jika pekerjaan baru di luar kesepakatan, dengan suggested_price kelipatan 10000 rupiah (> 0).\n\
         - Tulis reason singkat dalam bahasa Indonesia yang merujuk butir Kontrak.\n\n\
         Data proyek:\n{}",
        serde_json::to_string_pretty(input).unwrap_or_default()
    )
}

/// Jalankan Penjaga Scope di latar belakang lewat `tokio::spawn` (ADR-0003).
pub async fn run_scope_guard(s: AppState, project_id: i64, round_id: i64) {
    let Ok(mut conn) = s.db.acquire().await else {
        return;
    };
    let Ok(project) = load(&mut conn, project_id).await else {
        return;
    };
    drop(conn);
    let Ok(items) = sqlx::query_as!(
        ScopePromptItem,
        "SELECT id, kind, comment FROM scope_items WHERE round_id = $1 ORDER BY id",
        round_id,
    )
    .fetch_all(&s.db)
    .await
    else {
        return;
    };
    if items.is_empty() {
        return;
    }

    let expected_ids: Vec<String> = (1..=items.len()).map(|i| format!("p{i}")).collect();
    let req_json: Vec<_> = items
        .iter()
        .zip(expected_ids.iter())
        .map(|(item, pid)| {
            json!({
                "id": pid,
                "kind": item.kind,
                "comment": item.comment,
            })
        })
        .collect();
    let input = json!({
        "contract": {
            "final_deliverable": project.contract.scope.deliverable,
            "initial_concepts": project.contract.scope.initial_concepts,
            "format_and_size": project.contract.scope.format,
            "revision_quota": project.contract.scope.revision_quota,
            "milestones_and_payment": project.contract.scope.milestones_payment,
            "deadline": project.contract.scope.deadline,
            "exclusions": project.contract.scope.exclusions,
            "usage_rights": project.contract.scope.usage_rights,
        },
        // shortcut: addendums belum ada sebelum tabel addendums ditambahkan di #10.
        "addendums": [],
        "offer_price": project.contract.price,
        "remaining_quota": project.remaining_revision_quota,
        "requests": req_json,
    });
    let prompt = build_scope_guard_prompt(&input);

    let claimed = sqlx::query!(
        "UPDATE projects SET ai_calls_used = ai_calls_used + 1
         WHERE id = $1 AND ai_calls_used < $2",
        project_id,
        MAX_AI_CALLS_PER_PROJECT,
    )
    .execute(&s.db)
    .await;

    let ai_result = match claimed {
        Ok(res) if res.rows_affected() > 0 => {
            tokio::time::timeout(s.llm_timeout, s.llm.complete(&prompt))
                .await
                .ok()
                .and_then(|r| r.ok())
                .and_then(|raw| parse_ai_output(&raw, &expected_ids))
        }
        _ => None,
    };

    if let Err(e) = save_scope_guard_result(&s.db, round_id, &items, ai_result).await {
        eprintln!("gagal menyimpan hasil Penjaga Scope round {round_id}: {e}");
    }
}

async fn save_scope_guard_result(
    db: &PgPool,
    round_id: i64,
    items: &[ScopePromptItem],
    ai_result: Option<Vec<ValidatedAiItem>>,
) -> Result<(), sqlx::Error> {
    let mut tx = db.begin().await?;
    let status: Option<String> = sqlx::query_scalar!(
        "SELECT status FROM revision_rounds WHERE id = $1 FOR UPDATE",
        round_id,
    )
    .fetch_optional(&mut *tx)
    .await?;
    if status.as_deref() != Some("awaiting_label") {
        return Ok(());
    }
    match ai_result {
        Some(labels) => {
            for (item, labeled) in items.iter().zip(labels.iter()) {
                sqlx::query!(
                    "UPDATE scope_items
                     SET ai_label = $2, ai_reason = $3, ai_suggested_price = $4
                     WHERE id = $1",
                    item.id,
                    &labeled.label,
                    &labeled.reason,
                    labeled.suggested_price,
                )
                .execute(&mut *tx)
                .await?;
            }
            sqlx::query!(
                "UPDATE revision_rounds
                 SET status = 'awaiting_freelancer', ai_note = NULL
                 WHERE id = $1",
                round_id,
            )
            .execute(&mut *tx)
            .await?;
        }
        None => {
            apply_fallback_tx(&mut tx, round_id).await?;
        }
    }
    tx.commit().await
}

async fn apply_fallback_tx(
    tx: &mut Transaction<'_, Postgres>,
    round_id: i64,
) -> Result<(), sqlx::Error> {
    let conn: &mut PgConnection = tx;
    sqlx::query!(
        "UPDATE scope_items
         SET ai_label = 'in_scope', ai_reason = NULL, ai_suggested_price = NULL
         WHERE round_id = $1",
        round_id,
    )
    .execute(&mut *conn)
    .await?;
    sqlx::query!(
        "UPDATE revision_rounds
         SET status = 'awaiting_freelancer', ai_note = $2
         WHERE id = $1 AND status = 'awaiting_label'",
        round_id,
        FALLBACK_AI_NOTE,
    )
    .execute(&mut *conn)
    .await?;
    Ok(())
}

/// Saat API start, semua Paket Revisi yang masih `awaiting_label` langsung diberi label cadangan (ADR-0003).
pub async fn recover_awaiting_revision_rounds(db: &PgPool) -> Result<(), sqlx::Error> {
    let mut tx = db.begin().await?;
    let pending: Vec<i64> = sqlx::query_scalar!(
        "SELECT id FROM revision_rounds WHERE status = 'awaiting_label' FOR UPDATE"
    )
    .fetch_all(&mut *tx)
    .await?;
    for round_id in pending {
        apply_fallback_tx(&mut tx, round_id).await?;
    }
    tx.commit().await?;
    Ok(())
}
