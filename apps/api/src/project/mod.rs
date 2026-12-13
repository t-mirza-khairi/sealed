//! Proyek dan Kontraknya. Freelancer bekerja lewat `/api/projects/*` dengan sesi login;
//! Klien hanya lewat `/api/p/{token}` (ADR-0004).

mod client;
pub(crate) mod defaults;
pub(crate) mod freelancer;
pub(crate) mod link;
pub mod snapshot;

use axum::{
    extract::DefaultBodyLimit,
    http::StatusCode,
    routing::{get, post, put},
    Router,
};
use serde::{Deserialize, Serialize};
use sqlx::{types::Json, PgConnection};

use crate::{error::ApiError, AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route(
            "/api/projects",
            get(freelancer::list).post(freelancer::create),
        )
        .route("/api/projects/{id}", get(freelancer::get))
        .route("/api/projects/{id}/evidence", get(freelancer::evidence))
        .route(
            "/api/projects/{id}/evidence/verify",
            post(freelancer::verify_evidence),
        )
        .route(
            "/api/projects/{id}/contract",
            put(freelancer::update_contract),
        )
        .route("/api/projects/{id}/contract/send", post(freelancer::send))
        .route(
            "/api/projects/{id}/contract/withdraw",
            post(freelancer::withdraw),
        )
        .route(
            "/api/projects/{id}/milestones/{milestone_id}/files",
            post(crate::milestone::upload)
                .layer(DefaultBodyLimit::max(crate::milestone::MAX_UPLOAD)),
        )
        .route(
            "/api/projects/{id}/milestones/{milestone_id}/submit",
            post(crate::milestone::submit),
        )
        .route(
            "/api/projects/{id}/revision-rounds/{round_id}/confirm",
            post(freelancer::confirm_revision_round),
        )
        .route("/api/p/{token}", get(client::get))
        .route("/api/p/{token}/evidence", get(client::evidence))
        .route(
            "/api/p/{token}/evidence/verify",
            post(client::verify_evidence),
        )
        .route("/api/p/{token}/contract/approve", post(client::approve))
        .route(
            "/api/p/{token}/milestones/{milestone_id}/approve",
            post(client::approve_milestone),
        )
        .route(
            "/api/p/{token}/milestones/{milestone_id}/revision-rounds",
            post(client::create_revision_round),
        )
        .route(
            "/api/p/{token}/revision-rounds/{round_id}/respond",
            post(client::respond_revision_round),
        )
        .route(
            "/api/p/{token}/milestones/{milestone_id}/payments",
            post(client::create_payment),
        )
        .route(
            "/api/p/{token}/payments/{payment_id}/simulate",
            post(client::simulate_payment),
        )
        .route(
            "/api/p/{token}/payments/{payment_id}/qr",
            get(client::payment_qr),
        )
        .route(
            "/api/p/{token}/files/{file_id}/download",
            post(client::download_file),
        )
}

/// 8 butir scope Kontrak (dokumen desain bagian 8).
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Scope {
    pub deliverable: String,
    pub initial_concepts: String,
    pub format: String,
    pub revision_quota: String,
    pub milestones_payment: String,
    pub deadline: String,
    pub exclusions: String,
    pub usage_rights: String,
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Milestone {
    pub title: String,
    pub percent: i32,
}

#[derive(Serialize)]
pub struct Contract {
    /// `draft`, `sent`, atau `approved`.
    pub status: String,
    pub price: i64,
    pub scope: Scope,
    pub milestones: Vec<Milestone>,
    pub revision_quota: i32,
    pub extra_revision_price: i64,
    pub approved_name: Option<String>,
    pub approved_at: Option<String>,
}

#[derive(Serialize)]
pub struct Project {
    pub id: i64,
    pub name: String,
    pub category: String,
    pub client_name: String,
    pub client_whatsapp: Option<String>,
    pub remaining_revision_quota: i32,
    pub contract: Contract,
}

struct ProjectRow {
    id: i64,
    name: String,
    category: String,
    client_name: String,
    client_whatsapp: Option<String>,
    contract_status: String,
    price: i64,
    scope: Json<Scope>,
    revision_quota: i32,
    extra_revision_price: i64,
    contract_approved_name: Option<String>,
    contract_approved_at: Option<String>,
}

pub(crate) async fn load(conn: &mut PgConnection, id: i64) -> Result<Project, ApiError> {
    let r = sqlx::query_as!(
        ProjectRow,
        r#"SELECT id, name, category, client_name, client_whatsapp, contract_status, price,
                  scope AS "scope: Json<Scope>",
                  revision_quota, extra_revision_price, contract_approved_name,
                  to_char(contract_approved_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
                    AS contract_approved_at
           FROM projects WHERE id = $1"#,
        id,
    )
    .fetch_one(&mut *conn)
    .await?;
    let milestones = sqlx::query_as!(
        Milestone,
        "SELECT title, percent FROM milestones WHERE project_id = $1 ORDER BY position",
        id,
    )
    .fetch_all(&mut *conn)
    .await?;
    let used_quota: i64 = sqlx::query_scalar!(
        r#"SELECT count(*) AS "count!" FROM revision_rounds WHERE project_id = $1 AND used_quota = true"#,
        id,
    )
    .fetch_one(&mut *conn)
    .await?;
    Ok(Project {
        id: r.id,
        name: r.name,
        category: r.category,
        client_name: r.client_name,
        client_whatsapp: r.client_whatsapp,
        remaining_revision_quota: crate::revision::remaining_quota(r.revision_quota, used_quota),
        contract: Contract {
            status: r.contract_status,
            price: r.price,
            scope: r.scope.0,
            milestones,
            revision_quota: r.revision_quota,
            extra_revision_price: r.extra_revision_price,
            approved_name: r.contract_approved_name,
            approved_at: r.contract_approved_at,
        },
    })
}

pub(crate) const MAX_PRICE: i64 = 1_000_000_000_000;

pub(crate) fn is_valid_price(price: i64) -> bool {
    (1..=MAX_PRICE).contains(&price)
}

pub(crate) fn trim_required(v: &str, max: usize) -> Option<String> {
    let v = v.trim();
    (!v.is_empty() && v.chars().count() <= max).then(|| v.to_owned())
}

/// Teks wajib: dipangkas, tidak kosong, paling banyak `max` karakter.
pub(crate) fn required(v: &str, max: usize, msg: &'static str) -> Result<String, ApiError> {
    trim_required(v, max).ok_or(ApiError(StatusCode::BAD_REQUEST, msg))
}

fn check_price(price: i64) -> Result<(), ApiError> {
    if !is_valid_price(price) {
        return Err(ApiError(
            StatusCode::BAD_REQUEST,
            "Harga harus lebih dari Rp0.",
        ));
    }
    Ok(())
}
