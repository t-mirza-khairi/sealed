//! Rute Freelancer: membuat proyek jalur pintas dan mengelola draft Kontrak.

use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use serde::Deserialize;
use serde_json::Value;

use super::{
    check_price, defaults, link, load, milestone, replace_milestones, required, Milestone, Project,
    Scope, MAX_PRICE,
};
use crate::{
    auth::CurrentUser,
    error::{ApiError, JsonBody},
    token, AppState,
};

#[derive(Deserialize)]
pub struct CreateBody {
    name: String,
    category: String,
    client_name: String,
    client_whatsapp: Option<String>,
    price: i64,
}

impl CreateBody {
    fn validate(&mut self) -> Result<(), ApiError> {
        self.name = required(&self.name, 200, "Nama proyek wajib diisi.")?;
        self.client_name = required(&self.client_name, 200, "Nama Klien wajib diisi.")?;
        self.client_whatsapp = match self.client_whatsapp.as_deref().map(str::trim) {
            None | Some("") => None,
            Some(w) => Some(required(w, 30, "No. WhatsApp terlalu panjang.")?),
        };
        check_price(self.price)
    }
}

pub async fn create(
    State(s): State<AppState>,
    user: CurrentUser,
    JsonBody(mut b): JsonBody<CreateBody>,
) -> Result<(StatusCode, Json<Value>), ApiError> {
    if user.role != "freelancer" {
        return Err(ApiError(
            StatusCode::FORBIDDEN,
            "Hanya Freelancer yang bisa membuat proyek.",
        ));
    }
    b.validate()?;
    let scope = defaults::scope(&b.category).ok_or(ApiError(
        StatusCode::BAD_REQUEST,
        "Kategori harus Desain grafis, Ilustrasi, atau Edit foto produk.",
    ))?;

    let token = token::new();

    let mut tx = s.db.begin().await?;
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO projects (freelancer_id, name, category, client_name, client_whatsapp,
                               client_token_hash, client_token_encrypted, price, scope, revision_quota,
                               extra_revision_price)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id",
    )
    .bind(user.id)
    .bind(&b.name)
    .bind(&b.category)
    .bind(&b.client_name)
    .bind(&b.client_whatsapp)
    .bind(token::hash(&token))
    .bind(link::encrypt(&s.link_token_key, &token))
    .bind(b.price)
    .bind(sqlx::types::Json(scope))
    .bind(defaults::REVISION_QUOTA)
    .bind(defaults::EXTRA_REVISION_PRICE)
    .fetch_one(&mut *tx)
    .await?;
    replace_milestones(&mut tx, id, &defaults::milestones()).await?;
    let project = load(&mut tx, id).await?;
    tx.commit().await?;

    Ok((StatusCode::CREATED, with_link(project, &token)?))
}

/// Proyek untuk Freelancer, ditambah link Klien yang bisa ia kirim ulang.
fn with_link(project: Project, token: &str) -> Result<Json<Value>, ApiError> {
    let mut body = serde_json::to_value(project).map_err(|_| ApiError::internal())?;
    body["client_link"] = format!("/p/{token}").into();
    Ok(Json(body))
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
) -> Result<Json<Value>, ApiError> {
    owned(&s, &user, id).await?;
    let (hash, encrypted): (Vec<u8>, Vec<u8>) = sqlx::query_as(
        "SELECT client_token_hash, client_token_encrypted FROM projects WHERE id = $1",
    )
    .bind(id)
    .fetch_one(&s.db)
    .await?;
    let token = link::decrypt(&s.link_token_key, &encrypted, &hash).ok_or_else(|| {
        eprintln!("token link proyek {id} gagal didekripsi; LINK_TOKEN_KEY berubah?");
        ApiError::internal()
    })?;
    let Json(mut body) = with_link(load(&mut *s.db.acquire().await?, id).await?, &token)?;
    body["milestones"] = serde_json::json!(milestone::list_freelancer(&s, id).await?);
    Ok(Json(body))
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

impl ContractBody {
    fn validate(&mut self) -> Result<(), ApiError> {
        let bad = |msg| ApiError(StatusCode::BAD_REQUEST, msg);
        check_price(self.price)?;
        if !(0..=100).contains(&self.revision_quota) {
            return Err(bad("Kuota Putaran harus 0 sampai 100."));
        }
        if !(0..=MAX_PRICE).contains(&self.extra_revision_price) {
            return Err(bad("Harga Putaran tambahan tidak valid."));
        }
        let scope = &self.scope;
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
        if !(1..=10).contains(&self.milestones.len()) {
            return Err(bad("Kontrak butuh 1 sampai 10 Milestone."));
        }
        for m in &mut self.milestones {
            m.title = required(&m.title, 200, "Nama Milestone wajib diisi.")?;
            if !(1..=100).contains(&m.percent) {
                return Err(bad("Persentase Milestone harus 1 sampai 100."));
            }
        }
        if self.milestones.iter().map(|m| m.percent).sum::<i32>() != 100 {
            return Err(bad("Total persentase Milestone harus 100%."));
        }
        Ok(())
    }
}

pub async fn update_contract(
    State(s): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
    JsonBody(mut b): JsonBody<ContractBody>,
) -> Result<Json<Project>, ApiError> {
    owned(&s, &user, id).await?;
    b.validate()?;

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
