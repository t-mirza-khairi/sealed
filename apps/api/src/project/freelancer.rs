//! Rute Freelancer: membuat proyek jalur pintas dan mengelola draft Kontrak.

use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use serde::{Deserialize, Serialize};
use sqlx::PgConnection;

use super::{
    check_price, defaults, is_valid_price, link, load, required,
    snapshot::{self, FreelancerProjectView},
    Milestone, Project, Scope,
};
use crate::{
    auth::CurrentUser,
    error::{ApiError, JsonBody},
    evidence::{self, EvidencePackage, EvidenceVerification},
    milestone,
    revision::{confirm_round, ConfirmRevisionRoundBody},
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
) -> Result<(StatusCode, Json<CreatedProjectView>), ApiError> {
    if user.role.as_deref() != Some("freelancer") {
        return Err(ApiError(
            StatusCode::FORBIDDEN,
            "Hanya Freelancer yang bisa membuat proyek.",
        ));
    }
    b.validate()?;
    crate::category::require_active(&s.db, &b.category).await?;
    let scope = defaults::scope(&s.db, &b.category)
        .await?
        .ok_or_else(ApiError::internal)?;

    let token = token::new();

    let mut tx = s.db.begin().await?;
    let id: i64 = sqlx::query_scalar!(
        "INSERT INTO projects (freelancer_id, name, category, client_name, client_whatsapp,
                               client_token_hash, client_token_encrypted, price, scope, revision_quota,
                               extra_revision_price)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id",
        user.id,
        &b.name,
        &b.category,
        &b.client_name,
        b.client_whatsapp.as_deref(),
        &token::hash(&token),
        &link::encrypt(&s.link_token_key, &token),
        b.price,
        sqlx::types::Json(scope) as _,
        defaults::REVISION_QUOTA,
        defaults::EXTRA_REVISION_PRICE,
    )
    .fetch_one(&mut *tx)
    .await?;
    milestone::replace(&mut tx, id, &defaults::milestones()).await?;
    let project = load(&mut tx, id).await?;
    tx.commit().await?;

    Ok((
        StatusCode::CREATED,
        Json(CreatedProjectView {
            project,
            client_link: format!("/p/{token}"),
        }),
    ))
}

#[derive(Serialize)]
pub struct CreatedProjectView {
    #[serde(flatten)]
    project: Project,
    client_link: String,
}

/// 404 bila proyek tidak ada atau bukan milik Freelancer ini.
async fn owned(
    conn: &mut PgConnection,
    user: &CurrentUser,
    id: i64,
    for_update: bool,
) -> Result<(), ApiError> {
    let found = if for_update {
        sqlx::query_scalar!(
            "SELECT id FROM projects WHERE id = $1 AND freelancer_id = $2 FOR UPDATE",
            id,
            user.id,
        )
        .fetch_optional(&mut *conn)
        .await?
    } else {
        sqlx::query_scalar!(
            "SELECT id FROM projects WHERE id = $1 AND freelancer_id = $2",
            id,
            user.id,
        )
        .fetch_optional(&mut *conn)
        .await?
    };
    found
        .map(|_| ())
        .ok_or(ApiError(StatusCode::NOT_FOUND, "Proyek tidak ditemukan."))
}

async fn detail(s: &AppState, id: i64) -> Result<Json<FreelancerProjectView>, ApiError> {
    Ok(Json(
        snapshot::freelancer_project(s, id, client_link(s, id).await?).await?,
    ))
}

/// Link `/p/{token}` proyek, didekripsi dari DB (ADR-0004).
pub(crate) async fn client_link(s: &AppState, id: i64) -> Result<String, ApiError> {
    let row = sqlx::query!(
        "SELECT client_token_hash, client_token_encrypted FROM projects WHERE id = $1",
        id,
    )
    .fetch_one(&s.db)
    .await?;
    let token = link::decrypt(
        &s.link_token_key,
        &row.client_token_encrypted,
        &row.client_token_hash,
    )
    .ok_or_else(|| {
        eprintln!("token link proyek {id} gagal didekripsi; LINK_TOKEN_KEY berubah?");
        ApiError::internal()
    })?;
    Ok(format!("/p/{token}"))
}

#[derive(Serialize)]
#[serde(untagged)]
pub enum ProjectListItem {
    Freelancer(FreelancerProjectView),
    Client {
        #[serde(flatten)]
        view: snapshot::ClientProjectView,
        client_link: String,
        freelancer_name: String,
    },
}

/// Dashboard: Freelancer melihat proyeknya; Klien melihat proyek yang Kontraknya sudah dikirim,
/// masing-masing dengan link `/p/{token}` sebagai satu-satunya jalur aksi Klien (ADR-0004).
pub async fn list(
    State(s): State<AppState>,
    user: CurrentUser,
) -> Result<Json<Vec<ProjectListItem>>, ApiError> {
    // shortcut: satu snapshot per proyek (N+1); cukup untuk puluhan proyek, ganti ke query gabungan bila lambat.
    let mut items = Vec::new();
    if user.role.as_deref() == Some("freelancer") {
        let ids = sqlx::query_scalar!(
            "SELECT id FROM projects WHERE freelancer_id = $1 ORDER BY id DESC",
            user.id,
        )
        .fetch_all(&s.db)
        .await?;
        for id in ids {
            items.push(ProjectListItem::Freelancer(detail(&s, id).await?.0));
        }
    } else {
        let rows = sqlx::query!(
            // Proyek Klien lahir dari Penawaran terpilih pada Brief-nya; jalur pintas tidak punya akun Klien.
            "SELECT p.id, u.full_name FROM projects p
             JOIN briefs b ON b.id = p.brief_id
             JOIN users u ON u.id = p.freelancer_id
             WHERE b.client_id = $1 AND p.contract_status <> 'draft' ORDER BY p.id DESC",
            user.id,
        )
        .fetch_all(&s.db)
        .await?;
        for r in rows {
            items.push(ProjectListItem::Client {
                view: snapshot::client_project(&s, r.id).await?,
                client_link: client_link(&s, r.id).await?,
                freelancer_name: r.full_name,
            });
        }
    }
    Ok(Json(items))
}

pub async fn get(
    State(s): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
) -> Result<Json<FreelancerProjectView>, ApiError> {
    owned(&mut *s.db.acquire().await?, &user, id, false).await?;
    detail(&s, id).await
}

pub async fn evidence(
    State(s): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
) -> Result<Json<EvidencePackage>, ApiError> {
    owned(&mut *s.db.acquire().await?, &user, id, false).await?;
    Ok(Json(evidence::load_package(&s.db, id).await?))
}

pub async fn verify_evidence(
    State(s): State<AppState>,
    user: CurrentUser,
    Path(id): Path<i64>,
) -> Result<Json<EvidenceVerification>, ApiError> {
    owned(&mut *s.db.acquire().await?, &user, id, false).await?;
    Ok(Json(evidence::verify(&s.db, id).await?))
}

/// Freelancer mengonfirmasi label final dan harga setiap Permintaan sebelum dikirim ke Klien.
pub async fn confirm_revision_round(
    State(s): State<AppState>,
    user: CurrentUser,
    Path((id, round_id)): Path<(i64, i64)>,
    JsonBody(b): JsonBody<ConfirmRevisionRoundBody>,
) -> Result<Json<FreelancerProjectView>, ApiError> {
    let validated = b.validate()?;
    let mut tx = s.db.begin().await?;
    // Tanpa FOR UPDATE agar confirm_round tetap mengunci berurutan milestones -> projects -> revision_rounds.
    owned(&mut tx, &user, id, false).await?;
    confirm_round(&mut tx, id, round_id, validated).await?;
    tx.commit().await?;
    detail(&s, id).await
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
        if !is_valid_price(self.extra_revision_price) {
            return Err(bad("Harga Putaran tambahan harus lebih dari Rp0."));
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
    b.validate()?;

    let mut tx = s.db.begin().await?;
    owned(&mut tx, &user, id, true).await?;
    let updated = sqlx::query!(
        "UPDATE projects SET price = $2, scope = $3, revision_quota = $4, extra_revision_price = $5
         WHERE id = $1 AND contract_status = 'draft'",
        id,
        b.price,
        sqlx::types::Json(&b.scope) as _,
        b.revision_quota,
        b.extra_revision_price,
    )
    .execute(&mut *tx)
    .await?;
    if updated.rows_affected() == 0 {
        return Err(ApiError(StatusCode::CONFLICT, "Kontrak hanya bisa disunting saat masih draft. Tarik kembali dulu bila belum disetujui Klien."));
    }
    milestone::replace(&mut tx, id, &b.milestones).await?;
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
    let mut tx = s.db.begin().await?;
    owned(&mut tx, user, id, true).await?;
    let updated = sqlx::query!(
        "UPDATE projects SET contract_status = $3 WHERE id = $1 AND contract_status = $2",
        id,
        from,
        to,
    )
    .execute(&mut *tx)
    .await?;
    if updated.rows_affected() == 0 {
        return Err(ApiError(StatusCode::CONFLICT, conflict));
    }
    let project = load(&mut tx, id).await?;
    tx.commit().await?;
    Ok(Json(project))
}
