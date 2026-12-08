//! Paket Revisi Klien dan jenis tampilannya (dokumen desain bagian 7 langkah 8-9).

use std::collections::{HashMap, HashSet};

use axum::http::StatusCode;
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::{PgConnection, PgPool, Postgres, Transaction};

use super::{load, milestone, required, MAX_PRICE};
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
    pub final_reason: Option<String>,
    pub final_price: Option<i64>,
    pub status: String,
}

#[derive(Serialize)]
pub struct ClientRevisionRoundView {
    pub id: i64,
    pub status: String,
    pub used_quota: bool,
    pub extra_round_price: Option<i64>,
    pub extra_round_status: Option<String>,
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
    pub final_reason: Option<String>,
    pub final_price: Option<i64>,
    pub status: String,
}

#[derive(Serialize)]
pub struct FreelancerRevisionRoundView {
    pub id: i64,
    pub status: String,
    pub used_quota: bool,
    pub extra_round_price: Option<i64>,
    pub extra_round_status: Option<String>,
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

    if has_active_round(&mut *conn, milestone_id).await? {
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

struct RoundRow {
    id: i64,
    milestone_id: i64,
    status: String,
    used_quota: bool,
    extra_round_price: Option<i64>,
    extra_round_status: Option<String>,
    ai_note: Option<String>,
}

async fn group_rounds<I, R>(
    conn: &mut PgConnection,
    project_id: i64,
    mut items: Vec<I>,
    item_round_id: impl Fn(&I) -> i64,
    build_round: impl Fn(RoundRow, Vec<I>) -> R,
) -> Result<Vec<MilestoneRevisionRound<R>>, ApiError> {
    let rounds = sqlx::query_as!(
        RoundRow,
        "SELECT id, milestone_id, status, used_quota, extra_round_price, extra_round_status, ai_note
         FROM revision_rounds WHERE project_id = $1 ORDER BY id",
        project_id,
    )
    .fetch_all(&mut *conn)
    .await?;
    let mut out = Vec::with_capacity(rounds.len());
    for r in rounds {
        let milestone_id = r.milestone_id;
        let round_id = r.id;
        let (mine, rest) = items.into_iter().partition(|i| item_round_id(i) == round_id);
        items = rest;
        out.push(MilestoneRevisionRound {
            milestone_id,
            round: build_round(r, mine),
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
                si.final_label, si.final_reason, si.final_price, si.status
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
        |r, items| ClientRevisionRoundView {
            id: r.id,
            status: r.status,
            used_quota: r.used_quota,
            extra_round_price: r.extra_round_price,
            extra_round_status: r.extra_round_status,
            items,
        },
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
                si.final_label, si.final_reason, si.final_price, si.status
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
        |r, items| FreelancerRevisionRoundView {
            id: r.id,
            status: r.status,
            used_quota: r.used_quota,
            extra_round_price: r.extra_round_price,
            extra_round_status: r.extra_round_status,
            ai_note: r.ai_note,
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

    let Ok(addendums) = milestone::list_addendums(&s.db, project_id).await else {
        return;
    };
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
        "addendums": addendums,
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

#[derive(Deserialize)]
pub struct ConfirmItemInput {
    pub id: i64,
    pub final_label: String,
    pub final_reason: Option<String>,
    pub final_price: Option<i64>,
}

#[derive(Deserialize)]
pub struct ConfirmRevisionRoundBody {
    pub items: Vec<ConfirmItemInput>,
}

pub struct ValidatedConfirmItem {
    pub id: i64,
    pub final_label: String,
    pub final_reason: Option<String>,
    pub final_price: Option<i64>,
}

impl ConfirmRevisionRoundBody {
    pub fn validate(self) -> Result<Vec<ValidatedConfirmItem>, ApiError> {
        let bad = |msg| ApiError(StatusCode::BAD_REQUEST, msg);
        if self.items.is_empty() {
            return Err(bad("Daftar Permintaan wajib diisi."));
        }
        let mut seen = HashSet::with_capacity(self.items.len());
        let mut out = Vec::with_capacity(self.items.len());
        for item in self.items {
            if !seen.insert(item.id) {
                return Err(bad("Ada Permintaan yang duplikat."));
            }
            match (item.final_label.as_str(), item.final_price) {
                ("in_scope", None) => {}
                ("in_scope", Some(_)) => {
                    return Err(bad("Permintaan dalam scope tidak memiliki harga tambahan."));
                }
                ("out_of_scope", Some(p)) if (1..=MAX_PRICE).contains(&p) => {}
                ("out_of_scope", _) => {
                    return Err(bad("Harga final wajib diisi (> Rp0) untuk Permintaan di luar scope."));
                }
                _ => return Err(bad("Label final harus 'in_scope' atau 'out_of_scope'.")),
            }
            let final_reason = match item.final_reason.as_deref().map(str::trim) {
                None | Some("") => None,
                Some(r) => Some(required(r, 1000, "Alasan terlalu panjang.")?),
            };
            out.push(ValidatedConfirmItem {
                id: item.id,
                final_label: item.final_label,
                final_reason,
                final_price: item.final_price,
            });
        }
        Ok(out)
    }
}

pub async fn has_active_round(
    conn: &mut PgConnection,
    milestone_id: i64,
) -> Result<bool, sqlx::Error> {
    sqlx::query_scalar!(
        r#"SELECT EXISTS (SELECT 1 FROM revision_rounds WHERE milestone_id = $1 AND status <> 'done') AS "exists!""#,
        milestone_id,
    )
    .fetch_one(&mut *conn)
    .await
}

struct LockedRound {
    milestone_id: i64,
    status: String,
    extra_round_price: Option<i64>,
    extra_round_status: Option<String>,
    contract_approved_name: Option<String>,
}

/// Kunci baris `milestones` lalu `revision_rounds` untuk transisi status yang aman dari balapan.
async fn lock_round(
    conn: &mut PgConnection,
    project_id: i64,
    round_id: i64,
) -> Result<LockedRound, ApiError> {
    let milestone_id: i64 = sqlx::query_scalar!(
        "SELECT milestone_id FROM revision_rounds WHERE id = $1 AND project_id = $2",
        round_id,
        project_id,
    )
    .fetch_optional(&mut *conn)
    .await?
    .ok_or(ApiError(
        StatusCode::NOT_FOUND,
        "Paket Revisi tidak ditemukan.",
    ))?;

    // Urutan kunci konsisten dengan `create_round` (milestones -> projects -> revision_rounds).
    sqlx::query!("SELECT id FROM milestones WHERE id = $1 FOR UPDATE", milestone_id)
        .fetch_one(&mut *conn)
        .await?;
    let contract_approved_name: Option<String> = sqlx::query_scalar!(
        "SELECT contract_approved_name FROM projects WHERE id = $1 FOR UPDATE",
        project_id,
    )
    .fetch_one(&mut *conn)
    .await?;
    let row = sqlx::query!(
        "SELECT status, extra_round_price, extra_round_status
         FROM revision_rounds WHERE id = $1 FOR UPDATE",
        round_id,
    )
    .fetch_one(&mut *conn)
    .await?;

    Ok(LockedRound {
        milestone_id,
        status: row.status,
        extra_round_price: row.extra_round_price,
        extra_round_status: row.extra_round_status,
        contract_approved_name,
    })
}

fn check_exact_item_ids<T>(
    expected_ids: impl Iterator<Item = i64>,
    expected_len: usize,
    provided: &HashMap<i64, T>,
    len_msg: &'static str,
    mismatch_msg: &'static str,
) -> Result<(), ApiError> {
    if expected_len != provided.len() {
        return Err(ApiError(StatusCode::BAD_REQUEST, len_msg));
    }
    for id in expected_ids {
        if !provided.contains_key(&id) {
            return Err(ApiError(StatusCode::BAD_REQUEST, mismatch_msg));
        }
    }
    Ok(())
}

struct ConfirmPlan {
    used_quota: bool,
    extra_round_price: Option<i64>,
    extra_round_status: Option<&'static str>,
    next_round_status: &'static str,
    return_milestone: bool,
}

/// Freelancer mengonfirmasi label final dan harga setiap Permintaan di Paket Revisi (langkah 10).
pub async fn confirm_round(
    tx: &mut Transaction<'_, Postgres>,
    project_id: i64,
    round_id: i64,
    items: Vec<ValidatedConfirmItem>,
) -> Result<(), ApiError> {
    let conn: &mut PgConnection = tx;
    let round = lock_round(conn, project_id, round_id).await?;
    let project = sqlx::query!(
        "SELECT revision_quota, extra_revision_price FROM projects WHERE id = $1",
        project_id,
    )
    .fetch_one(&mut *conn)
    .await?;

    match round.status.as_str() {
        "awaiting_freelancer" => {}
        "awaiting_label" => {
            return Err(ApiError(
                StatusCode::CONFLICT,
                "Penjaga Scope masih menganalisis Paket Revisi.",
            ));
        }
        _ => {
            return Err(ApiError(
                StatusCode::CONFLICT,
                "Paket Revisi sudah dikonfirmasi.",
            ));
        }
    }

    let existing = sqlx::query!(
        "SELECT id, ai_label, ai_suggested_price FROM scope_items WHERE round_id = $1 ORDER BY id",
        round_id,
    )
    .fetch_all(&mut *conn)
    .await?;
    let by_id: HashMap<i64, ValidatedConfirmItem> =
        items.into_iter().map(|i| (i.id, i)).collect();
    check_exact_item_ids(
        existing.iter().map(|r| r.id),
        existing.len(),
        &by_id,
        "Semua Permintaan dalam Paket Revisi harus dikonfirmasi.",
        "Permintaan tidak cocok dengan Paket Revisi ini.",
    )?;

    let used_quota_count: i64 = sqlx::query_scalar!(
        r#"SELECT count(*) AS "count!" FROM revision_rounds WHERE project_id = $1 AND used_quota = true"#,
        project_id,
    )
    .fetch_one(&mut *conn)
    .await?;
    let remaining_quota = (project.revision_quota - used_quota_count as i32).max(0);

    let has_in_scope = by_id.values().any(|i| i.final_label == "in_scope");
    let has_out_of_scope = by_id.values().any(|i| i.final_label == "out_of_scope");

    let plan = if !has_in_scope {
        ConfirmPlan {
            used_quota: false,
            extra_round_price: None,
            extra_round_status: None,
            next_round_status: "awaiting_client",
            return_milestone: false,
        }
    } else if remaining_quota > 0 {
        ConfirmPlan {
            used_quota: true,
            extra_round_price: None,
            extra_round_status: None,
            next_round_status: if has_out_of_scope {
                "awaiting_client"
            } else {
                "done"
            },
            return_milestone: !has_out_of_scope,
        }
    } else {
        ConfirmPlan {
            used_quota: false,
            extra_round_price: Some(project.extra_revision_price),
            extra_round_status: Some("pending"),
            next_round_status: "awaiting_client",
            return_milestone: false,
        }
    };

    let mut evidence_items = Vec::with_capacity(existing.len());
    for row in &existing {
        let item = &by_id[&row.id];
        let item_status = if item.final_label == "in_scope" && plan.used_quota {
            "approved"
        } else {
            "pending"
        };
        sqlx::query!(
            "UPDATE scope_items
             SET final_label = $2, final_reason = $3, final_price = $4, status = $5
             WHERE id = $1",
            row.id,
            &item.final_label,
            item.final_reason.as_deref(),
            item.final_price,
            item_status,
        )
        .execute(&mut *conn)
        .await?;
        evidence_items.push(json!({
            "item_id": row.id,
            "ai_label": row.ai_label,
            "ai_suggested_price": row.ai_suggested_price,
            "final_label": item.final_label,
            "final_reason": item.final_reason,
            "final_price": item.final_price,
        }));
    }

    sqlx::query!(
        "UPDATE revision_rounds
         SET status = $2, used_quota = $3, extra_round_price = $4, extra_round_status = $5
         WHERE id = $1",
        round_id,
        plan.next_round_status,
        plan.used_quota,
        plan.extra_round_price,
        plan.extra_round_status,
    )
    .execute(&mut *conn)
    .await?;

    if plan.return_milestone {
        sqlx::query!(
            "UPDATE milestones SET status = 'in_progress' WHERE id = $1",
            round.milestone_id,
        )
        .execute(&mut *conn)
        .await?;
    }

    evidence::append(
        tx,
        project_id,
        evidence::REVISION_LABELS_CONFIRMED,
        &json!({
            "milestone_id": round.milestone_id,
            "round_id": round_id,
            "used_quota": plan.used_quota,
            "extra_round_price": plan.extra_round_price,
            "items": evidence_items,
        }),
    )
    .await?;

    Ok(())
}

#[derive(Deserialize)]
pub struct RespondItemInput {
    pub id: i64,
    pub decision: String,
}

#[derive(Deserialize)]
pub struct RespondRevisionRoundBody {
    #[serde(default)]
    pub items: Vec<RespondItemInput>,
    pub extra_round: Option<String>,
}

pub struct ValidatedRespond {
    pub decisions: HashMap<i64, String>,
    pub extra_round: Option<String>,
}

fn check_decision(d: &str) -> Result<(), ApiError> {
    if d == "approved" || d == "rejected" {
        Ok(())
    } else {
        Err(ApiError(
            StatusCode::BAD_REQUEST,
            "Pilihan persetujuan harus 'approved' atau 'rejected'.",
        ))
    }
}

impl RespondRevisionRoundBody {
    pub fn validate(self) -> Result<ValidatedRespond, ApiError> {
        let mut decisions = HashMap::with_capacity(self.items.len());
        for item in self.items {
            check_decision(&item.decision)?;
            if decisions.insert(item.id, item.decision).is_some() {
                return Err(ApiError(
                    StatusCode::BAD_REQUEST,
                    "Ada Permintaan persetujuan yang duplikat.",
                ));
            }
        }
        if let Some(ref extra) = self.extra_round {
            check_decision(extra)?;
        }
        Ok(ValidatedRespond {
            decisions,
            extra_round: self.extra_round,
        })
    }
}

/// Klien memilih Setuju atau Tolak per Permintaan (`out_of_scope` dan biaya Putaran tambahan).
pub async fn respond_round(
    tx: &mut Transaction<'_, Postgres>,
    project_id: i64,
    round_id: i64,
    v: ValidatedRespond,
) -> Result<(), ApiError> {
    let conn: &mut PgConnection = tx;
    let round = lock_round(conn, project_id, round_id).await?;

    if round.status != "awaiting_client" {
        return Err(ApiError(
            StatusCode::CONFLICT,
            "Paket Revisi belum dikonfirmasi Freelancer atau sudah selesai.",
        ));
    }

    match (round.extra_round_status.as_deref(), v.extra_round.as_deref()) {
        (Some("pending"), Some(_)) => {}
        (Some("pending"), None) => {
            return Err(ApiError(
                StatusCode::BAD_REQUEST,
                "Keputusan untuk biaya Putaran tambahan wajib dipilih.",
            ));
        }
        (_, Some(_)) => {
            return Err(ApiError(
                StatusCode::BAD_REQUEST,
                "Paket Revisi ini tidak memiliki biaya Putaran tambahan.",
            ));
        }
        (_, None) => {}
    }

    let oos_items = sqlx::query!(
        "SELECT id, final_price
         FROM scope_items
         WHERE round_id = $1 AND final_label = 'out_of_scope'
         ORDER BY id",
        round_id,
    )
    .fetch_all(&mut *conn)
    .await?;
    check_exact_item_ids(
        oos_items.iter().map(|r| r.id),
        oos_items.len(),
        &v.decisions,
        "Semua Permintaan di luar scope harus diberi keputusan.",
        "Permintaan persetujuan tidak cocok dengan Paket Revisi ini.",
    )?;

    let mut approved_oos_total: i64 = 0;
    let mut approved_count: usize = 0;
    let mut evidence_items = Vec::with_capacity(oos_items.len());
    for row in &oos_items {
        let decision = &v.decisions[&row.id];
        sqlx::query!(
            "UPDATE scope_items SET status = $2 WHERE id = $1",
            row.id,
            decision,
        )
        .execute(&mut *conn)
        .await?;
        if decision == "approved" {
            approved_oos_total += row.final_price.unwrap_or(0);
            approved_count += 1;
        }
        evidence_items.push(json!({
            "item_id": row.id,
            "final_label": "out_of_scope",
            "decision": decision,
            "final_price": row.final_price,
        }));
    }

    let extra_approved = match v.extra_round.as_deref() {
        Some(extra_decision) => {
            sqlx::query!(
                "UPDATE revision_rounds SET extra_round_status = $2 WHERE id = $1",
                round_id,
                extra_decision,
            )
            .execute(&mut *conn)
            .await?;
            // Tolak biaya Putaran tambahan -> semua Permintaan `in_scope` ikut Ditolak dan Putaran tidak terpakai.
            let in_scope_status = if extra_decision == "approved" {
                "approved"
            } else {
                "rejected"
            };
            let in_scope_ids: Vec<i64> = sqlx::query_scalar!(
                "UPDATE scope_items SET status = $2
                 WHERE round_id = $1 AND final_label = 'in_scope'
                 RETURNING id",
                round_id,
                in_scope_status,
            )
            .fetch_all(&mut *conn)
            .await?;
            for id in in_scope_ids {
                evidence_items.push(json!({
                    "item_id": id,
                    "final_label": "in_scope",
                    "decision": in_scope_status,
                    "final_price": serde_json::Value::Null,
                }));
            }
            extra_decision == "approved"
        }
        None => false,
    };

    let (addendum_id, invoice_id, total_amount) = if approved_count > 0 || extra_approved {
        let extra_price = if extra_approved {
            round.extra_round_price
        } else {
            None
        };
        let total = approved_oos_total + extra_price.unwrap_or(0);
        let addendum_id: i64 = sqlx::query_scalar!(
            "INSERT INTO addendums (project_id, milestone_id, round_id, total_amount, includes_extra_round, extra_round_price)
             VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
            project_id,
            round.milestone_id,
            round_id,
            total,
            extra_approved,
            extra_price,
        )
        .fetch_one(&mut *conn)
        .await?;
        let invoice_id: i64 = sqlx::query_scalar!(
            "INSERT INTO invoices (milestone_id, addendum_id, amount)
             VALUES ($1, $2, $3) RETURNING id",
            round.milestone_id,
            addendum_id,
            total,
        )
        .fetch_one(&mut *conn)
        .await?;
        (Some(addendum_id), Some(invoice_id), Some(total))
    } else {
        (None, None, None)
    };

    sqlx::query!(
        "UPDATE revision_rounds SET status = 'done' WHERE id = $1",
        round_id,
    )
    .execute(&mut *conn)
    .await?;
    sqlx::query!(
        "UPDATE milestones
         SET status = 'in_progress',
             pending_addendum_upload = pending_addendum_upload OR $2
         WHERE id = $1",
        round.milestone_id,
        addendum_id.is_some(),
    )
    .execute(&mut *conn)
    .await?;

    evidence::append(
        tx,
        project_id,
        evidence::ADDENDUM_RESPONDED,
        &json!({
            "approved_by": "pemegang link proyek",
            "client_name": round.contract_approved_name,
            "milestone_id": round.milestone_id,
            "round_id": round_id,
            "addendum_id": addendum_id,
            "invoice_id": invoice_id,
            "total_amount": total_amount,
            "extra_round_decision": v.extra_round,
            "items": evidence_items,
        }),
    )
    .await?;

    Ok(())
}
