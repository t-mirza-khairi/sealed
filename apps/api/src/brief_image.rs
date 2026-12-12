//! Gambar referensi Brief (issue #154): Klien mengunggah 0–3 gambar PNG/JPG sebelum memposting
//! Brief. Server menyimpan file asli dan thumbnail kecil di Garage; Papan Brief hanya memuat
//! thumbnail. Gambar tidak ikut diperiksa AI (pemeriksaan Brief hanya membaca teks).

use std::{io::Cursor, time::Duration};

use axum::{
    body::Bytes,
    extract::{rejection::BytesRejection, DefaultBodyLimit, Query, State},
    http::StatusCode,
    routing::post,
    Json, Router,
};
use image::{codecs::jpeg::JpegEncoder, ImageFormat, ImageReader, Limits, Rgb, RgbImage};
use serde::Serialize;
use sqlx::PgConnection;

use crate::{
    auth::CurrentUser,
    error::ApiError,
    milestone::{self, read_upload, UploadQuery},
    project::snapshot::presign,
    token, AppState,
};

/// Batas gambar referensi per Brief.
pub const MAX_IMAGES_PER_BRIEF: usize = 3;
// Pesan galat di `validate_ids` menulis angka 3; ubah keduanya bersamaan.
const _: () = assert!(MAX_IMAGES_PER_BRIEF == 3);

/// Sisi terpanjang thumbnail untuk kartu Papan Brief.
const THUMBNAIL_MAX: u32 = 600;

/// Presigned URL gambar referensi dibuat ulang setiap daftar atau detail Brief dimuat, dengan umur
/// lebih panjang dari preview Milestone agar Papan Brief yang lama terbuka tidak cepat kosong.
/// Gambar referensi memang terlihat oleh semua Freelancer, jadi umur 1 jam tidak membuka apa pun
/// yang tertutup.
pub const IMAGE_TTL: Duration = Duration::from_secs(60 * 60);

pub fn router() -> Router<AppState> {
    Router::new().route(
        "/api/briefs/images",
        post(upload).layer(DefaultBodyLimit::max(milestone::MAX_UPLOAD)),
    )
}

#[derive(Serialize)]
pub struct BriefImageView {
    pub id: i64,
    /// Presigned URL file asli.
    pub url: String,
    /// Presigned URL thumbnail (sisi terpanjang 600px, JPG).
    pub thumbnail_url: String,
}

/// Format gambar yang diterima, dibaca dari isi file (bukan hanya ekstensi).
fn detect_format(bytes: &[u8]) -> Option<ImageFormat> {
    let reader = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .ok()?;
    reader
        .format()
        .filter(|f| matches!(f, ImageFormat::Png | ImageFormat::Jpeg))
}

/// Thumbnail JPG dengan latar transparan diratakan ke putih. `None` bila gambar tidak terbaca.
pub fn thumbnail(original: &[u8]) -> Option<Vec<u8>> {
    let mut reader = ImageReader::new(Cursor::new(original))
        .with_guessed_format()
        .ok()?;
    // Lindungi server dari "bom" dimensi raksasa dalam file kecil.
    let mut limits = Limits::default();
    limits.max_image_width = Some(12_000);
    limits.max_image_height = Some(12_000);
    limits.max_alloc = Some(256 * 1024 * 1024);
    reader.limits(limits);
    let small = reader
        .decode()
        .ok()?
        .thumbnail(THUMBNAIL_MAX, THUMBNAIL_MAX)
        .to_rgba8();
    let img = RgbImage::from_fn(small.width(), small.height(), |x, y| {
        let [r, g, b, a] = small.get_pixel(x, y).0;
        let over_white = |c: u8| ((c as u32 * a as u32 + 255 * (255 - a as u32)) / 255) as u8;
        Rgb([over_white(r), over_white(g), over_white(b)])
    });
    let mut out = Vec::new();
    JpegEncoder::new_with_quality(&mut out, 80)
        .encode_image(&img)
        .ok()?;
    Some(out)
}

/// Klien mengunggah satu gambar referensi. Body adalah byte file; gambar belum menempel ke Brief
/// sampai id-nya dikirim di `image_ids` saat `POST /api/briefs`.
pub async fn upload(
    State(s): State<AppState>,
    user: CurrentUser,
    Query(q): Query<UploadQuery>,
    body: Result<Bytes, BytesRejection>,
) -> Result<(StatusCode, Json<BriefImageView>), ApiError> {
    if user.role.as_deref() != Some("client") {
        return Err(ApiError(
            StatusCode::FORBIDDEN,
            "Hanya Klien yang dapat mengunggah gambar referensi Brief.",
        ));
    }
    let (_, bytes, ext) = read_upload(&q.name, body)?;
    if !matches!(ext.as_str(), "png" | "jpg" | "jpeg") {
        return Err(ApiError(
            StatusCode::UNSUPPORTED_MEDIA_TYPE,
            "Gambar referensi harus PNG atau JPG.",
        ));
    }
    let invalid = || {
        ApiError(
            StatusCode::BAD_REQUEST,
            "Isi file bukan gambar PNG atau JPG yang valid.",
        )
    };
    let (format, thumb) = {
        let bytes = bytes.clone();
        tokio::task::spawn_blocking(move || (detect_format(&bytes), thumbnail(&bytes)))
            .await
            .map_err(|_| ApiError::internal())?
    };
    let (ext, content_type) = match format {
        Some(ImageFormat::Png) => ("png", "image/png"),
        Some(ImageFormat::Jpeg) => ("jpg", "image/jpeg"),
        _ => return Err(invalid()),
    };
    let thumb = thumb.ok_or_else(invalid)?;

    let base = format!("brief-images/{}/{}", user.id, token::new());
    let original_key = format!("{base}.{ext}");
    let thumbnail_key = format!("{base}-thumb.jpg");
    milestone::put(&s, &original_key, bytes.to_vec(), Some(content_type)).await?;
    milestone::put(&s, &thumbnail_key, thumb, Some("image/jpeg")).await?;
    let id: i64 = sqlx::query_scalar!(
        "INSERT INTO brief_images (client_id, original_key, thumbnail_key) VALUES ($1, $2, $3) RETURNING id",
        user.id,
        &original_key,
        &thumbnail_key,
    )
    .fetch_one(&s.db)
    .await?;
    Ok((
        StatusCode::CREATED,
        Json(BriefImageView {
            id,
            url: presign(&s, &original_key, IMAGE_TTL, None).await?,
            thumbnail_url: presign(&s, &thumbnail_key, IMAGE_TTL, None).await?,
        }),
    ))
}

const INVALID_IDS: &str =
    "Gambar referensi tidak ditemukan atau sudah dipakai Brief lain. Unggah ulang gambarnya.";

/// Periksa `image_ids` sebelum pemeriksaan AI agar input salah tidak menghabiskan kuota AI.
/// `draft_id` adalah Brief draft yang sedang dilengkapi: gambarnya sendiri boleh dikirim ulang.
pub async fn validate_ids(
    conn: &mut PgConnection,
    client_id: i64,
    draft_id: Option<i64>,
    ids: &[i64],
) -> Result<(), ApiError> {
    if ids.len() > MAX_IMAGES_PER_BRIEF {
        return Err(ApiError(
            StatusCode::BAD_REQUEST,
            "Gambar referensi paling banyak 3 per Brief.",
        ));
    }
    let mut seen = Vec::with_capacity(ids.len());
    for id in ids {
        if seen.contains(id) {
            return Err(ApiError(
                StatusCode::BAD_REQUEST,
                "Gambar referensi yang sama dikirim lebih dari sekali.",
            ));
        }
        seen.push(*id);
    }
    let usable: i64 = sqlx::query_scalar!(
        r#"SELECT count(*) AS "count!" FROM brief_images
           WHERE id = ANY($1) AND client_id = $2 AND (brief_id IS NULL OR brief_id = $3)"#,
        ids,
        client_id,
        draft_id,
    )
    .fetch_one(&mut *conn)
    .await?;
    if usable != ids.len() as i64 {
        return Err(ApiError(StatusCode::BAD_REQUEST, INVALID_IDS));
    }
    Ok(())
}

/// Ganti seluruh gambar referensi Brief dengan `ids` (urutan = urutan tampil). Dipanggil di dalam
/// transaksi yang sama dengan simpan Brief; baris yang dikunci transaksi lain diperiksa ulang
/// sehingga satu gambar tidak bisa menempel ke dua Brief.
pub async fn attach(
    conn: &mut PgConnection,
    client_id: i64,
    brief_id: i64,
    ids: &[i64],
) -> Result<(), ApiError> {
    sqlx::query!(
        "UPDATE brief_images SET brief_id = NULL, position = NULL WHERE brief_id = $1",
        brief_id,
    )
    .execute(&mut *conn)
    .await?;
    for (position, id) in ids.iter().enumerate() {
        let attached = sqlx::query!(
            "UPDATE brief_images SET brief_id = $1, position = $2
             WHERE id = $3 AND client_id = $4 AND brief_id IS NULL",
            brief_id,
            position as i16,
            id,
            client_id,
        )
        .execute(&mut *conn)
        .await?
        .rows_affected();
        if attached == 0 {
            return Err(ApiError(StatusCode::BAD_REQUEST, INVALID_IDS));
        }
    }
    Ok(())
}

/// Gambar referensi satu Brief, urut sesuai posisi.
pub async fn for_brief(s: &AppState, brief_id: i64) -> Result<Vec<BriefImageView>, ApiError> {
    let rows = sqlx::query!(
        "SELECT id, original_key, thumbnail_key FROM brief_images
         WHERE brief_id = $1 ORDER BY position",
        brief_id,
    )
    .fetch_all(&s.db)
    .await?;
    let mut out = Vec::with_capacity(rows.len());
    for r in rows {
        out.push(BriefImageView {
            id: r.id,
            url: presign(s, &r.original_key, IMAGE_TTL, None).await?,
            thumbnail_url: presign(s, &r.thumbnail_key, IMAGE_TTL, None).await?,
        });
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    const IMAGES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/fixtures/images");

    #[test]
    fn thumbnail_shrinks_png_and_jpg_and_rejects_non_images() {
        for name in ["concept-1.png", "product-photo.jpg"] {
            let bytes = std::fs::read(format!("{IMAGES}/{name}")).unwrap();
            let thumb = thumbnail(&bytes).expect(name);
            let img = image::load_from_memory(&thumb).unwrap();
            assert!(img.width().max(img.height()) <= THUMBNAIL_MAX, "{name}");
            assert_eq!(
                image::guess_format(&thumb).unwrap(),
                ImageFormat::Jpeg,
                "{name}"
            );
        }
        let text = std::fs::read(format!("{IMAGES}/not-an-image.png")).unwrap();
        assert!(thumbnail(&text).is_none());
        assert!(detect_format(&text).is_none());
    }
}
