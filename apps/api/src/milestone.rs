//! Milestone dan hasil unggahan Freelancer (dokumen desain bagian 7 langkah 7).
//! File asli dan preview disimpan di bucket privat; yang keluar hanya presigned URL preview.

use aws_sdk_s3::primitives::ByteStream;
use axum::{
    body::Bytes,
    extract::{rejection::BytesRejection, Path, Query, State},
    http::StatusCode,
    Json,
};
use serde::Deserialize;
use serde_json::json;
use sha2::{Digest, Sha256};
use sqlx::{PgConnection, Postgres, Transaction};

use crate::{
    auth::CurrentUser,
    error::ApiError,
    evidence, payment,
    project::{
        required,
        snapshot::{self, file_view, FileRow, FileView, FreelancerRevisionRoundView, MilestoneView},
        Milestone,
    },
    revision::{has_active_round, PolicyError, RevisionError},
    token, watermark, AppState,
};

pub const MAX_UPLOAD: usize = 20 * 1024 * 1024;

pub(crate) async fn replace(
    conn: &mut PgConnection,
    project_id: i64,
    milestones: &[Milestone],
) -> Result<(), sqlx::Error> {
    sqlx::query!("DELETE FROM milestones WHERE project_id = $1", project_id)
        .execute(&mut *conn)
        .await?;
    for (i, m) in milestones.iter().enumerate() {
        sqlx::query!(
            "INSERT INTO milestones (project_id, position, title, percent) VALUES ($1, $2, $3, $4)",
            project_id,
            i as i32,
            &m.title,
            m.percent,
        )
        .execute(&mut *conn)
        .await?;
    }
    Ok(())
}

pub(crate) async fn ensure_exists(
    conn: &mut PgConnection,
    project_id: i64,
    milestone_id: i64,
) -> Result<(), ApiError> {
    let exists: bool = sqlx::query_scalar!(
        r#"SELECT EXISTS (SELECT 1 FROM milestones WHERE id = $1 AND project_id = $2) AS "exists!""#,
        milestone_id,
        project_id,
    )
    .fetch_one(&mut *conn)
    .await?;
    if !exists {
        return Err(ApiError(
            StatusCode::NOT_FOUND,
            "Milestone tidak ditemukan.",
        ));
    }
    Ok(())
}

async fn lock_if_exists(
    conn: &mut PgConnection,
    project_id: i64,
    milestone_id: i64,
) -> Result<bool, sqlx::Error> {
    Ok(sqlx::query_scalar!(
        "SELECT id FROM milestones WHERE id = $1 AND project_id = $2 FOR UPDATE",
        milestone_id,
        project_id,
    )
    .fetch_optional(&mut *conn)
    .await?
    .is_some())
}

/// Kunci baris Milestone milik proyek ini (`FOR UPDATE`).
pub(crate) async fn lock(
    conn: &mut PgConnection,
    project_id: i64,
    milestone_id: i64,
) -> Result<(), ApiError> {
    if !lock_if_exists(conn, project_id, milestone_id).await? {
        return Err(ApiError(
            StatusCode::NOT_FOUND,
            "Milestone tidak ditemukan.",
        ));
    }
    Ok(())
}

/// Kunci Milestone `submitted` yang tidak punya Paket Revisi aktif sebelum membuat Paket Revisi baru.
pub(crate) async fn lock_for_revision_round(
    conn: &mut PgConnection,
    project_id: i64,
    milestone_id: i64,
) -> Result<(), RevisionError> {
    let status: String = sqlx::query_scalar!(
        "SELECT status FROM milestones WHERE id = $1 AND project_id = $2 FOR UPDATE",
        milestone_id,
        project_id,
    )
    .fetch_optional(&mut *conn)
    .await?
    .ok_or(RevisionError::NotFound("Milestone tidak ditemukan."))?;

    if status != "submitted" {
        return Err(PolicyError::Conflict(
            "Paket Revisi hanya bisa dikirim untuk Milestone yang sudah dikirim Freelancer.",
        )
        .into());
    }

    if has_active_round(&mut *conn, milestone_id).await? {
        return Err(PolicyError::Conflict(
            "Masih ada Paket Revisi yang sedang berjalan untuk Milestone ini.",
        )
        .into());
    }
    Ok(())
}

pub(crate) struct LockedRound {
    pub milestone_id: i64,
    pub status: String,
    pub extra_round_price: Option<i64>,
    pub extra_round_status: Option<String>,
    pub contract_approved_name: Option<String>,
}

/// Kunci berurutan `milestones -> projects -> revision_rounds` agar transisi Paket Revisi dan
/// pembukaan ulang Milestone bebas deadlock terhadap upload, kirim, maupun persetujuan.
pub(crate) async fn lock_round_chain(
    conn: &mut PgConnection,
    project_id: i64,
    round_id: i64,
) -> Result<LockedRound, RevisionError> {
    let milestone_id: i64 = sqlx::query_scalar!(
        "SELECT milestone_id FROM revision_rounds WHERE id = $1 AND project_id = $2",
        round_id,
        project_id,
    )
    .fetch_optional(&mut *conn)
    .await?
    .ok_or(RevisionError::NotFound("Paket Revisi tidak ditemukan."))?;

    if !lock_if_exists(&mut *conn, project_id, milestone_id).await? {
        return Err(RevisionError::NotFound("Milestone tidak ditemukan."));
    }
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

/// Kembalikan Milestone ke `in_progress` setelah Paket Revisi selesai.
pub(crate) async fn reopen(
    conn: &mut PgConnection,
    milestone_id: i64,
    require_addendum_upload: bool,
) -> Result<(), sqlx::Error> {
    sqlx::query!(
        "UPDATE milestones
         SET status = 'in_progress',
             pending_addendum_upload = pending_addendum_upload OR $2
         WHERE id = $1",
        milestone_id,
        require_addendum_upload,
    )
    .execute(&mut *conn)
    .await?;
    Ok(())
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
    pub name: String,
}

/// Pemeriksaan bersama setiap unggahan: nama wajib, batas ukuran, dan file tidak kosong.
/// Mengembalikan nama, isi, dan ekstensi huruf kecil.
pub(crate) fn read_upload(
    name: &str,
    body: Result<Bytes, BytesRejection>,
) -> Result<(String, Bytes, String), ApiError> {
    let bad = |msg| ApiError(StatusCode::BAD_REQUEST, msg);
    let name = required(name, 200, "Nama file wajib diisi.")?;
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
    Ok((name, bytes, ext))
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
    let (name, bytes, ext) = read_upload(&q.name, body)?;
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
    let view = file_view(&s, row, true).await?;
    Ok((StatusCode::CREATED, Json(view)))
}

pub(crate) async fn put(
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
    Ok(Json(snapshot::freelancer_milestones(&s, project_id).await?))
}

#[derive(Deserialize)]
pub struct ApproveMilestoneBody {
    /// Wajib untuk Milestone konsep, dilarang untuk Milestone lain.
    pub selected_file_id: Option<i64>,
}

/// Klien menyetujui Milestone `submitted`: Milestone terkunci dan Tagihannya terbit. Milestone
/// konsep (yang pertama, bila Kontrak punya lebih dari satu Milestone) sekaligus memilih gambar.
pub(crate) async fn approve(
    tx: &mut Transaction<'_, Postgres>,
    project_id: i64,
    milestone_id: i64,
    b: ApproveMilestoneBody,
) -> Result<(), ApiError> {
    let bad = |msg| ApiError(StatusCode::BAD_REQUEST, msg);
    let conn: &mut PgConnection = tx;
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
    .fetch_optional(&mut *conn)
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
    if has_active_round(&mut *conn, milestone_id).await? {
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
            .fetch_one(&mut *conn)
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
    .execute(&mut *conn)
    .await?;
    payment::issue_milestone_invoice(&mut *conn, project_id, milestone_id).await?;
    Ok(())
}
