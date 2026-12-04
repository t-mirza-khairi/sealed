//! Rute Freelancer: membuat proyek jalur pintas dan mengelola draft Kontrak.

use argon2::password_hash::rand_core::{OsRng, RngCore};
use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use base64ct::{Base64UrlUnpadded, Encoding};
use serde::Deserialize;
use serde_json::Value;

use super::{
    check_price, defaults, load, replace_milestones, required, token_hash, Milestone, Project,
    Scope, MAX_PRICE,
};
use crate::{auth::CurrentUser, error::ApiError, AppState};

#[derive(Deserialize)]
pub struct CreateBody {
    name: String,
    category: String,
    client_name: String,
    client_whatsapp: Option<String>,
    price: i64,
}

pub async fn create(
    State(s): State<AppState>,
    user: CurrentUser,
    Json(b): Json<CreateBody>,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    if user.role != "freelancer" {
        return Err(ApiError(
            StatusCode::FORBIDDEN,
            "Hanya Freelancer yang bisa membuat proyek.",
        ));
    }
    let name = required(&b.name, 200, "Nama proyek wajib diisi.")?;
    let client_name = required(&b.client_name, 200, "Nama Klien wajib diisi.")?;
    let whatsapp = match b.client_whatsapp.as_deref().map(str::trim) {
        None | Some("") => None,
        Some(w) => Some(required(w, 30, "No. WhatsApp terlalu panjang.")?),
    };
    check_price(b.price)?;
    let scope = defaults::scope(&b.category).ok_or(ApiError(
        StatusCode::BAD_REQUEST,
        "Kategori harus Desain grafis, Ilustrasi, atau Edit foto produk.",
    ))?;

    let mut bytes = [0u8; 32];
    OsRng.fill_bytes(&mut bytes);
    let token = Base64UrlUnpadded::encode_string(&bytes);

    let mut tx = s.db.begin().await?;
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO projects (freelancer_id, name, category, client_name, client_whatsapp,
                               client_token_hash, price, scope, revision_quota, extra_revision_price)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id",
    )
    .bind(user.id)
    .bind(&name)
    .bind(&b.category)
    .bind(&client_name)
    .bind(whatsapp)
    .bind(token_hash(&token))
    .bind(b.price)
    .bind(sqlx::types::Json(scope))
    .bind(defaults::REVISION_QUOTA)
    .bind(defaults::EXTRA_REVISION_PRICE)
    .fetch_one(&mut *tx)
    .await?;
    replace_milestones(&mut tx, id, &defaults::milestones()).await?;
    let project = load(&mut tx, id).await?;
    tx.commit().await?;

    let mut body = serde_json::to_value(project).map_err(|_| ApiError::internal())?;
    // Token mentah hanya keluar di sini; DB menyimpan hash-nya saja (ADR-0004).
    body["client_link"] = format!("/p/{token}").into();
    Ok((StatusCode::CREATED, Json(body)))
}

/// 404 bila proyek tidak ada atau bukan milik Freelancer ini.
async fn owned(s: &AppState, user: &CurrentUser, id: i64) -> Result<(), ApiError> {
    sqlx::query_scalar::<_, i64>("SELECT id FROM projects WHERE id = $1 AND freelancer_id = $2")
        .bind(id)
        .bind(user.id)
        .fetch_optional(&s.db)
        .await?
        .map(|_| ())
        .ok_or(ApiError(StatusCode::NOT_FOUND, "Proyek tidak ditemukan."))
}

pub async fn get(
    State(s): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
) -> Result<Json<Project>, ApiError> {
    owned(&s, &user, id).await?;
    Ok(Json(load(&mut *s.db.acquire().await?, id).await?))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ContractBody {
    price: i64,
    scope: Scope,
    milestones: Vec<Milestone>,
    revision_quota: i32,
    extra_revision_price: i64,
}

pub async fn update_contract(
    State(s): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
    Json(mut b): Json<ContractBody>,
) -> Result<Json<Project>, ApiError> {
    owned(&s, &user, id).await?;
    let bad = |msg| ApiError(StatusCode::BAD_REQUEST, msg);
    check_price(b.price)?;
    if !(0..=100).contains(&b.revision_quota) {
        return Err(bad("Kuota Putaran harus 0 sampai 100."));
    }
    if !(0..=MAX_PRICE).contains(&b.extra_revision_price) {
        return Err(bad("Harga Putaran tambahan tidak valid."));
    }
    let scope = &b.scope;
    for item in [
        &scope.deliverable,
        &scope.initial_concepts,
        &scope.format,
        &scope.revision_quota,
        &scope.milestones_payment,
        &scope.deadline,
        &scope.exclusions,
        &scope.usage_rights,
    ] {
        if item.chars().count() > 2000 {
            return Err(bad("Butir scope paling panjang 2000 karakter."));
        }
    }
    if !(1..=10).contains(&b.milestones.len()) {
        return Err(bad("Kontrak butuh 1 sampai 10 Milestone."));
    }
    for m in &mut b.milestones {
        m.title = required(&m.title, 200, "Nama Milestone wajib diisi.")?;
        if !(1..=100).contains(&m.percent) {
            return Err(bad("Persentase Milestone harus 1 sampai 100."));
        }
    }
    if b.milestones.iter().map(|m| m.percent).sum::<i32>() != 100 {
        return Err(bad("Total persentase Milestone harus 100%."));
    }

    let mut tx = s.db.begin().await?;
    let updated = sqlx::query(
        "UPDATE projects SET price = $2, scope = $3, revision_quota = $4, extra_revision_price = $5
         WHERE id = $1 AND contract_status = 'draft'",
    )
    .bind(id)
    .bind(b.price)
    .bind(sqlx::types::Json(&b.scope))
    .bind(b.revision_quota)
    .bind(b.extra_revision_price)
    .execute(&mut *tx)
    .await?;
    if updated.rows_affected() == 0 {
        return Err(ApiError(StatusCode::CONFLICT, "Kontrak hanya bisa disunting saat masih draft. Tarik kembali dulu bila belum disetujui Klien."));
    }
    replace_milestones(&mut tx, id, &b.milestones).await?;
    let project = load(&mut tx, id).await?;
    tx.commit().await?;
    Ok(Json(project))
}

/// "Kirim kontrak" dihitung sebagai persetujuan Freelancer; sejak itu Kontrak hanya bisa dibaca.
pub async fn send(
    State(s): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
) -> Result<Json<Project>, ApiError> {
    set_status(&s, &user, id, "draft", "sent", "Kontrak sudah dikirim.").await
}

/// "Tarik kembali": hanya sebelum Klien menyetujui.
pub async fn withdraw(
    State(s): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
) -> Result<Json<Project>, ApiError> {
    set_status(
        &s,
        &user,
        id,
        "sent",
        "draft",
        "Kontrak belum dikirim atau sudah disetujui Klien.",
    )
    .await
}

async fn set_status(
    s: &AppState,
    user: &CurrentUser,
    id: i64,
    from: &str,
    to: &str,
    conflict: &'static str,
) -> Result<Json<Project>, ApiError> {
    owned(s, user, id).await?;
    let updated = sqlx::query(
        "UPDATE projects SET contract_status = $3 WHERE id = $1 AND contract_status = $2",
    )
    .bind(id)
    .bind(from)
    .bind(to)
    .execute(&s.db)
    .await?;
    if updated.rows_affected() == 0 {
        return Err(ApiError(StatusCode::CONFLICT, conflict));
    }
    Ok(Json(load(&mut *s.db.acquire().await?, id).await?))
}
