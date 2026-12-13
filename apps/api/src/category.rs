//! Kategori: daftar publik dan pembuatan oleh Klien (ADR 0008).

use axum::{extract::State, http::StatusCode, routing::get, Json, Router};
use serde::{Deserialize, Serialize};
use sqlx::PgExecutor;

use crate::{
    auth::CurrentUser,
    error::{ApiError, JsonBody},
    AppState,
};

pub fn router() -> Router<AppState> {
    Router::new().route("/api/categories", get(list).post(create))
}

#[derive(Serialize)]
pub struct CategoryView {
    slug: String,
    label: String,
}

#[derive(Deserialize)]
pub struct CreateCategoryBody {
    label: String,
}

/// Label Kategori aktif, atau `None` bila slug tidak ada atau sudah dinonaktifkan.
pub async fn active_label(
    db: impl PgExecutor<'_>,
    slug: &str,
) -> Result<Option<String>, sqlx::Error> {
    sqlx::query_scalar!(
        "SELECT label FROM categories WHERE slug = $1 AND is_active",
        slug
    )
    .fetch_optional(db)
    .await
}

/// 400 bila Kategori tidak bisa dipakai untuk data baru.
pub async fn require_active(db: impl PgExecutor<'_>, slug: &str) -> Result<String, ApiError> {
    active_label(db, slug).await?.ok_or(ApiError(
        StatusCode::BAD_REQUEST,
        "Kategori tidak dikenal atau sudah dinonaktifkan.",
    ))
}

async fn list(State(s): State<AppState>) -> Result<Json<Vec<CategoryView>>, ApiError> {
    let rows = sqlx::query_as!(
        CategoryView,
        "SELECT slug, label FROM categories WHERE is_active ORDER BY lower(label), slug"
    )
    .fetch_all(&s.db)
    .await?;
    Ok(Json(rows))
}

fn slugify(label: &str) -> String {
    let mut slug = String::new();
    // Slug dipakai di URL (`?category=`), jadi hanya huruf dan angka ASCII.
    for c in label.chars() {
        if c.is_ascii_alphanumeric() {
            slug.push(c.to_ascii_lowercase());
        } else if !slug.is_empty() && !slug.ends_with('_') {
            slug.push('_');
        }
    }
    let slug = slug.trim_end_matches('_');
    if slug.is_empty() {
        "kategori".to_owned()
    } else {
        slug.to_owned()
    }
}

// shortcut: belum ada batas jumlah Kategori per akun per hari; tambahkan bila spam muncul.
async fn create(
    State(s): State<AppState>,
    user: CurrentUser,
    JsonBody(b): JsonBody<CreateCategoryBody>,
) -> Result<(StatusCode, Json<CategoryView>), ApiError> {
    if user.role.as_deref() != Some("client") {
        return Err(ApiError(
            StatusCode::FORBIDDEN,
            "Hanya Klien yang dapat membuat Kategori.",
        ));
    }
    let label = b.label.split_whitespace().collect::<Vec<_>>().join(" ");
    if !(3..=40).contains(&label.chars().count()) {
        return Err(ApiError(
            StatusCode::BAD_REQUEST,
            "Nama Kategori harus 3–40 karakter.",
        ));
    }
    let normalized = label.to_lowercase();
    let base = slugify(&normalized);

    for n in 1..=100 {
        let slug = if n == 1 {
            base.clone()
        } else {
            format!("{base}_{n}")
        };
        let [deliverable, initial_concepts, format, exclusions] =
            crate::project::defaults::GENERIC_SCOPE;
        let inserted = sqlx::query_as!(
            CategoryView,
            "INSERT INTO categories (slug, label, normalized_label, deliverable, initial_concepts,
                                     format, exclusions, created_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             ON CONFLICT DO NOTHING
             RETURNING slug, label",
            &slug,
            &label,
            &normalized,
            deliverable,
            initial_concepts,
            format,
            exclusions,
            user.id,
        )
        .fetch_optional(&s.db)
        .await?;
        if let Some(c) = inserted {
            return Ok((StatusCode::CREATED, Json(c)));
        }
        // Bentrok: entah nama yang sama sudah ada, entah slug dipakai Kategori lain.
        let existing = sqlx::query!(
            "SELECT slug, label, is_active FROM categories WHERE normalized_label = $1",
            &normalized
        )
        .fetch_optional(&s.db)
        .await?;
        if let Some(e) = existing {
            if !e.is_active {
                return Err(ApiError(
                    StatusCode::CONFLICT,
                    "Kategori dengan nama ini sudah dinonaktifkan dan tidak bisa dipakai lagi.",
                ));
            }
            return Ok((
                StatusCode::OK,
                Json(CategoryView {
                    slug: e.slug,
                    label: e.label,
                }),
            ));
        }
    }
    Err(ApiError::internal())
}

#[cfg(test)]
mod tests {
    use super::slugify;

    #[test]
    fn slug_is_lowercase_with_single_underscores() {
        assert_eq!(slugify("desain web"), "desain_web");
        assert_eq!(slugify("ui/ux - web"), "ui_ux_web");
        assert_eq!(slugify("--3d--"), "3d");
        assert_eq!(slugify("!!!"), "kategori");
        assert_eq!(slugify("Café Art"), "caf_art");
    }
}
