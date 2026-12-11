//! Profil Freelancer: nama, kota, kategori, dan portofolio (dokumen desain bagian 6).
//! Disunting Freelancer lewat `/api/profile`; dibaca pengguna lain lewat `/api/freelancers/{id}`,
//! misalnya Klien yang menilai Penawaran.

use axum::{
    body::Bytes,
    extract::{rejection::BytesRejection, DefaultBodyLimit, Path, Query, State},
    http::StatusCode,
    routing::{delete, get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};

use crate::{
    auth::CurrentUser,
    error::{ApiError, JsonBody},
    milestone::{self, read_upload, UploadQuery},
    project::{
        required,
        snapshot::{presign, PREVIEW_TTL},
    },
    token, AppState,
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/profile", get(own).put(update))
        .route(
            "/api/profile/portfolio/images",
            post(upload_image).layer(DefaultBodyLimit::max(milestone::MAX_UPLOAD)),
        )
        .route("/api/profile/portfolio/links", post(add_link))
        .route("/api/profile/portfolio/{item_id}", delete(remove_item))
        .route("/api/freelancers/{id}", get(get_profile))
}

#[derive(Serialize)]
pub struct ProfileView {
    id: i64,
    full_name: String,
    /// Kosong bila Freelancer belum mengisi profil.
    city: Option<String>,
    category: Option<String>,
    portfolio: Vec<PortfolioItemView>,
}

#[derive(Serialize)]
pub struct PortfolioItemView {
    id: i64,
    /// `image` atau `link`.
    kind: String,
    /// Presigned URL gambar, atau link luar apa adanya.
    url: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct UpdateBody {
    full_name: String,
    city: String,
    category: String,
}

fn freelancer_only(user: &CurrentUser) -> Result<(), ApiError> {
    if user.role.as_deref() != Some("freelancer") {
        return Err(ApiError(
            StatusCode::FORBIDDEN,
            "Hanya Freelancer yang punya profil.",
        ));
    }
    Ok(())
}

pub async fn update(
    State(s): State<AppState>,
    user: CurrentUser,
    JsonBody(b): JsonBody<UpdateBody>,
) -> Result<Json<ProfileView>, ApiError> {
    freelancer_only(&user)?;
    let full_name = required(&b.full_name, 200, "Nama wajib diisi.")?;
    let city = required(&b.city, 100, "Kota wajib diisi.")?;
    if !matches!(
        b.category.as_str(),
        "graphic_design" | "illustration" | "product_photo_editing"
    ) {
        return Err(ApiError(
            StatusCode::BAD_REQUEST,
            "Kategori harus Desain grafis, Ilustrasi, atau Edit foto produk.",
        ));
    }

    let mut tx = s.db.begin().await?;
    sqlx::query!(
        "UPDATE users SET full_name = $1 WHERE id = $2",
        &full_name,
        user.id
    )
    .execute(&mut *tx)
    .await?;
    sqlx::query!(
        "INSERT INTO freelancer_profiles (user_id, city, category) VALUES ($1, $2, $3)
         ON CONFLICT (user_id) DO UPDATE SET city = $2, category = $3, updated_at = now()",
        user.id,
        &city,
        &b.category,
    )
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(Json(load(&s, user.id).await?))
}

pub async fn own(
    State(s): State<AppState>,
    user: CurrentUser,
) -> Result<Json<ProfileView>, ApiError> {
    freelancer_only(&user)?;
    Ok(Json(load(&s, user.id).await?))
}

pub async fn get_profile(
    State(s): State<AppState>,
    _user: CurrentUser,
    Path(id): Path<i64>,
) -> Result<Json<ProfileView>, ApiError> {
    Ok(Json(load(&s, id).await?))
}

async fn load(s: &AppState, id: i64) -> Result<ProfileView, ApiError> {
    let row = sqlx::query!(
        "SELECT u.full_name, p.city AS \"city?\", p.category AS \"category?\"
         FROM users u LEFT JOIN freelancer_profiles p ON p.user_id = u.id
         WHERE u.id = $1 AND u.role = 'freelancer'",
        id,
    )
    .fetch_optional(&s.db)
    .await?
    .ok_or(ApiError(
        StatusCode::NOT_FOUND,
        "Freelancer tidak ditemukan.",
    ))?;
    Ok(ProfileView {
        id,
        full_name: row.full_name,
        city: row.city,
        category: row.category,
        portfolio: portfolio(s, id).await?,
    })
}

async fn portfolio(s: &AppState, user_id: i64) -> Result<Vec<PortfolioItemView>, ApiError> {
    let rows = sqlx::query!(
        "SELECT id, kind, image_key, url FROM portfolio_items WHERE user_id = $1 ORDER BY id",
        user_id,
    )
    .fetch_all(&s.db)
    .await?;
    let mut items = Vec::with_capacity(rows.len());
    for r in rows {
        let url = match (r.image_key, r.url) {
            (Some(key), _) => presign(s, &key, PREVIEW_TTL, None).await?,
            (None, Some(url)) => url,
            (None, None) => unreachable!("CHECK portfolio_items menjamin salah satu terisi"),
        };
        items.push(PortfolioItemView {
            id: r.id,
            kind: r.kind,
            url,
        });
    }
    Ok(items)
}

/// Gambar portofolio melewati pemeriksaan yang sama dengan unggahan Milestone, tetapi hanya PNG/JPG.
pub async fn upload_image(
    State(s): State<AppState>,
    user: CurrentUser,
    Query(q): Query<UploadQuery>,
    body: Result<Bytes, BytesRejection>,
) -> Result<(StatusCode, Json<PortfolioItemView>), ApiError> {
    freelancer_only(&user)?;
    let (_, bytes, ext) = read_upload(&q.name, body)?;
    let content_type = match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        _ => {
            return Err(ApiError(
                StatusCode::UNSUPPORTED_MEDIA_TYPE,
                "Gambar portofolio harus PNG atau JPG.",
            ));
        }
    };
    let decoded = {
        let bytes = bytes.clone();
        tokio::task::spawn_blocking(move || image::load_from_memory(&bytes).is_ok())
            .await
            .map_err(|_| ApiError::internal())?
    };
    if !decoded {
        return Err(ApiError(
            StatusCode::BAD_REQUEST,
            "Isi file bukan gambar PNG atau JPG yang valid.",
        ));
    }
    let key = format!("portfolio/{}/{}.{ext}", user.id, token::new());
    milestone::put(&s, &key, bytes.to_vec(), Some(content_type)).await?;
    let id: i64 = sqlx::query_scalar!(
        "INSERT INTO portfolio_items (user_id, kind, image_key) VALUES ($1, 'image', $2) RETURNING id",
        user.id,
        &key,
    )
    .fetch_one(&s.db)
    .await?;
    Ok((
        StatusCode::CREATED,
        Json(PortfolioItemView {
            id,
            kind: "image".into(),
            url: presign(&s, &key, PREVIEW_TTL, None).await?,
        }),
    ))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct LinkBody {
    url: String,
}

pub async fn add_link(
    State(s): State<AppState>,
    user: CurrentUser,
    JsonBody(b): JsonBody<LinkBody>,
) -> Result<(StatusCode, Json<PortfolioItemView>), ApiError> {
    freelancer_only(&user)?;
    let url = required(&b.url, 500, "Link portofolio wajib diisi.")?;
    // Hanya http(s) agar link tidak bisa menjalankan skrip saat diklik Klien.
    if !(url.starts_with("https://") || url.starts_with("http://"))
        || url.contains(char::is_whitespace)
    {
        return Err(ApiError(
            StatusCode::BAD_REQUEST,
            "Link portofolio harus diawali https:// atau http://.",
        ));
    }
    let id: i64 = sqlx::query_scalar!(
        "INSERT INTO portfolio_items (user_id, kind, url) VALUES ($1, 'link', $2) RETURNING id",
        user.id,
        &url,
    )
    .fetch_one(&s.db)
    .await?;
    Ok((
        StatusCode::CREATED,
        Json(PortfolioItemView {
            id,
            kind: "link".into(),
            url,
        }),
    ))
}

pub async fn remove_item(
    State(s): State<AppState>,
    user: CurrentUser,
    Path(item_id): Path<i64>,
) -> Result<StatusCode, ApiError> {
    freelancer_only(&user)?;
    // shortcut: objek gambar di bucket tidak ikut dihapus; tambahkan pembersihan bila bucket membengkak.
    let deleted = sqlx::query!(
        "DELETE FROM portfolio_items WHERE id = $1 AND user_id = $2",
        item_id,
        user.id,
    )
    .execute(&s.db)
    .await?
    .rows_affected();
    if deleted == 0 {
        return Err(ApiError(
            StatusCode::NOT_FOUND,
            "Butir portofolio tidak ditemukan.",
        ));
    }
    Ok(StatusCode::NO_CONTENT)
}
