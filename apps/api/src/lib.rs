pub use revision::recover_awaiting_revision_rounds;

pub mod auth;
pub mod brief;
pub mod brief_image;
pub mod category;
pub mod demo;
pub mod error;
pub mod evidence;
pub mod llm;
pub mod milestone;
pub mod payment;
pub mod profile;
pub mod project;
pub mod revision;
pub mod token;
pub mod watermark;

use std::{sync::Arc, time::Duration};

use aws_sdk_s3::config::{timeout::TimeoutConfig, Credentials, Region};
use axum::{extract::State, http::StatusCode, routing::get, Json, Router};
use serde_json::{json, Value};
use sqlx::{postgres::PgPoolOptions, PgPool};

use crate::{
    auth::google::GoogleOAuthClient,
    llm::LlmClient,
    payment::{PaymentGateway, PaymentMode},
};

pub struct Config {
    pub database_url: String,
    pub s3_endpoint: String,
    /// Host S3 yang dibuka browser; presigned URL ditandatangani dengan host ini (SigV4 mengikat host).
    pub s3_public_endpoint: String,
    pub s3_access_key_id: String,
    pub s3_secret_access_key: String,
    pub s3_bucket: String,
    /// Kunci ChaCha20-Poly1305 untuk token link proyek yang disimpan terenkripsi.
    pub link_token_key: [u8; 32],
    pub payment_mode: PaymentMode,
    pub midtrans_server_key: String,
    pub google_redirect_uri: Option<String>,
}

impl Config {
    pub fn from_env() -> anyhow::Result<Self> {
        let var = |k: &str| std::env::var(k).map_err(|_| anyhow::anyhow!("env {k} belum diisi"));
        Ok(Self {
            database_url: var("DATABASE_URL")?,
            s3_endpoint: var("S3_ENDPOINT")?,
            s3_public_endpoint: var("S3_PUBLIC_ENDPOINT").or_else(|_| var("S3_ENDPOINT"))?,
            s3_access_key_id: var("S3_ACCESS_KEY_ID")?,
            s3_secret_access_key: var("S3_SECRET_ACCESS_KEY")?,
            s3_bucket: var("S3_BUCKET")?,
            link_token_key: {
                use base64ct::{Base64, Encoding};
                let mut key = [0u8; 32];
                match Base64::decode(var("LINK_TOKEN_KEY")?, &mut key) {
                    Ok(k) if k.len() == 32 => key,
                    _ => anyhow::bail!("LINK_TOKEN_KEY harus 32 byte dalam base64"),
                }
            },
            payment_mode: PaymentMode::parse(
                &std::env::var("PAYMENT_MODE").unwrap_or_default(),
            )?,
            midtrans_server_key: std::env::var("MIDTRANS_SERVER_KEY")
                .unwrap_or_default()
                .trim()
                .to_owned(),
            google_redirect_uri: ["GOOGLE_REDIRECT_URI", "GOOGLE_REDIRECT_URL"]
                .into_iter()
                .find_map(|k| {
                    std::env::var(k)
                        .ok()
                        .map(|s| s.trim().to_owned())
                        .filter(|s| !s.is_empty())
                }),
        })
    }
}

/// Muat `.env` lalu `.env.example` dari root repo; yang pertama menang, env proses menang atas keduanya.
pub fn load_env() {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../..");
    dotenvy::from_filename(format!("{root}/.env")).ok();
    dotenvy::from_filename(format!("{root}/.env.example")).ok();
}

/// Sambung ke Postgres dan jalankan migrasi.
pub async fn connect_db(cfg: &Config) -> anyhow::Result<PgPool> {
    let db = PgPoolOptions::new()
        .acquire_timeout(Duration::from_secs(3))
        .connect(&cfg.database_url)
        .await?;
    sqlx::migrate!("./migrations").run(&db).await?;
    Ok(db)
}

/// Client S3 untuk Garage: path-style dan region `garage` (ADR-0002). `endpoint` adalah
/// `cfg.s3_endpoint` untuk dipakai API, atau `cfg.s3_public_endpoint` untuk membuat presigned URL.
pub fn s3_client(cfg: &Config, endpoint: &str) -> aws_sdk_s3::Client {
    let conf = aws_sdk_s3::Config::builder()
        .endpoint_url(endpoint)
        .region(Region::new("garage"))
        .force_path_style(true)
        .credentials_provider(Credentials::new(
            &cfg.s3_access_key_id,
            &cfg.s3_secret_access_key,
            None,
            None,
            "env",
        ))
        .timeout_config(
            TimeoutConfig::builder()
                .operation_timeout(Duration::from_secs(3))
                .build(),
        )
        .build();
    aws_sdk_s3::Client::from_conf(conf)
}

#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub s3: aws_sdk_s3::Client,
    /// Hanya untuk presign; tidak pernah dipakai mengirim request.
    pub s3_public: aws_sdk_s3::Client,
    pub bucket: String,
    pub link_token_key: [u8; 32],
    pub llm: Arc<dyn LlmClient>,
    pub llm_timeout: Duration,
    pub payment: Arc<dyn PaymentGateway>,
    pub payment_mode: PaymentMode,
    pub midtrans_server_key: String,
    pub google_oauth: Option<Arc<dyn GoogleOAuthClient>>,
    pub google_redirect_uri: Option<String>,
}

pub fn router(state: AppState) -> Router {
    Router::new()
        .route("/api/health", get(health))
        .merge(auth::router())
        .merge(brief::router())
        .merge(brief_image::router())
        .merge(category::router())
        .merge(demo::router())
        .merge(profile::router())
        .merge(project::router())
        .merge(payment::router())
        .with_state(state)
}

async fn health(State(s): State<AppState>) -> (StatusCode, Json<Value>) {
    let pg = sqlx::query!("SELECT 1 AS one").fetch_one(&s.db).await.is_ok();
    let garage = s.s3.head_bucket().bucket(&s.bucket).send().await.is_ok();
    let status_text = |ok| if ok { "ok" } else { "gagal" };
    let code = if pg && garage {
        StatusCode::OK
    } else {
        StatusCode::SERVICE_UNAVAILABLE
    };
    (
        code,
        Json(json!({ "postgres": status_text(pg), "garage": status_text(garage) })),
    )
}
