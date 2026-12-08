use std::sync::Mutex;

use async_trait::async_trait;
use axum::{extract::State, http::StatusCode, routing::post, Json, Router};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha512};

use crate::{
    error::{ApiError, JsonBody},
    evidence, AppState,
};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PaymentMode {
    Sandbox,
    Production,
}

impl PaymentMode {
    pub fn parse(s: &str) -> anyhow::Result<Self> {
        match s.trim() {
            "" | "sandbox" => Ok(Self::Sandbox),
            "production" => Ok(Self::Production),
            other => anyhow::bail!("PAYMENT_MODE harus sandbox atau production, bukan {other}"),
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Sandbox => "sandbox",
            Self::Production => "production",
        }
    }

    pub fn is_sandbox(self) -> bool {
        self == Self::Sandbox
    }
}

/// QRIS yang dibuat gateway untuk satu Pembayaran.
#[derive(Clone, Debug, PartialEq)]
pub struct Qris {
    pub qr_url: String,
}

/// Gateway Pembayaran (Midtrans). Pelunasan tidak lewat trait ini: webhook dan
/// "Simulasikan bayar" memanggil satu fungsi pelunasan yang sama.
#[async_trait]
pub trait PaymentGateway: Send + Sync {
    async fn create_qris(&self, order_id: &str, gross_amount: i64) -> anyhow::Result<Qris>;
}

/// Fake untuk tes: mengembalikan QRIS yang diatur, atau gagal bila belum diatur.
#[derive(Default)]
pub struct FakePayment {
    result: Mutex<Option<Qris>>,
}

impl FakePayment {
    pub fn set(&self, result: Option<Qris>) {
        *self.result.lock().unwrap() = result;
    }
}

#[async_trait]
impl PaymentGateway for FakePayment {
    async fn create_qris(&self, _order_id: &str, _gross_amount: i64) -> anyhow::Result<Qris> {
        self.result
            .lock()
            .unwrap()
            .clone()
            .ok_or_else(|| anyhow::anyhow!("gateway Pembayaran gagal"))
    }
}

/// Implementasi `PaymentGateway` nyata lewat Midtrans Core API (`payment_type: qris`).
pub struct MidtransPayment {
    client: reqwest::Client,
    base_url: String,
    server_key: String,
}

impl MidtransPayment {
    pub fn new(base_url: impl Into<String>, server_key: impl Into<String>) -> Self {
        Self {
            client: reqwest::Client::new(),
            base_url: base_url.into().trim_end_matches('/').to_owned(),
            server_key: server_key.into(),
        }
    }

    pub fn from_config(cfg: &crate::Config) -> Option<Self> {
        let key = cfg.midtrans_server_key.trim();
        if key.is_empty() {
            return None;
        }
        let base_url = match cfg.payment_mode {
            PaymentMode::Sandbox => "https://api.sandbox.midtrans.com",
            PaymentMode::Production => "https://api.midtrans.com",
        };
        Some(Self::new(base_url, key))
    }
}

#[derive(Deserialize)]
struct MidtransChargeResponse {
    status_code: Option<String>,
    status_message: Option<String>,
    actions: Option<Vec<MidtransAction>>,
}

#[derive(Deserialize)]
struct MidtransAction {
    name: String,
    url: String,
}

#[async_trait]
impl PaymentGateway for MidtransPayment {
    async fn create_qris(&self, order_id: &str, gross_amount: i64) -> anyhow::Result<Qris> {
        let url = format!("{}/v2/charge", self.base_url);
        let res = self
            .client
            .post(url)
            .basic_auth(&self.server_key, Some(""))
            .header("Accept", "application/json")
            .json(&json!({
                "payment_type": "qris",
                "transaction_details": {
                    "order_id": order_id,
                    "gross_amount": gross_amount,
                }
            }))
            .send()
            .await?;

        if !res.status().is_success() {
            let status = res.status();
            let body = res.text().await.unwrap_or_default();
            anyhow::bail!("Midtrans API mengembalikan {status}: {body}");
        }

        let body: MidtransChargeResponse = res.json().await?;
        if let Some(code) = body.status_code.as_deref() {
            if !code.starts_with('2') {
                let msg = body.status_message.as_deref().unwrap_or("gagal");
                anyhow::bail!("Midtrans menolak charge ({code}): {msg}");
            }
        }
        let qr_url = body
            .actions
            .unwrap_or_default()
            .into_iter()
            .find(|a| a.name == "generate-qr-code" || a.name == "generate-qr-code-v2")
            .map(|a| a.url)
            .ok_or_else(|| anyhow::anyhow!("Respons Midtrans tidak menyertakan URL QRIS"))?;

        Ok(Qris { qr_url })
    }
}

pub fn router() -> Router<AppState> {
    Router::new().route("/api/payments/midtrans/webhook", post(midtrans_webhook))
}

#[derive(Deserialize)]
pub struct MidtransWebhookBody {
    pub order_id: String,
    pub status_code: String,
    pub gross_amount: String,
    pub signature_key: String,
    pub transaction_status: String,
    pub fraud_status: Option<String>,
}

pub fn verify_midtrans_signature(
    order_id: &str,
    status_code: &str,
    gross_amount: &str,
    server_key: &str,
    signature_key: &str,
) -> bool {
    if server_key.is_empty() {
        return false;
    }
    let mut h = Sha512::new();
    h.update(order_id.as_bytes());
    h.update(status_code.as_bytes());
    h.update(gross_amount.as_bytes());
    h.update(server_key.as_bytes());
    let expected: String = h.finalize().iter().map(|b| format!("{b:02x}")).collect();
    let actual = signature_key.trim().to_ascii_lowercase();
    let (a, b) = (expected.as_bytes(), actual.as_bytes());
    a.len() == b.len()
        && a.iter()
            .zip(b.iter())
            .fold(0u8, |acc, (x, y)| acc | (x ^ y))
            == 0
}

fn parse_midtrans_amount(raw: &str) -> Option<i64> {
    let s = raw.trim();
    let int_part = match s.split_once('.') {
        Some((whole, frac)) => {
            if frac.is_empty() || !frac.chars().all(|c| c == '0') {
                return None;
            }
            whole
        }
        None => s,
    };
    int_part.parse::<i64>().ok()
}

/// Satu-satunya fungsi pelunasan Tagihan (dipakai webhook Midtrans dan "Simulasikan bayar").
/// Mengembalikan `true` jika baru dilunasi, `false` jika sudah lunas (idempoten).
pub async fn settle_payment(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    payment_id: i64,
    source: &str,
) -> Result<bool, ApiError> {
    let row = sqlx::query!(
        "SELECT project_id, milestone_id, order_id, gross_amount, status
         FROM payments WHERE id = $1 FOR UPDATE",
        payment_id,
    )
    .fetch_one(&mut **tx)
    .await?;

    if row.status == "paid" {
        return Ok(false);
    }

    sqlx::query!(
        "UPDATE payments SET status = 'paid', paid_at = now() WHERE id = $1",
        payment_id,
    )
    .execute(&mut **tx)
    .await?;

    let invoice_ids: Vec<i64> = sqlx::query_scalar!(
        "UPDATE invoices
         SET status = 'paid'
         WHERE id IN (SELECT invoice_id FROM payment_invoices WHERE payment_id = $1)
           AND status = 'unpaid'
         RETURNING id",
        payment_id,
    )
    .fetch_all(&mut **tx)
    .await?;

    evidence::append(
        tx,
        row.project_id,
        evidence::INVOICE_PAID,
        &json!({
            "label": "Tagihan lunas",
            "payment_id": payment_id,
            "order_id": row.order_id,
            "milestone_id": row.milestone_id,
            "invoice_ids": invoice_ids,
            "amount": row.gross_amount,
            "source": source,
        }),
    )
    .await?;

    Ok(true)
}

async fn midtrans_webhook(
    State(s): State<AppState>,
    JsonBody(b): JsonBody<MidtransWebhookBody>,
) -> Result<Json<Value>, ApiError> {
    if !verify_midtrans_signature(
        &b.order_id,
        &b.status_code,
        &b.gross_amount,
        &s.midtrans_server_key,
        &b.signature_key,
    ) {
        return Err(ApiError(
            StatusCode::UNAUTHORIZED,
            "Signature notifikasi tidak valid.",
        ));
    }

    let payment = sqlx::query!(
        "SELECT id, gross_amount FROM payments WHERE order_id = $1",
        &b.order_id,
    )
    .fetch_optional(&s.db)
    .await?
    .ok_or(ApiError(
        StatusCode::NOT_FOUND,
        "Pembayaran tidak ditemukan.",
    ))?;

    if parse_midtrans_amount(&b.gross_amount) != Some(payment.gross_amount) {
        return Err(ApiError(
            StatusCode::BAD_REQUEST,
            "Nominal notifikasi tidak sesuai dengan Pembayaran.",
        ));
    }

    let is_settled = b.transaction_status == "settlement"
        || (b.transaction_status == "capture" && b.fraud_status.as_deref() != Some("challenge"));
    if is_settled {
        let mut tx = s.db.begin().await?;
        settle_payment(&mut tx, payment.id, "midtrans_webhook").await?;
        tx.commit().await?;
    }

    Ok(Json(json!({ "status": "ok" })))
}
