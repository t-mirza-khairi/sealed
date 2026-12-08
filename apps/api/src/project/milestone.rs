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

use super::{
    required,
    snapshot::{self, file_view, FileRow, FileView, FreelancerRevisionRoundView, MilestoneView},
};
use crate::{auth::CurrentUser, error::ApiError, evidence, token, watermark, AppState};

pub const MAX_UPLOAD: usize = 20 * 1024 * 1024;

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
    Ok(Json(snapshot::freelancer_milestones(&s, project_id).await?))
}
