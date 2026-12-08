//! Milestone dan hasil unggahan Freelancer (dokumen desain bagian 7 langkah 7).
//! File asli dan preview disimpan di bucket privat; yang keluar hanya presigned URL preview.

use std::time::Duration;

use aws_sdk_s3::{presigning::PresigningConfig, primitives::ByteStream};
use axum::{
    body::Bytes,
    extract::{rejection::BytesRejection, Path, Query, State},
    http::StatusCode,
    Json,
};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sha2::{Digest, Sha256};

use super::{
    required,
    revision::{
        self, ClientRevisionRoundView, FreelancerRevisionRoundView, MilestoneRevisionRound,
    },
};
use crate::{auth::CurrentUser, error::ApiError, evidence, token, watermark, AppState};

pub const MAX_UPLOAD: usize = 20 * 1024 * 1024;
const PREVIEW_TTL: Duration = Duration::from_secs(10 * 60);

#[derive(Serialize)]
pub struct MilestoneView<R> {
    id: i64,
    title: String,
    percent: i32,
    /// `in_progress`, `submitted`, atau `approved`.
    status: String,
    files: Vec<FileView>,
    /// Gambar yang dipilih Klien saat menyetujui Milestone konsep.
    selected_file_id: Option<i64>,
    invoices: Vec<InvoiceView>,
    payments: Vec<PaymentView>,
    revision_rounds: Vec<R>,
    addendums: Vec<AddendumView>,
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
    pub kind: String,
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
    id: i64,
    #[serde(skip)]
    milestone_id: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    addendum_id: Option<i64>,
    amount: i64,
    /// `unpaid` atau `paid`.
    status: String,
}

#[derive(Serialize)]
pub struct FileView {
    id: i64,
    name: String,
    /// `image` atau `attachment`.
    kind: String,
    /// Hanya untuk `image`. Lampiran tampil sebagai nama file terkunci tanpa URL.
    #[serde(skip_serializing_if = "Option::is_none")]
    preview_url: Option<String>,
    /// File asli terkunci sampai syarat buka file terpenuhi.
    locked: bool,
}

async fn presign(s: &AppState, key: &str) -> Result<String, ApiError> {
    let cfg = PresigningConfig::expires_in(PREVIEW_TTL).map_err(|_| ApiError::internal())?;
    let req = s
        .s3_public
        .get_object()
        .bucket(&s.bucket)
        .key(key)
        .presigned(cfg)
        .await
        .map_err(|e| {
            eprintln!("presign {key}: {e}");
            ApiError::internal()
        })?;
    Ok(req.uri().to_owned())
}

struct FileRow {
    id: i64,
    milestone_id: i64,
    name: String,
    kind: String,
    preview_key: Option<String>,
}

async fn file_view(s: &AppState, f: FileRow) -> Result<FileView, ApiError> {
    let preview_url = match f.preview_key {
        Some(k) => Some(presign(s, &k).await?),
        None => None,
    };
    Ok(FileView {
        id: f.id,
        name: f.name,
        kind: f.kind,
        preview_url,
        locked: true,
    })
}

/// Milestone proyek beserta file dan Paket Revisinya.
async fn list_with_rounds<R>(
    s: &AppState,
    project_id: i64,
    mut rounds: Vec<MilestoneRevisionRound<R>>,
) -> Result<Vec<MilestoneView<R>>, ApiError> {
    let milestones = sqlx::query!(
        "SELECT id, title, percent, status, selected_file_id
         FROM milestones WHERE project_id = $1 ORDER BY position",
        project_id,
    )
    .fetch_all(&s.db)
    .await?;
    let mut files = sqlx::query_as!(
        FileRow,
        "SELECT f.id, f.milestone_id, f.name, f.kind, f.preview_key
         FROM files f JOIN milestones m ON m.id = f.milestone_id
         WHERE m.project_id = $1 ORDER BY f.id",
        project_id,
    )
    .fetch_all(&s.db)
    .await?;
    let mut invoices = sqlx::query_as!(
        InvoiceView,
        "SELECT i.id, i.milestone_id, i.addendum_id, i.amount, i.status
         FROM invoices i JOIN milestones m ON m.id = i.milestone_id
         WHERE m.project_id = $1 ORDER BY i.id",
        project_id,
    )
    .fetch_all(&s.db)
    .await?;
    let mut payments = list_payments(&s.db, project_id).await?;
    let mut addendums = list_addendums(&s.db, project_id).await?;
    let mut out = Vec::with_capacity(milestones.len());
    for m in milestones {
        let mut views = Vec::new();
        let (mine, rest) = files.into_iter().partition(|f| f.milestone_id == m.id);
        files = rest;
        for f in mine {
            views.push(file_view(s, f).await?);
        }
        let (mine_inv, rest_inv) = invoices.into_iter().partition(|i| i.milestone_id == m.id);
        invoices = rest_inv;
        let (mine_pay, rest_pay) = payments.into_iter().partition(|p| p.milestone_id == m.id);
        payments = rest_pay;
        let (mine_rounds, rest_rounds): (Vec<_>, Vec<_>) =
            rounds.into_iter().partition(|r| r.milestone_id == m.id);
        rounds = rest_rounds;
        let (mine_addendums, rest_addendums): (Vec<_>, Vec<_>) =
            addendums.into_iter().partition(|a| a.milestone_id == m.id);
        addendums = rest_addendums;
        out.push(MilestoneView {
            id: m.id,
            title: m.title,
            percent: m.percent,
            status: m.status,
            files: views,
            selected_file_id: m.selected_file_id,
            invoices: mine_inv,
            payments: mine_pay,
            revision_rounds: mine_rounds.into_iter().map(|r| r.round).collect(),
            addendums: mine_addendums,
        });
    }
    Ok(out)
}

async fn list_payments(
    db: &sqlx::PgPool,
    project_id: i64,
) -> Result<Vec<PaymentView>, ApiError> {
    let rows = sqlx::query!(
        r#"SELECT id, milestone_id, order_id, gross_amount, qr_url, status,
                  to_char(paid_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS paid_at
           FROM payments
           WHERE project_id = $1
           ORDER BY id"#,
        project_id,
    )
    .fetch_all(db)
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
    .fetch_all(db)
    .await?;
    Ok(rows
        .into_iter()
        .map(|r| {
            let invoice_ids = links
                .iter()
                .filter(|l| l.payment_id == r.id)
                .map(|l| l.invoice_id)
                .collect();
            PaymentView {
                id: r.id,
                milestone_id: r.milestone_id,
                order_id: r.order_id,
                amount: r.gross_amount,
                qr_url: r.qr_url,
                status: r.status,
                invoice_ids,
                paid_at: r.paid_at,
            }
        })
        .collect())
}

pub async fn list_addendums(
    db: &sqlx::PgPool,
    project_id: i64,
) -> Result<Vec<AddendumView>, ApiError> {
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
    .fetch_all(db)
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
    .fetch_all(db)
    .await?;
    let mut out = Vec::with_capacity(addendums.len());
    for a in addendums {
        let mut items: Vec<AddendumItemView> = scope_items
            .iter()
            .filter(|si| si.round_id == a.round_id)
            .map(|si| AddendumItemView {
                kind: "scope_item".into(),
                item_id: Some(si.id),
                description: si.comment.clone(),
                amount: si.final_price.unwrap_or(0),
            })
            .collect();
        if a.includes_extra_round {
            items.push(AddendumItemView {
                kind: "extra_round".into(),
                item_id: None,
                description: "Putaran tambahan".into(),
                amount: a.extra_round_price.unwrap_or(0),
            });
        }
        out.push(AddendumView {
            id: a.id,
            milestone_id: a.milestone_id,
            round_id: a.round_id,
            invoice_id: a.invoice_id,
            total_amount: a.total_amount,
            items,
            created_at: a.created_at,
        });
    }
    Ok(out)
}

pub async fn list_client(
    s: &AppState,
    project_id: i64,
) -> Result<Vec<MilestoneView<ClientRevisionRoundView>>, ApiError> {
    list_with_rounds(s, project_id, revision::list_client(s, project_id).await?).await
}

pub async fn list_freelancer(
    s: &AppState,
    project_id: i64,
) -> Result<Vec<MilestoneView<FreelancerRevisionRoundView>>, ApiError> {
    list_with_rounds(
        s,
        project_id,
        revision::list_freelancer(s, project_id).await?,
    )
    .await
}

struct MilestoneRow {
    status: String,
    contract_status: String,
    project_name: String,
    is_final: bool,
    pending_addendum_upload: bool,
    files: i64,
}

/// Baca Milestone milik Freelancer ini. Dengan `for_update`, barisnya dikunci agar upload dan
/// "Kirim milestone" tidak berbalapan. 404 bila Milestone bukan bagian dari proyeknya.
async fn fetch(
    conn: &mut sqlx::PgConnection,
    user: &CurrentUser,
    project_id: i64,
    milestone_id: i64,
    for_update: bool,
) -> Result<MilestoneRow, ApiError> {
    let row = if for_update {
        sqlx::query_as!(
            MilestoneRow,
            r#"SELECT m.status, p.contract_status, p.name AS project_name,
                      (m.position = (SELECT max(position) FROM milestones WHERE project_id = p.id))
                        AS "is_final!",
                      m.pending_addendum_upload,
                      (SELECT count(*) FROM files WHERE milestone_id = m.id) AS "files!"
               FROM milestones m JOIN projects p ON p.id = m.project_id
               WHERE m.id = $1 AND p.id = $2 AND p.freelancer_id = $3 FOR UPDATE OF m"#,
            milestone_id,
            project_id,
            user.id,
        )
        .fetch_optional(&mut *conn)
        .await?
    } else {
        sqlx::query_as!(
            MilestoneRow,
            r#"SELECT m.status, p.contract_status, p.name AS project_name,
                      (m.position = (SELECT max(position) FROM milestones WHERE project_id = p.id))
                        AS "is_final!",
                      m.pending_addendum_upload,
                      (SELECT count(*) FROM files WHERE milestone_id = m.id) AS "files!"
               FROM milestones m JOIN projects p ON p.id = m.project_id
               WHERE m.id = $1 AND p.id = $2 AND p.freelancer_id = $3"#,
            milestone_id,
            project_id,
            user.id,
        )
        .fetch_optional(&mut *conn)
        .await?
    };
    row.ok_or(ApiError(
        StatusCode::NOT_FOUND,
        "Milestone tidak ditemukan.",
    ))
}

/// Syarat unggah hasil; diperiksa sebelum memproses file dan diulang di dalam transaksi.
fn check_uploadable(m: &MilestoneRow) -> Result<(), ApiError> {
    if m.contract_status != "approved" {
        return Err(ApiError(
            StatusCode::CONFLICT,
            "Hasil baru bisa diunggah setelah Kontrak disetujui Klien.",
        ));
    }
    if m.status != "in_progress" {
        return Err(ApiError(
            StatusCode::CONFLICT,
            "Hasil hanya bisa diunggah saat Milestone sedang dikerjakan.",
        ));
    }
    Ok(())
}

#[derive(Deserialize)]
pub struct UploadQuery {
    name: String,
}

/// Freelancer mengunggah satu file ke Milestone yang sedang dikerjakan. Body adalah byte file.
pub async fn upload(
    State(s): State<AppState>,
    user: CurrentUser,
    Path((project_id, milestone_id)): Path<(i64, i64)>,
    Query(q): Query<UploadQuery>,
    body: Result<Bytes, BytesRejection>,
) -> Result<(StatusCode, Json<FileView>), ApiError> {
    let bad = |msg| ApiError(StatusCode::BAD_REQUEST, msg);
    let name = required(&q.name, 200, "Nama file wajib diisi.")?;
    let bytes = body.map_err(|e| match e.status() {
        StatusCode::PAYLOAD_TOO_LARGE => ApiError(
            StatusCode::PAYLOAD_TOO_LARGE,
            "Ukuran file paling besar 20 MB.",
        ),
        _ => bad("File gagal dibaca."),
    })?;
    if bytes.is_empty() {
        return Err(bad("File kosong."));
    }
    let ext = name
        .rsplit_once('.')
        .map(|(_, e)| e.to_ascii_lowercase())
        .unwrap_or_default();
    let is_image = match ext.as_str() {
        "png" | "jpg" | "jpeg" => true,
        "svg" | "pdf" | "zip" => false,
        _ => {
            return Err(ApiError(
                StatusCode::UNSUPPORTED_MEDIA_TYPE,
                "Tipe file tidak didukung. Pakai PNG, JPG, SVG, PDF, atau ZIP.",
            ))
        }
    };

    // Pemrosesan file dan kiriman ke Garage berjalan tanpa memegang koneksi DB; transaksi
    // dibuka sesudahnya dan hanya berisi kunci, periksa ulang, dan penulisan.
    let m = fetch(
        &mut *s.db.acquire().await?,
        &user,
        project_id,
        milestone_id,
        false,
    )
    .await?;
    check_uploadable(&m)?;
    let MilestoneRow {
        project_name,
        is_final,
        ..
    } = m;

    let preview = if is_image {
        let (bytes, project_name) = (bytes.clone(), project_name.clone());
        let preview =
            tokio::task::spawn_blocking(move || watermark::preview(&bytes, &project_name))
                .await
                .map_err(|_| ApiError::internal())?;
        Some(preview.ok_or(bad("Isi file bukan gambar PNG atau JPG yang valid."))?)
    } else {
        if !is_final {
            return Err(bad(
                "Lampiran SVG, PDF, atau ZIP hanya untuk Milestone final.",
            ));
        }
        let head = &bytes[..bytes.len().min(4096)];
        let matches = match ext.as_str() {
            "pdf" => head.starts_with(b"%PDF-"),
            "zip" => head.starts_with(b"PK\x03\x04"),
            _ => String::from_utf8_lossy(head).contains("<svg"),
        };
        if !matches {
            return Err(bad("Isi file tidak sesuai dengan tipenya."));
        }
        None
    };

    let sha256 = Sha256::digest(&bytes).to_vec();
    let base = format!("{project_id}/{milestone_id}/{}", token::new());
    let original_key = format!("original/{base}");
    let preview_key = preview.as_ref().map(|_| format!("preview/{base}.jpg"));
    // shortcut: bila pemeriksaan ulang, INSERT, atau Paket Bukti gagal setelah ini, objek
    // tertinggal tanpa baris; tambahkan pembersihan objek yatim bila bucket mulai membengkak.
    put(&s, &original_key, bytes.to_vec(), None).await?;
    if let (Some(key), Some(jpg)) = (&preview_key, preview) {
        put(&s, key, jpg, Some("image/jpeg")).await?;
    }

    let mut tx = s.db.begin().await?;
    let locked = fetch(&mut tx, &user, project_id, milestone_id, true).await?;
    check_uploadable(&locked)?;
    let kind = if is_image { "image" } else { "attachment" };
    let size = bytes.len() as i64;
    let file_id: i64 = sqlx::query_scalar!(
        "INSERT INTO files (milestone_id, name, kind, size, original_key, preview_key, sha256)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id",
        milestone_id,
        &name,
        kind,
        size,
        &original_key,
        preview_key.as_deref(),
        &sha256,
    )
    .fetch_one(&mut *tx)
    .await?;
    if locked.pending_addendum_upload {
        sqlx::query!(
            "UPDATE milestones SET pending_addendum_upload = false WHERE id = $1",
            milestone_id,
        )
        .execute(&mut *tx)
        .await?;
    }
    let sha256_hex: String = sha256.iter().map(|b| format!("{b:02x}")).collect();
    evidence::append(
        &mut tx,
        project_id,
        evidence::FILE_UPLOADED,
        &json!({
            "milestone_id": milestone_id,
            "file_id": file_id,
            "name": name,
            "kind": kind,
            "size": size,
            "sha256": sha256_hex,
        }),
    )
    .await?;
    tx.commit().await?;

    let row = FileRow {
        id: file_id,
        milestone_id,
        name,
        kind: kind.into(),
        preview_key,
    };
    let view = file_view(&s, row).await?;
    Ok((StatusCode::CREATED, Json(view)))
}

async fn put(
    s: &AppState,
    key: &str,
    bytes: Vec<u8>,
    content_type: Option<&str>,
) -> Result<(), ApiError> {
    s.s3.put_object()
        .bucket(&s.bucket)
        .key(key)
        .set_content_type(content_type.map(Into::into))
        .body(ByteStream::from(bytes))
        .send()
        .await
        .map_err(|e| {
            eprintln!("put {key}: {e}");
            ApiError::internal()
        })?;
    Ok(())
}

/// "Kirim milestone": `in_progress → submitted`, hanya bila sudah ada hasil.
pub async fn submit(
    State(s): State<AppState>,
    user: CurrentUser,
    Path((project_id, milestone_id)): Path<(i64, i64)>,
) -> Result<Json<Vec<MilestoneView<FreelancerRevisionRoundView>>>, ApiError> {
    let mut tx = s.db.begin().await?;
    let MilestoneRow {
        status,
        pending_addendum_upload,
        files,
        ..
    } = fetch(&mut tx, &user, project_id, milestone_id, true).await?;
    if status != "in_progress" {
        return Err(ApiError(
            StatusCode::CONFLICT,
            "Milestone sudah dikirim atau disetujui.",
        ));
    }
    if files == 0 {
        return Err(ApiError(
            StatusCode::CONFLICT,
            "Unggah hasil dulu sebelum mengirim Milestone.",
        ));
    }
    if pending_addendum_upload {
        return Err(ApiError(
            StatusCode::CONFLICT,
            "Unggah hasil Addendum dulu sebelum mengirim ulang Milestone.",
        ));
    }
    sqlx::query!(
        "UPDATE milestones SET status = 'submitted' WHERE id = $1",
        milestone_id,
    )
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(Json(list_freelancer(&s, project_id).await?))
}
