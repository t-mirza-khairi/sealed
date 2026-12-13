//! Snapshot baca proyek: menyatukan tampilan Kontrak, Milestone, file, Tagihan, Pembayaran,
//! Addendum, dan Paket Revisi untuk Klien maupun Freelancer dalam satu transaksi `REPEATABLE READ`.

use std::{collections::HashMap, time::Duration};

use aws_sdk_s3::presigning::PresigningConfig;
use axum::http::StatusCode;
use serde::Serialize;
use sqlx::{PgConnection, Postgres, Transaction};

use super::{load, Project};
use crate::{error::ApiError, AppState};

pub(crate) const PREVIEW_TTL: Duration = Duration::from_secs(10 * 60);
pub const ORIGINAL_TTL_SECS: u64 = 5 * 60;
const ORIGINAL_TTL: Duration = Duration::from_secs(ORIGINAL_TTL_SECS);

#[derive(Serialize)]
pub struct ClientProjectView {
    #[serde(flatten)]
    pub project: Project,
    pub payment_mode: &'static str,
    pub evidence_count: i64,
    pub milestones: Vec<MilestoneView<ClientRevisionRoundView>>,
}

#[derive(Serialize)]
pub struct FreelancerProjectView {
    #[serde(flatten)]
    pub project: Project,
    pub client_link: String,
    pub milestones: Vec<MilestoneView<FreelancerRevisionRoundView>>,
}

#[derive(Serialize)]
pub struct MilestoneView<R> {
    pub id: i64,
    pub title: String,
    pub percent: i32,
    /// `in_progress`, `submitted`, atau `approved`.
    pub status: String,
    pub files: Vec<FileView>,
    /// Gambar yang dipilih Klien saat menyetujui Milestone konsep.
    pub selected_file_id: Option<i64>,
    pub invoices: Vec<InvoiceView>,
    pub payments: Vec<PaymentView>,
    pub revision_rounds: Vec<R>,
    pub addendums: Vec<AddendumView>,
}

#[derive(Serialize)]
pub struct PaymentView {
    pub id: i64,
    #[serde(skip)]
    pub milestone_id: i64,
    pub order_id: String,
    pub amount: i64,
    pub qr_url: String,
    /// `pending` atau `paid`.
    pub status: String,
    pub invoice_ids: Vec<i64>,
    pub paid_at: Option<String>,
}

#[derive(Serialize)]
pub struct AddendumItemView {
    pub kind: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub item_id: Option<i64>,
    pub description: String,
    pub amount: i64,
}

#[derive(Serialize)]
pub struct AddendumView {
    pub id: i64,
    #[serde(skip)]
    pub milestone_id: i64,
    pub round_id: i64,
    pub invoice_id: i64,
    pub total_amount: i64,
    pub items: Vec<AddendumItemView>,
    pub created_at: String,
}

/// Tagihan; Sealed tidak memegang dana, Tagihan hanya `unpaid` atau `paid`.
#[derive(Serialize)]
pub struct InvoiceView {
    pub id: i64,
    #[serde(skip)]
    pub milestone_id: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub addendum_id: Option<i64>,
    pub amount: i64,
    /// `unpaid` atau `paid`.
    pub status: String,
}

#[derive(Serialize)]
pub struct FileView {
    pub id: i64,
    pub name: String,
    /// `image` atau `attachment`.
    pub kind: String,
    /// Hanya untuk `image`. Lampiran tampil sebagai nama file terkunci tanpa URL.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub preview_url: Option<String>,
    /// File asli terkunci sampai syarat buka file terpenuhi.
    pub locked: bool,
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

pub struct FileRow {
    pub id: i64,
    pub milestone_id: i64,
    pub name: String,
    pub kind: String,
    pub preview_key: Option<String>,
}

struct MilestoneBase {
    id: i64,
    title: String,
    percent: i32,
    status: String,
    selected_file_id: Option<i64>,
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

struct SnapshotRaw<R> {
    milestones: Vec<MilestoneBase>,
    files_by_milestone: HashMap<i64, Vec<FileRow>>,
    invoices_by_milestone: HashMap<i64, Vec<InvoiceView>>,
    payments_by_milestone: HashMap<i64, Vec<PaymentView>>,
    addendums_by_milestone: HashMap<i64, Vec<AddendumView>>,
    rounds_by_milestone: HashMap<i64, Vec<R>>,
}

fn group_by<T>(items: Vec<T>, key: impl Fn(&T) -> i64) -> HashMap<i64, Vec<T>> {
    let mut map: HashMap<i64, Vec<T>> = HashMap::new();
    for item in items {
        map.entry(key(&item)).or_default().push(item);
    }
    map
}

async fn begin_read_snapshot(s: &AppState) -> Result<Transaction<'_, Postgres>, sqlx::Error> {
    let mut tx = s.db.begin().await?;
    sqlx::query!("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
        .execute(&mut *tx)
        .await?;
    Ok(tx)
}

pub(crate) async fn presign(
    s: &AppState,
    key: &str,
    ttl: Duration,
    content_disposition: Option<&str>,
) -> Result<String, ApiError> {
    let cfg = PresigningConfig::expires_in(ttl).map_err(|_| ApiError::internal())?;
    let mut req = s.s3_public.get_object().bucket(&s.bucket).key(key);
    if let Some(cd) = content_disposition {
        req = req.response_content_disposition(cd);
    }
    let req = req.presigned(cfg).await.map_err(|e| {
        eprintln!("presign {key}: {e}");
        ApiError::internal()
    })?;
    Ok(req.uri().to_owned())
}

fn attachment_disposition(name: &str) -> String {
    let ascii: String = name
        .chars()
        .map(|c| match c {
            'a'..='z' | 'A'..='Z' | '0'..='9' | '-' | '.' | '_' | ' ' => c,
            _ => '_',
        })
        .collect();
    let utf8: String = name
        .bytes()
        .map(|b| match b {
            b'a'..=b'z' | b'A'..=b'Z' | b'0'..=b'9' | b'-' | b'.' | b'_' => (b as char).to_string(),
            _ => format!("%{b:02X}"),
        })
        .collect();
    format!("attachment; filename=\"{ascii}\"; filename*=UTF-8''{utf8}")
}

/// Syarat buka file asli per proyek: Milestone final (dan seluruh Milestone Kontrak)
/// sudah disetujui Klien serta tidak ada Tagihan proyek yang belum lunas.
pub fn are_files_unlocked<'a>(
    milestone_statuses: impl IntoIterator<Item = &'a str>,
    invoice_statuses: impl IntoIterator<Item = &'a str>,
) -> bool {
    let mut has_milestone = false;
    for status in milestone_statuses {
        has_milestone = true;
        if status != "approved" {
            return false;
        }
    }
    has_milestone && invoice_statuses.into_iter().all(|s| s == "paid")
}

pub async fn file_view(s: &AppState, f: FileRow, locked: bool) -> Result<FileView, ApiError> {
    let preview_url = match f.preview_key {
        Some(k) => Some(presign(s, &k, PREVIEW_TTL, None).await?),
        None => None,
    };
    Ok(FileView {
        id: f.id,
        name: f.name,
        kind: f.kind,
        preview_url,
        locked,
    })
}

#[derive(Serialize)]
pub struct OriginalDownloadUrl {
    pub url: String,
    pub expires_in_seconds: u64,
}

/// Buat presigned URL berumur pendek untuk file asli setelah memeriksa status unlock proyek.
pub async fn original_download_url(
    s: &AppState,
    project_id: i64,
    file_id: i64,
) -> Result<OriginalDownloadUrl, ApiError> {
    let mut tx = begin_read_snapshot(s).await?;
    let file = sqlx::query!(
        "SELECT f.original_key, f.name
         FROM files f
         JOIN milestones m ON m.id = f.milestone_id
         WHERE f.id = $1 AND m.project_id = $2",
        file_id,
        project_id,
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(ApiError(StatusCode::NOT_FOUND, "File tidak ditemukan."))?;

    let milestone_statuses = sqlx::query_scalar!(
        "SELECT status FROM milestones WHERE project_id = $1",
        project_id,
    )
    .fetch_all(&mut *tx)
    .await?;
    let invoice_statuses = sqlx::query_scalar!(
        "SELECT i.status
         FROM invoices i
         JOIN milestones m ON m.id = i.milestone_id
         WHERE m.project_id = $1",
        project_id,
    )
    .fetch_all(&mut *tx)
    .await?;
    tx.commit().await?;

    if !are_files_unlocked(
        milestone_statuses.iter().map(String::as_str),
        invoice_statuses.iter().map(String::as_str),
    ) {
        return Err(ApiError(
            StatusCode::CONFLICT,
            "File asli baru bisa diunduh setelah Milestone final disetujui dan semua Tagihan lunas.",
        ));
    }

    let cd = attachment_disposition(&file.name);
    let url = presign(s, &file.original_key, ORIGINAL_TTL, Some(&cd)).await?;
    Ok(OriginalDownloadUrl {
        url,
        expires_in_seconds: ORIGINAL_TTL_SECS,
    })
}

async fn fetch_payments(
    conn: &mut PgConnection,
    project_id: i64,
) -> Result<Vec<PaymentView>, sqlx::Error> {
    let rows = sqlx::query!(
        r#"SELECT id, milestone_id, order_id, gross_amount, qr_url, status,
                  to_char(paid_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS paid_at
           FROM payments
           WHERE project_id = $1
           ORDER BY id"#,
        project_id,
    )
    .fetch_all(&mut *conn)
    .await?;
    if rows.is_empty() {
        return Ok(Vec::new());
    }
    let links = sqlx::query!(
        "SELECT pi.payment_id, pi.invoice_id
         FROM payment_invoices pi
         JOIN payments p ON p.id = pi.payment_id
         WHERE p.project_id = $1
         ORDER BY pi.invoice_id",
        project_id,
    )
    .fetch_all(&mut *conn)
    .await?;
    let mut invoice_ids_by_payment: HashMap<i64, Vec<i64>> = HashMap::new();
    for l in links {
        invoice_ids_by_payment
            .entry(l.payment_id)
            .or_default()
            .push(l.invoice_id);
    }
    Ok(rows
        .into_iter()
        .map(|r| PaymentView {
            id: r.id,
            milestone_id: r.milestone_id,
            order_id: r.order_id,
            amount: r.gross_amount,
            qr_url: r.qr_url,
            status: r.status,
            invoice_ids: invoice_ids_by_payment.remove(&r.id).unwrap_or_default(),
            paid_at: r.paid_at,
        })
        .collect())
}

async fn fetch_addendums(
    conn: &mut PgConnection,
    project_id: i64,
) -> Result<Vec<AddendumView>, sqlx::Error> {
    let addendums = sqlx::query!(
        r#"SELECT a.id, a.milestone_id, a.round_id, a.total_amount,
                  a.includes_extra_round, a.extra_round_price,
                  i.id AS invoice_id,
                  to_char(a.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "created_at!"
           FROM addendums a
           JOIN invoices i ON i.addendum_id = a.id
           WHERE a.project_id = $1
           ORDER BY a.id"#,
        project_id,
    )
    .fetch_all(&mut *conn)
    .await?;
    if addendums.is_empty() {
        return Ok(Vec::new());
    }
    let scope_items = sqlx::query!(
        r#"SELECT si.round_id, si.id, si.comment, si.final_price
           FROM scope_items si
           JOIN addendums a ON a.round_id = si.round_id
           WHERE a.project_id = $1 AND si.final_label = 'out_of_scope' AND si.status = 'approved'
           ORDER BY si.id"#,
        project_id,
    )
    .fetch_all(&mut *conn)
    .await?;
    let mut items_by_round = group_by(scope_items, |si| si.round_id);
    Ok(addendums
        .into_iter()
        .map(|a| {
            let mut items: Vec<AddendumItemView> = items_by_round
                .remove(&a.round_id)
                .unwrap_or_default()
                .into_iter()
                .map(|si| AddendumItemView {
                    kind: "scope_item",
                    item_id: Some(si.id),
                    description: si.comment,
                    amount: si.final_price.unwrap_or(0),
                })
                .collect();
            if a.includes_extra_round {
                items.push(AddendumItemView {
                    kind: "extra_round",
                    item_id: None,
                    description: "Putaran tambahan".into(),
                    amount: a.extra_round_price.unwrap_or(0),
                });
            }
            AddendumView {
                id: a.id,
                milestone_id: a.milestone_id,
                round_id: a.round_id,
                invoice_id: a.invoice_id,
                total_amount: a.total_amount,
                items,
                created_at: a.created_at,
            }
        })
        .collect())
}

async fn fetch_snapshot_raw<I, R>(
    conn: &mut PgConnection,
    project_id: i64,
    items: Vec<I>,
    item_round_id: impl Fn(&I) -> i64,
    build_round: impl Fn(RoundRow, Vec<I>) -> R,
) -> Result<SnapshotRaw<R>, ApiError> {
    let milestones = sqlx::query_as!(
        MilestoneBase,
        "SELECT id, title, percent, status, selected_file_id
         FROM milestones WHERE project_id = $1 ORDER BY position",
        project_id,
    )
    .fetch_all(&mut *conn)
    .await?;
    let files = sqlx::query_as!(
        FileRow,
        "SELECT f.id, f.milestone_id, f.name, f.kind, f.preview_key
         FROM files f JOIN milestones m ON m.id = f.milestone_id
         WHERE m.project_id = $1 ORDER BY f.id",
        project_id,
    )
    .fetch_all(&mut *conn)
    .await?;
    let invoices = sqlx::query_as!(
        InvoiceView,
        "SELECT i.id, i.milestone_id, i.addendum_id, i.amount, i.status
         FROM invoices i JOIN milestones m ON m.id = i.milestone_id
         WHERE m.project_id = $1 ORDER BY i.id",
        project_id,
    )
    .fetch_all(&mut *conn)
    .await?;
    let payments = fetch_payments(conn, project_id).await?;
    let addendums = fetch_addendums(conn, project_id).await?;
    let rounds = sqlx::query_as!(
        RoundRow,
        "SELECT id, milestone_id, status, used_quota, extra_round_price, extra_round_status, ai_note
         FROM revision_rounds WHERE project_id = $1 ORDER BY id",
        project_id,
    )
    .fetch_all(&mut *conn)
    .await?;

    let mut items_by_round = group_by(items, item_round_id);
    let mut rounds_by_milestone: HashMap<i64, Vec<R>> = HashMap::new();
    for r in rounds {
        let milestone_id = r.milestone_id;
        let round_items = items_by_round.remove(&r.id).unwrap_or_default();
        rounds_by_milestone
            .entry(milestone_id)
            .or_default()
            .push(build_round(r, round_items));
    }

    Ok(SnapshotRaw {
        milestones,
        files_by_milestone: group_by(files, |f| f.milestone_id),
        invoices_by_milestone: group_by(invoices, |i| i.milestone_id),
        payments_by_milestone: group_by(payments, |p| p.milestone_id),
        addendums_by_milestone: group_by(addendums, |a| a.milestone_id),
        rounds_by_milestone,
    })
}

async fn assemble_milestones<R>(
    s: &AppState,
    mut raw: SnapshotRaw<R>,
) -> Result<Vec<MilestoneView<R>>, ApiError> {
    let locked = !are_files_unlocked(
        raw.milestones.iter().map(|m| m.status.as_str()),
        raw.invoices_by_milestone
            .values()
            .flatten()
            .map(|i| i.status.as_str()),
    );
    let mut out = Vec::with_capacity(raw.milestones.len());
    for m in raw.milestones {
        let file_rows = raw.files_by_milestone.remove(&m.id).unwrap_or_default();
        let mut files = Vec::with_capacity(file_rows.len());
        for f in file_rows {
            files.push(file_view(s, f, locked).await?);
        }
        out.push(MilestoneView {
            id: m.id,
            title: m.title,
            percent: m.percent,
            status: m.status,
            files,
            selected_file_id: m.selected_file_id,
            invoices: raw.invoices_by_milestone.remove(&m.id).unwrap_or_default(),
            payments: raw.payments_by_milestone.remove(&m.id).unwrap_or_default(),
            revision_rounds: raw.rounds_by_milestone.remove(&m.id).unwrap_or_default(),
            addendums: raw.addendums_by_milestone.remove(&m.id).unwrap_or_default(),
        });
    }
    Ok(out)
}

async fn fetch_freelancer_raw(
    conn: &mut PgConnection,
    project_id: i64,
) -> Result<SnapshotRaw<FreelancerRevisionRoundView>, ApiError> {
    let items = sqlx::query_as!(
        FreelancerRevisionItemView,
        "SELECT si.id, si.round_id, si.kind, si.file_id, si.x, si.y, si.comment,
                si.ai_label, si.ai_reason, si.ai_suggested_price,
                si.final_label, si.final_reason, si.final_price, si.status
         FROM scope_items si JOIN revision_rounds rr ON rr.id = si.round_id
         WHERE rr.project_id = $1 ORDER BY si.id",
        project_id,
    )
    .fetch_all(&mut *conn)
    .await?;
    fetch_snapshot_raw(
        conn,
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
    .await
}

pub async fn client_project(s: &AppState, project_id: i64) -> Result<ClientProjectView, ApiError> {
    let mut tx = begin_read_snapshot(s).await?;
    let project = load(&mut tx, project_id).await?;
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
    let raw = fetch_snapshot_raw(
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
    let evidence_count: i64 = sqlx::query_scalar!(
        r#"SELECT count(*) AS "count!" FROM evidence_logs WHERE project_id = $1"#,
        project_id,
    )
    .fetch_one(&mut *tx)
    .await?;
    tx.commit().await?;

    let milestones = assemble_milestones(s, raw).await?;
    Ok(ClientProjectView {
        project,
        payment_mode: s.payment_mode.as_str(),
        evidence_count,
        milestones,
    })
}

pub async fn freelancer_project(
    s: &AppState,
    project_id: i64,
    client_link: String,
) -> Result<FreelancerProjectView, ApiError> {
    let mut tx = begin_read_snapshot(s).await?;
    let project = load(&mut tx, project_id).await?;
    let raw = fetch_freelancer_raw(&mut tx, project_id).await?;
    tx.commit().await?;

    let milestones = assemble_milestones(s, raw).await?;
    Ok(FreelancerProjectView {
        project,
        client_link,
        milestones,
    })
}

pub async fn freelancer_milestones(
    s: &AppState,
    project_id: i64,
) -> Result<Vec<MilestoneView<FreelancerRevisionRoundView>>, ApiError> {
    let mut tx = begin_read_snapshot(s).await?;
    let raw = fetch_freelancer_raw(&mut tx, project_id).await?;
    tx.commit().await?;
    assemble_milestones(s, raw).await
}

#[cfg(test)]
mod tests {
    use super::super::{Contract, Scope};
    use super::*;

    fn dummy_project() -> Project {
        Project {
            id: 1,
            name: "Logo".into(),
            category: "graphic_design".into(),
            client_name: "Budi".into(),
            client_whatsapp: None,
            remaining_revision_quota: 2,
            contract: Contract {
                status: "approved".into(),
                price: 1_000_000,
                scope: Scope {
                    deliverable: "Logo".into(),
                    initial_concepts: "2".into(),
                    format: "PNG".into(),
                    revision_quota: "2".into(),
                    milestones_payment: "50/50".into(),
                    deadline: "7 hari".into(),
                    exclusions: "Stiker".into(),
                    usage_rights: "Penuh".into(),
                },
                milestones: vec![],
                revision_quota: 2,
                extra_revision_price: 50_000,
                approved_name: Some("Budi".into()),
                approved_at: Some("2026-12-05T08:00:00Z".into()),
            },
        }
    }

    #[test]
    fn group_by_preserves_insertion_order_per_key() {
        let grouped = group_by(vec![(1, "a"), (2, "b"), (1, "c")], |x| x.0);
        assert_eq!(grouped[&1], vec![(1, "a"), (1, "c")]);
        assert_eq!(grouped[&2], vec![(2, "b")]);
        assert!(!grouped.contains_key(&3));
    }

    #[test]
    fn client_view_flattens_project_and_omits_ai_fields() {
        let view = ClientProjectView {
            project: dummy_project(),
            payment_mode: "sandbox",
            evidence_count: 1,
            milestones: vec![MilestoneView {
                id: 10,
                title: "Konsep".into(),
                percent: 50,
                status: "submitted".into(),
                files: vec![],
                selected_file_id: None,
                invoices: vec![],
                payments: vec![],
                revision_rounds: vec![ClientRevisionRoundView {
                    id: 20,
                    status: "awaiting_client".into(),
                    used_quota: false,
                    extra_round_price: None,
                    extra_round_status: None,
                    items: vec![ClientRevisionItemView {
                        id: 30,
                        round_id: 20,
                        kind: "note".into(),
                        file_id: None,
                        x: None,
                        y: None,
                        comment: "Tambah stiker".into(),
                        final_label: Some("out_of_scope".into()),
                        final_reason: Some("Di luar scope".into()),
                        final_price: Some(150_000),
                        status: "pending".into(),
                    }],
                }],
                addendums: vec![],
            }],
        };
        let json = serde_json::to_value(&view).unwrap();
        assert_eq!(json["id"], 1);
        assert_eq!(json["payment_mode"], "sandbox");
        assert!(json.get("project").is_none());
        let text = json.to_string();
        assert!(!text.contains("ai_label"));
        assert!(!text.contains("ai_reason"));
        assert!(!text.contains("ai_suggested_price"));
        assert!(!text.contains("ai_note"));
    }
}
