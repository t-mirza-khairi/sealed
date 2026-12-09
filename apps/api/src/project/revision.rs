//! Paket Revisi Klien dan jenis tampilannya (dokumen desain bagian 7 langkah 8-9).
//! Inti kebijakan (kuota, matriks `ConfirmPlan`, kalkulasi Addendum, dan validasi item)
//! dipisahkan dari transaksi `sqlx` dan `StatusCode` Axum agar bisa diuji in-process.

use std::collections::{HashMap, HashSet};

use axum::http::StatusCode;
use serde::Deserialize;
use serde_json::json;
use sqlx::{PgConnection, Postgres, Transaction};

use super::{is_valid_price, trim_required};
use crate::{error::ApiError, evidence};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PolicyError {
    InvalidInput(&'static str),
    Conflict(&'static str),
}

impl From<PolicyError> for ApiError {
    fn from(e: PolicyError) -> Self {
        match e {
            PolicyError::InvalidInput(msg) => ApiError(StatusCode::BAD_REQUEST, msg),
            PolicyError::Conflict(msg) => ApiError(StatusCode::CONFLICT, msg),
        }
    }
}

fn policy_required(v: &str, max: usize, msg: &'static str) -> Result<String, PolicyError> {
    trim_required(v, max).ok_or(PolicyError::InvalidInput(msg))
}

/// Sisa kuota Putaran proyek (tidak pernah negatif).
pub(super) fn remaining_quota(revision_quota: i32, used_quota: i64) -> i32 {
    let used = used_quota.max(0);
    (i64::from(revision_quota) - used).clamp(0, i64::from(i32::MAX)) as i32
}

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
    pub fn validate(self) -> Result<ValidatedRound, PolicyError> {
        if self.pins.len() > 50 {
            return Err(PolicyError::InvalidInput(
                "Terlalu banyak pin dalam satu Paket Revisi.",
            ));
        }
        let mut pins = Vec::with_capacity(self.pins.len());
        for p in self.pins {
            if !p.x.is_finite()
                || !p.y.is_finite()
                || !(0.0..=1.0).contains(&p.x)
                || !(0.0..=1.0).contains(&p.y)
            {
                return Err(PolicyError::InvalidInput(
                    "Koordinat pin harus berada di antara 0 dan 1.",
                ));
            }
            let comment = policy_required(&p.comment, 1000, "Komentar pin wajib diisi.")?;
            pins.push(PinInput {
                file_id: p.file_id,
                x: p.x,
                y: p.y,
                comment,
            });
        }
        let note = match self.note.as_deref().map(str::trim) {
            None | Some("") => None,
            Some(n) => Some(policy_required(n, 2000, "Catatan terlalu panjang.")?),
        };
        if pins.is_empty() && note.is_none() {
            return Err(PolicyError::InvalidInput(
                "Isi minimal satu pin atau catatan untuk mengirim Paket Revisi.",
            ));
        }
        Ok(ValidatedRound { pins, note })
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FinalLabel {
    InScope,
    OutOfScope,
}

impl FinalLabel {
    fn as_str(self) -> &'static str {
        match self {
            Self::InScope => "in_scope",
            Self::OutOfScope => "out_of_scope",
        }
    }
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

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ValidatedConfirmItem {
    pub id: i64,
    pub final_label: FinalLabel,
    pub final_reason: Option<String>,
    pub final_price: Option<i64>,
}

impl ConfirmRevisionRoundBody {
    pub fn validate(self) -> Result<Vec<ValidatedConfirmItem>, PolicyError> {
        if self.items.is_empty() {
            return Err(PolicyError::InvalidInput("Daftar Permintaan wajib diisi."));
        }
        let mut seen = HashSet::with_capacity(self.items.len());
        let mut out = Vec::with_capacity(self.items.len());
        for item in self.items {
            if !seen.insert(item.id) {
                return Err(PolicyError::InvalidInput("Ada Permintaan yang duplikat."));
            }
            let final_label = match (item.final_label.as_str(), item.final_price) {
                ("in_scope", None) => FinalLabel::InScope,
                ("in_scope", Some(_)) => {
                    return Err(PolicyError::InvalidInput(
                        "Permintaan dalam scope tidak memiliki harga tambahan.",
                    ));
                }
                ("out_of_scope", Some(p)) if is_valid_price(p) => FinalLabel::OutOfScope,
                ("out_of_scope", _) => {
                    return Err(PolicyError::InvalidInput(
                        "Harga final wajib diisi (> Rp0) untuk Permintaan di luar scope.",
                    ));
                }
                _ => {
                    return Err(PolicyError::InvalidInput(
                        "Label final harus 'in_scope' atau 'out_of_scope'.",
                    ));
                }
            };
            let final_reason = match item.final_reason.as_deref().map(str::trim) {
                None | Some("") => None,
                Some(r) => Some(policy_required(r, 1000, "Alasan terlalu panjang.")?),
            };
            out.push(ValidatedConfirmItem {
                id: item.id,
                final_label,
                final_reason,
                final_price: item.final_price,
            });
        }
        Ok(out)
    }
}

fn check_exact_item_ids<T>(
    expected_ids: impl ExactSizeIterator<Item = i64>,
    provided: &HashMap<i64, T>,
    len_msg: &'static str,
    mismatch_msg: &'static str,
) -> Result<(), PolicyError> {
    if expected_ids.len() != provided.len() {
        return Err(PolicyError::InvalidInput(len_msg));
    }
    for id in expected_ids {
        if !provided.contains_key(&id) {
            return Err(PolicyError::InvalidInput(mismatch_msg));
        }
    }
    Ok(())
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct ConfirmPlan {
    used_quota: bool,
    extra_round_price: Option<i64>,
    extra_round_status: Option<&'static str>,
    next_round_status: &'static str,
    return_milestone: bool,
    in_scope_item_status: &'static str,
}

fn plan_confirm(
    round_status: &str,
    expected_item_ids: &[i64],
    items: Vec<ValidatedConfirmItem>,
    remaining_quota: i32,
    extra_revision_price: i64,
) -> Result<(ConfirmPlan, HashMap<i64, ValidatedConfirmItem>), PolicyError> {
    match round_status {
        "awaiting_freelancer" => {}
        "awaiting_label" => {
            return Err(PolicyError::Conflict(
                "Penjaga Scope masih menganalisis Paket Revisi.",
            ));
        }
        _ => {
            return Err(PolicyError::Conflict("Paket Revisi sudah dikonfirmasi."));
        }
    }

    let by_id: HashMap<i64, ValidatedConfirmItem> = items.into_iter().map(|i| (i.id, i)).collect();
    check_exact_item_ids(
        expected_item_ids.iter().copied(),
        &by_id,
        "Semua Permintaan dalam Paket Revisi harus dikonfirmasi.",
        "Permintaan tidak cocok dengan Paket Revisi ini.",
    )?;

    let has_in_scope = by_id
        .values()
        .any(|i| i.final_label == FinalLabel::InScope);
    let has_out_of_scope = by_id
        .values()
        .any(|i| i.final_label == FinalLabel::OutOfScope);

    let plan = if !has_in_scope {
        ConfirmPlan {
            used_quota: false,
            extra_round_price: None,
            extra_round_status: None,
            next_round_status: "awaiting_client",
            return_milestone: false,
            in_scope_item_status: "pending",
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
            in_scope_item_status: "approved",
        }
    } else if is_valid_price(extra_revision_price) {
        ConfirmPlan {
            used_quota: false,
            extra_round_price: Some(extra_revision_price),
            extra_round_status: Some("pending"),
            next_round_status: "awaiting_client",
            return_milestone: false,
            in_scope_item_status: "pending",
        }
    } else {
        // Jaga-jaga bila ada proyek lama dengan harga Putaran tambahan <= Rp0: jangan terbitkan
        // penawaran/Tagihan Rp0 karena Pembayaran QRIS mewajibkan nominal > Rp0.
        ConfirmPlan {
            used_quota: false,
            extra_round_price: None,
            extra_round_status: None,
            next_round_status: if has_out_of_scope {
                "awaiting_client"
            } else {
                "done"
            },
            return_milestone: !has_out_of_scope,
            in_scope_item_status: "approved",
        }
    };

    Ok((plan, by_id))
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Decision {
    Approved,
    Rejected,
}

impl Decision {
    fn parse(s: &str) -> Result<Self, PolicyError> {
        match s {
            "approved" => Ok(Self::Approved),
            "rejected" => Ok(Self::Rejected),
            _ => Err(PolicyError::InvalidInput(
                "Pilihan persetujuan harus 'approved' atau 'rejected'.",
            )),
        }
    }

    fn as_str(self) -> &'static str {
        match self {
            Self::Approved => "approved",
            Self::Rejected => "rejected",
        }
    }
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

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ValidatedRespond {
    pub decisions: HashMap<i64, Decision>,
    pub extra_round: Option<Decision>,
}

impl RespondRevisionRoundBody {
    pub fn validate(self) -> Result<ValidatedRespond, PolicyError> {
        let mut decisions = HashMap::with_capacity(self.items.len());
        for item in self.items {
            let decision = Decision::parse(&item.decision)?;
            if decisions.insert(item.id, decision).is_some() {
                return Err(PolicyError::InvalidInput(
                    "Ada Permintaan persetujuan yang duplikat.",
                ));
            }
        }
        let extra_round = self.extra_round.as_deref().map(Decision::parse).transpose()?;
        Ok(ValidatedRespond {
            decisions,
            extra_round,
        })
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct OosItem {
    id: i64,
    final_price: Option<i64>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct OosDecision {
    id: i64,
    decision: Decision,
    final_price: Option<i64>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct AddendumPlan {
    total_amount: i64,
    includes_extra_round: bool,
    extra_round_price: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct RespondPlan {
    oos_decisions: Vec<OosDecision>,
    extra_round_decision: Option<Decision>,
    in_scope_status: Option<&'static str>,
    addendum: Option<AddendumPlan>,
}

fn plan_respond(
    round_status: &str,
    round_extra_round_status: Option<&str>,
    round_extra_round_price: Option<i64>,
    oos_items: &[OosItem],
    respond: &ValidatedRespond,
) -> Result<RespondPlan, PolicyError> {
    if round_status != "awaiting_client" {
        return Err(PolicyError::Conflict(
            "Paket Revisi belum dikonfirmasi Freelancer atau sudah selesai.",
        ));
    }

    let extra_round_decision = match (round_extra_round_status, respond.extra_round) {
        (Some("pending"), Some(d)) => Some(d),
        (Some("pending"), None) => {
            return Err(PolicyError::InvalidInput(
                "Keputusan untuk biaya Putaran tambahan wajib dipilih.",
            ));
        }
        (_, Some(_)) => {
            return Err(PolicyError::InvalidInput(
                "Paket Revisi ini tidak memiliki biaya Putaran tambahan.",
            ));
        }
        (_, None) => None,
    };

    check_exact_item_ids(
        oos_items.iter().map(|r| r.id),
        &respond.decisions,
        "Semua Permintaan di luar scope harus diberi keputusan.",
        "Permintaan persetujuan tidak cocok dengan Paket Revisi ini.",
    )?;

    let mut approved_oos_total: i64 = 0;
    let mut approved_oos_count: usize = 0;
    let mut oos_decisions = Vec::with_capacity(oos_items.len());
    for item in oos_items {
        let decision = respond.decisions[&item.id];
        if decision == Decision::Approved {
            approved_oos_total += item.final_price.unwrap_or(0);
            approved_oos_count += 1;
        }
        oos_decisions.push(OosDecision {
            id: item.id,
            decision,
            final_price: item.final_price,
        });
    }

    // Tolak biaya Putaran tambahan -> semua Permintaan `in_scope` ikut Ditolak dan Putaran tidak terpakai.
    let in_scope_status = extra_round_decision.map(Decision::as_str);
    let extra_approved = extra_round_decision == Some(Decision::Approved);
    let extra_price = if extra_approved {
        round_extra_round_price.filter(|&p| is_valid_price(p))
    } else {
        None
    };
    let total_amount = approved_oos_total + extra_price.unwrap_or(0);
    let addendum = if (approved_oos_count > 0 || extra_approved) && total_amount > 0 {
        Some(AddendumPlan {
            total_amount,
            includes_extra_round: extra_approved && extra_price.is_some(),
            extra_round_price: extra_price,
        })
    } else {
        None
    };

    Ok(RespondPlan {
        oos_decisions,
        extra_round_decision,
        in_scope_status,
        addendum,
    })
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

    let existing = sqlx::query!(
        "SELECT id, ai_label, ai_suggested_price FROM scope_items WHERE round_id = $1 ORDER BY id",
        round_id,
    )
    .fetch_all(&mut *conn)
    .await?;
    let expected_ids: Vec<i64> = existing.iter().map(|r| r.id).collect();

    let used_quota_count: i64 = sqlx::query_scalar!(
        r#"SELECT count(*) AS "count!" FROM revision_rounds WHERE project_id = $1 AND used_quota = true"#,
        project_id,
    )
    .fetch_one(&mut *conn)
    .await?;
    let remaining = remaining_quota(project.revision_quota, used_quota_count);

    let (plan, by_id) = plan_confirm(
        &round.status,
        &expected_ids,
        items,
        remaining,
        project.extra_revision_price,
    )?;

    let mut evidence_items = Vec::with_capacity(existing.len());
    for row in &existing {
        let item = &by_id[&row.id];
        let item_status = match item.final_label {
            FinalLabel::InScope => plan.in_scope_item_status,
            FinalLabel::OutOfScope => "pending",
        };
        let final_label = item.final_label.as_str();
        sqlx::query!(
            "UPDATE scope_items
             SET final_label = $2, final_reason = $3, final_price = $4, status = $5
             WHERE id = $1",
            row.id,
            final_label,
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
            "final_label": final_label,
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

/// Klien memilih Setuju atau Tolak per Permintaan (`out_of_scope` dan biaya Putaran tambahan).
pub async fn respond_round(
    tx: &mut Transaction<'_, Postgres>,
    project_id: i64,
    round_id: i64,
    v: ValidatedRespond,
) -> Result<(), ApiError> {
    let conn: &mut PgConnection = tx;
    let round = lock_round(conn, project_id, round_id).await?;

    let oos_items = sqlx::query_as!(
        OosItem,
        "SELECT id, final_price
         FROM scope_items
         WHERE round_id = $1 AND final_label = 'out_of_scope'
         ORDER BY id",
        round_id,
    )
    .fetch_all(&mut *conn)
    .await?;

    let plan = plan_respond(
        &round.status,
        round.extra_round_status.as_deref(),
        round.extra_round_price,
        &oos_items,
        &v,
    )?;

    let mut evidence_items = Vec::with_capacity(plan.oos_decisions.len());
    for oos in &plan.oos_decisions {
        let decision = oos.decision.as_str();
        sqlx::query!(
            "UPDATE scope_items SET status = $2 WHERE id = $1",
            oos.id,
            decision,
        )
        .execute(&mut *conn)
        .await?;
        evidence_items.push(json!({
            "item_id": oos.id,
            "final_label": "out_of_scope",
            "decision": decision,
            "final_price": oos.final_price,
        }));
    }

    if let Some(extra_decision) = plan.extra_round_decision {
        sqlx::query!(
            "UPDATE revision_rounds SET extra_round_status = $2 WHERE id = $1",
            round_id,
            extra_decision.as_str(),
        )
        .execute(&mut *conn)
        .await?;
    }

    if let Some(in_scope_status) = plan.in_scope_status {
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
    }

    let (addendum_id, invoice_id, total_amount) = match plan.addendum {
        Some(addendum) => {
            let addendum_id: i64 = sqlx::query_scalar!(
                "INSERT INTO addendums (project_id, milestone_id, round_id, total_amount, includes_extra_round, extra_round_price)
                 VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
                project_id,
                round.milestone_id,
                round_id,
                addendum.total_amount,
                addendum.includes_extra_round,
                addendum.extra_round_price,
            )
            .fetch_one(&mut *conn)
            .await?;
            let invoice_id: i64 = sqlx::query_scalar!(
                "INSERT INTO invoices (milestone_id, addendum_id, amount)
                 VALUES ($1, $2, $3) RETURNING id",
                round.milestone_id,
                addendum_id,
                addendum.total_amount,
            )
            .fetch_one(&mut *conn)
            .await?;
            (Some(addendum_id), Some(invoice_id), Some(addendum.total_amount))
        }
        None => (None, None, None),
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
            "extra_round_decision": plan.extra_round_decision.map(Decision::as_str),
            "items": evidence_items,
        }),
    )
    .await?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn confirm_item(
        id: i64,
        final_label: FinalLabel,
        final_price: Option<i64>,
    ) -> ValidatedConfirmItem {
        ValidatedConfirmItem {
            id,
            final_label,
            final_reason: None,
            final_price,
        }
    }

    #[test]
    fn remaining_quota_clamps_and_handles_large_counts() {
        assert_eq!(remaining_quota(3, 0), 3);
        assert_eq!(remaining_quota(3, 2), 1);
        assert_eq!(remaining_quota(3, 3), 0);
        assert_eq!(remaining_quota(3, 8), 0);
        assert_eq!(remaining_quota(0, 0), 0);
        assert_eq!(remaining_quota(3, -1), 3);
        assert_eq!(remaining_quota(3, i64::MAX), 0);
    }

    #[test]
    fn create_round_validation_enforces_pins_coordinates_and_lengths() {
        let ok = CreateRevisionRoundBody {
            pins: vec![PinInput {
                file_id: 1,
                x: 0.0,
                y: 1.0,
                comment: "  Gelapkan warna  ".into(),
            }],
            note: Some("   ".into()),
        }
        .validate()
        .expect("input valid harus diterima");
        assert_eq!(ok.pins[0].comment, "Gelapkan warna");
        assert_eq!(ok.note, None);

        let too_many_pins = (0..51)
            .map(|i| PinInput {
                file_id: i,
                x: 0.5,
                y: 0.5,
                comment: "Pin".into(),
            })
            .collect();
        let bad_cases = [
            CreateRevisionRoundBody {
                pins: vec![],
                note: Some("   ".into()),
            },
            CreateRevisionRoundBody {
                pins: too_many_pins,
                note: None,
            },
            CreateRevisionRoundBody {
                pins: vec![PinInput {
                    file_id: 1,
                    x: f64::NAN,
                    y: 0.5,
                    comment: "NaN".into(),
                }],
                note: None,
            },
            CreateRevisionRoundBody {
                pins: vec![PinInput {
                    file_id: 1,
                    x: 1.1,
                    y: 0.5,
                    comment: "Out".into(),
                }],
                note: None,
            },
            CreateRevisionRoundBody {
                pins: vec![PinInput {
                    file_id: 1,
                    x: 0.5,
                    y: 0.5,
                    comment: "  ".into(),
                }],
                note: None,
            },
            CreateRevisionRoundBody {
                pins: vec![],
                note: Some("a".repeat(2001)),
            },
        ];
        for case in bad_cases {
            assert!(matches!(case.validate(), Err(PolicyError::InvalidInput(_))));
        }
    }

    #[test]
    fn confirm_body_validation_enforces_labels_prices_and_uniqueness() {
        let valid = ConfirmRevisionRoundBody {
            items: vec![
                ConfirmItemInput {
                    id: 1,
                    final_label: "in_scope".into(),
                    final_reason: Some("  ".into()),
                    final_price: None,
                },
                ConfirmItemInput {
                    id: 2,
                    final_label: "out_of_scope".into(),
                    final_reason: Some("  Di luar scope ".into()),
                    final_price: Some(150_000),
                },
            ],
        }
        .validate()
        .expect("konfirmasi valid harus diterima");
        assert_eq!(valid[0].final_label, FinalLabel::InScope);
        assert_eq!(valid[0].final_reason, None);
        assert_eq!(valid[1].final_label, FinalLabel::OutOfScope);
        assert_eq!(valid[1].final_reason.as_deref(), Some("Di luar scope"));

        let bad_cases = [
            ConfirmRevisionRoundBody { items: vec![] },
            ConfirmRevisionRoundBody {
                items: vec![
                    ConfirmItemInput {
                        id: 1,
                        final_label: "in_scope".into(),
                        final_reason: None,
                        final_price: None,
                    },
                    ConfirmItemInput {
                        id: 1,
                        final_label: "in_scope".into(),
                        final_reason: None,
                        final_price: None,
                    },
                ],
            },
            ConfirmRevisionRoundBody {
                items: vec![ConfirmItemInput {
                    id: 1,
                    final_label: "in_scope".into(),
                    final_reason: None,
                    final_price: Some(10_000),
                }],
            },
            ConfirmRevisionRoundBody {
                items: vec![ConfirmItemInput {
                    id: 1,
                    final_label: "out_of_scope".into(),
                    final_reason: None,
                    final_price: Some(0),
                }],
            },
            ConfirmRevisionRoundBody {
                items: vec![ConfirmItemInput {
                    id: 1,
                    final_label: "out_of_scope".into(),
                    final_reason: None,
                    final_price: None,
                }],
            },
            ConfirmRevisionRoundBody {
                items: vec![ConfirmItemInput {
                    id: 1,
                    final_label: "maybe".into(),
                    final_reason: None,
                    final_price: None,
                }],
            },
        ];
        for case in bad_cases {
            assert!(matches!(case.validate(), Err(PolicyError::InvalidInput(_))));
        }
    }

    #[test]
    fn respond_body_validation_enforces_decisions_and_uniqueness() {
        let valid = RespondRevisionRoundBody {
            items: vec![
                RespondItemInput {
                    id: 1,
                    decision: "approved".into(),
                },
                RespondItemInput {
                    id: 2,
                    decision: "rejected".into(),
                },
            ],
            extra_round: Some("rejected".into()),
        }
        .validate()
        .expect("respon valid harus diterima");
        assert_eq!(valid.decisions[&1], Decision::Approved);
        assert_eq!(valid.decisions[&2], Decision::Rejected);
        assert_eq!(valid.extra_round, Some(Decision::Rejected));

        let bad_cases = [
            RespondRevisionRoundBody {
                items: vec![RespondItemInput {
                    id: 1,
                    decision: "maybe".into(),
                }],
                extra_round: None,
            },
            RespondRevisionRoundBody {
                items: vec![
                    RespondItemInput {
                        id: 1,
                        decision: "approved".into(),
                    },
                    RespondItemInput {
                        id: 1,
                        decision: "rejected".into(),
                    },
                ],
                extra_round: None,
            },
            RespondRevisionRoundBody {
                items: vec![],
                extra_round: Some("pending".into()),
            },
        ];
        for case in bad_cases {
            assert!(matches!(case.validate(), Err(PolicyError::InvalidInput(_))));
        }
    }

    #[test]
    fn confirm_plan_matrix_covers_scope_quota_and_zero_extra_price_guard() {
        assert!(matches!(
            plan_confirm("awaiting_label", &[1], vec![], 2, 50_000),
            Err(PolicyError::Conflict(_))
        ));
        assert!(matches!(
            plan_confirm("done", &[1], vec![], 2, 50_000),
            Err(PolicyError::Conflict(_))
        ));
        assert!(matches!(
            plan_confirm(
                "awaiting_freelancer",
                &[1, 2],
                vec![confirm_item(1, FinalLabel::InScope, None)],
                2,
                50_000,
            ),
            Err(PolicyError::InvalidInput(_))
        ));
        assert!(matches!(
            plan_confirm(
                "awaiting_freelancer",
                &[1],
                vec![confirm_item(99, FinalLabel::InScope, None)],
                2,
                50_000,
            ),
            Err(PolicyError::InvalidInput(_))
        ));

        // Hanya out_of_scope: tidak pakai kuota.
        let (p, _) = plan_confirm(
            "awaiting_freelancer",
            &[1],
            vec![confirm_item(1, FinalLabel::OutOfScope, Some(100_000))],
            0,
            50_000,
        )
        .unwrap();
        assert_eq!(
            p,
            ConfirmPlan {
                used_quota: false,
                extra_round_price: None,
                extra_round_status: None,
                next_round_status: "awaiting_client",
                return_milestone: false,
                in_scope_item_status: "pending",
            }
        );

        // Semua in_scope + kuota > 0 -> lompat done & Milestone kembali in_progress.
        let (p, _) = plan_confirm(
            "awaiting_freelancer",
            &[1, 2],
            vec![
                confirm_item(1, FinalLabel::InScope, None),
                confirm_item(2, FinalLabel::InScope, None),
            ],
            1,
            50_000,
        )
        .unwrap();
        assert_eq!(
            p,
            ConfirmPlan {
                used_quota: true,
                extra_round_price: None,
                extra_round_status: None,
                next_round_status: "done",
                return_milestone: true,
                in_scope_item_status: "approved",
            }
        );

        // Campuran + kuota > 0 -> pakai 1 kuota, tetap awaiting_client.
        let (p, _) = plan_confirm(
            "awaiting_freelancer",
            &[1, 2],
            vec![
                confirm_item(1, FinalLabel::InScope, None),
                confirm_item(2, FinalLabel::OutOfScope, Some(150_000)),
            ],
            1,
            50_000,
        )
        .unwrap();
        assert_eq!(
            p,
            ConfirmPlan {
                used_quota: true,
                extra_round_price: None,
                extra_round_status: None,
                next_round_status: "awaiting_client",
                return_milestone: false,
                in_scope_item_status: "approved",
            }
        );

        // Ada in_scope + kuota habis + harga Putaran tambahan > 0 -> tawarkan Putaran tambahan.
        let (p, _) = plan_confirm(
            "awaiting_freelancer",
            &[1],
            vec![confirm_item(1, FinalLabel::InScope, None)],
            0,
            50_000,
        )
        .unwrap();
        assert_eq!(
            p,
            ConfirmPlan {
                used_quota: false,
                extra_round_price: Some(50_000),
                extra_round_status: Some("pending"),
                next_round_status: "awaiting_client",
                return_milestone: false,
                in_scope_item_status: "pending",
            }
        );

        // Guard data lama harga Putaran tambahan Rp0: jangan tawarkan Putaran tambahan Rp0.
        let (p, _) = plan_confirm(
            "awaiting_freelancer",
            &[1],
            vec![confirm_item(1, FinalLabel::InScope, None)],
            0,
            0,
        )
        .unwrap();
        assert_eq!(
            p,
            ConfirmPlan {
                used_quota: false,
                extra_round_price: None,
                extra_round_status: None,
                next_round_status: "done",
                return_milestone: true,
                in_scope_item_status: "approved",
            }
        );
    }

    #[test]
    fn respond_plan_computes_addendum_and_extra_round_rejection_effects() {
        let oos = [
            OosItem {
                id: 10,
                final_price: Some(150_000),
            },
            OosItem {
                id: 11,
                final_price: Some(75_000),
            },
        ];

        assert!(matches!(
            plan_respond(
                "done",
                None,
                None,
                &oos,
                &ValidatedRespond {
                    decisions: HashMap::new(),
                    extra_round: None,
                },
            ),
            Err(PolicyError::Conflict(_))
        ));
        assert!(matches!(
            plan_respond(
                "awaiting_client",
                Some("pending"),
                Some(50_000),
                &oos,
                &ValidatedRespond {
                    decisions: HashMap::from([
                        (10, Decision::Approved),
                        (11, Decision::Rejected),
                    ]),
                    extra_round: None,
                },
            ),
            Err(PolicyError::InvalidInput(_))
        ));
        assert!(matches!(
            plan_respond(
                "awaiting_client",
                None,
                None,
                &oos,
                &ValidatedRespond {
                    decisions: HashMap::from([
                        (10, Decision::Approved),
                        (11, Decision::Rejected),
                    ]),
                    extra_round: Some(Decision::Approved),
                },
            ),
            Err(PolicyError::InvalidInput(_))
        ));

        // Tolak extra_round -> in_scope ikut rejected; OOS yang disetujui tetap masuk Addendum.
        let plan = plan_respond(
            "awaiting_client",
            Some("pending"),
            Some(50_000),
            &oos,
            &ValidatedRespond {
                decisions: HashMap::from([
                    (10, Decision::Approved),
                    (11, Decision::Rejected),
                ]),
                extra_round: Some(Decision::Rejected),
            },
        )
        .unwrap();
        assert_eq!(plan.in_scope_status, Some("rejected"));
        assert_eq!(
            plan.addendum,
            Some(AddendumPlan {
                total_amount: 150_000,
                includes_extra_round: false,
                extra_round_price: None,
            })
        );

        // Setujui extra_round + semua OOS -> total adalah jumlah OOS + extra_round_price.
        let plan = plan_respond(
            "awaiting_client",
            Some("pending"),
            Some(50_000),
            &oos,
            &ValidatedRespond {
                decisions: HashMap::from([
                    (10, Decision::Approved),
                    (11, Decision::Approved),
                ]),
                extra_round: Some(Decision::Approved),
            },
        )
        .unwrap();
        assert_eq!(plan.in_scope_status, Some("approved"));
        assert_eq!(
            plan.addendum,
            Some(AddendumPlan {
                total_amount: 275_000,
                includes_extra_round: true,
                extra_round_price: Some(50_000),
            })
        );

        // Tolak semua -> tidak ada Addendum; in_scope tetap rejected bila extra_round ditolak.
        let plan = plan_respond(
            "awaiting_client",
            Some("pending"),
            Some(50_000),
            &oos,
            &ValidatedRespond {
                decisions: HashMap::from([
                    (10, Decision::Rejected),
                    (11, Decision::Rejected),
                ]),
                extra_round: Some(Decision::Rejected),
            },
        )
        .unwrap();
        assert_eq!(plan.in_scope_status, Some("rejected"));
        assert_eq!(plan.addendum, None);

        // Guard data lama Rp0: jangan buat Addendum atau Tagihan Rp0.
        let plan = plan_respond(
            "awaiting_client",
            Some("pending"),
            Some(0),
            &[],
            &ValidatedRespond {
                decisions: HashMap::new(),
                extra_round: Some(Decision::Approved),
            },
        )
        .unwrap();
        assert_eq!(plan.in_scope_status, Some("approved"));
        assert_eq!(plan.addendum, None);
    }
}
