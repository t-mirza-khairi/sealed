use std::sync::Mutex;

use async_trait::async_trait;
use axum::{extract::State, http::StatusCode, routing::post, Json, Router};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha512};

use sqlx::{PgConnection, Postgres, Transaction};

use crate::{
    error::{ApiError, JsonBody},
    evidence, project, token, AppState,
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

pub fn verify_midtrans_signature(b: &MidtransWebhookBody, server_key: &str) -> bool {
    if server_key.is_empty() {
        return false;
    }
    let mut h = Sha512::new();
    h.update(b.order_id.as_bytes());
    h.update(b.status_code.as_bytes());
    h.update(b.gross_amount.as_bytes());
    h.update(server_key.as_bytes());
    let expected: String = h.finalize().iter().map(|b| format!("{b:02x}")).collect();
    let actual = b.signature_key.trim().to_ascii_lowercase();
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

/// Terbitkan satu Tagihan Milestone dengan pembulatan kumulatif ke bawah agar total semua Tagihan
/// Milestone tepat sama dengan harga Kontrak. Pemanggil wajib mengunci baris Milestone (`FOR UPDATE`)
/// lebih dulu karena `invoices` sengaja tanpa UNIQUE (milestone_id).
pub async fn issue_milestone_invoice(
    conn: &mut PgConnection,
    project_id: i64,
    milestone_id: i64,
) -> Result<(), sqlx::Error> {
    sqlx::query!(
        "WITH c AS (
             SELECT m.id,
                    p.price * sum(m.percent) OVER w / 100
                      - p.price * (sum(m.percent) OVER w - m.percent) / 100 AS amount
             FROM milestones m JOIN projects p ON p.id = m.project_id
             WHERE m.project_id = $2
             WINDOW w AS (ORDER BY m.position))
         INSERT INTO invoices (milestone_id, amount) SELECT id, amount FROM c WHERE id = $1",
        milestone_id,
        project_id,
    )
    .execute(&mut *conn)
    .await?;
    Ok(())
}

/// Terbitkan satu Tagihan untuk Addendum yang disetujui Klien pada Milestone yang sama.
pub async fn issue_addendum_invoice(
    conn: &mut PgConnection,
    milestone_id: i64,
    addendum_id: i64,
    amount: i64,
) -> Result<i64, sqlx::Error> {
    sqlx::query_scalar!(
        "INSERT INTO invoices (milestone_id, addendum_id, amount)
         VALUES ($1, $2, $3) RETURNING id",
        milestone_id,
        addendum_id,
        amount,
    )
    .fetch_one(&mut *conn)
    .await
}

struct PayableInvoice {
    id: i64,
    amount: i64,
}

async fn payable_invoices(
    conn: &mut PgConnection,
    milestone_id: i64,
    only_ids: Option<&[i64]>,
) -> Result<Vec<PayableInvoice>, sqlx::Error> {
    sqlx::query_as!(
        PayableInvoice,
        "SELECT i.id, i.amount
         FROM invoices i
         WHERE i.milestone_id = $1
           AND ($2::bigint[] IS NULL OR i.id = ANY($2))
           AND i.status = 'unpaid'
           AND NOT EXISTS (
               SELECT 1 FROM payment_invoices pi
               JOIN payments p ON p.id = pi.payment_id
               WHERE pi.invoice_id = i.id AND p.status = 'pending'
           )
         ORDER BY i.id",
        milestone_id,
        only_ids,
    )
    .fetch_all(&mut *conn)
    .await
}

/// Hasil pembuatan QRIS untuk satu Milestone: `true` bila QR baru dibuat, `false` bila seluruh
/// Tagihan `unpaid` sudah terikat ke QR `pending` yang aktif.
pub async fn create_for_milestone(
    s: &AppState,
    project_id: i64,
    milestone_id: i64,
) -> Result<bool, ApiError> {
    project::milestone::ensure_exists(&mut *s.db.acquire().await?, project_id, milestone_id)
        .await?;

    let candidate_invoices =
        payable_invoices(&mut *s.db.acquire().await?, milestone_id, None).await?;

    if candidate_invoices.is_empty() {
        let has_pending: bool = sqlx::query_scalar!(
            r#"SELECT EXISTS (
                   SELECT 1 FROM payments WHERE milestone_id = $1 AND status = 'pending'
               ) AS "exists!""#,
            milestone_id,
        )
        .fetch_one(&s.db)
        .await?;
        if has_pending {
            return Ok(false);
        }
        return Err(ApiError(
            StatusCode::CONFLICT,
            "Tidak ada Tagihan yang perlu dibayar untuk Milestone ini.",
        ));
    }

    let gross_amount: i64 = candidate_invoices.iter().map(|i| i.amount).sum();
    if gross_amount <= 0 {
        return Err(ApiError(
            StatusCode::CONFLICT,
            "Nominal Tagihan tidak valid untuk Pembayaran QRIS.",
        ));
    }

    let candidate_ids: Vec<i64> = candidate_invoices.iter().map(|i| i.id).collect();
    let suffix: String = token::new().chars().take(12).collect();
    let order_id = format!("sealed-{milestone_id}-{suffix}");
    let qris = s
        .payment
        .create_qris(&order_id, gross_amount)
        .await
        .map_err(|e| {
            eprintln!("create_qris {order_id}: {e}");
            ApiError(
                StatusCode::BAD_GATEWAY,
                "Gagal membuat QRIS Pembayaran, coba lagi.",
            )
        })?;

    let mut tx = s.db.begin().await?;
    project::milestone::lock(&mut tx, project_id, milestone_id).await?;

    let still_payable = payable_invoices(&mut tx, milestone_id, Some(&candidate_ids)).await?;

    if still_payable.is_empty() {
        tx.rollback().await?;
        return Ok(false);
    }
    let locked_amount: i64 = still_payable.iter().map(|i| i.amount).sum();
    if locked_amount != gross_amount {
        return Err(ApiError(
            StatusCode::CONFLICT,
            "Status Tagihan berubah saat membuat QRIS, silakan coba lagi.",
        ));
    }

    let payment_id: i64 = sqlx::query_scalar!(
        "INSERT INTO payments (project_id, milestone_id, order_id, gross_amount, qr_url)
         VALUES ($1, $2, $3, $4, $5) RETURNING id",
        project_id,
        milestone_id,
        &order_id,
        gross_amount,
        &qris.qr_url,
    )
    .fetch_one(&mut *tx)
    .await?;
    for inv in still_payable {
        sqlx::query!(
            "INSERT INTO payment_invoices (payment_id, invoice_id) VALUES ($1, $2)",
            payment_id,
            inv.id,
        )
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;

    Ok(true)
}

/// "Simulasikan bayar" khusus `PAYMENT_MODE=sandbox`; memanggil `settle_payment` yang sama dengan webhook.
pub async fn simulate_for_project(
    s: &AppState,
    project_id: i64,
    payment_id: i64,
) -> Result<(), ApiError> {
    if !s.payment_mode.is_sandbox() {
        return Err(ApiError(
            StatusCode::NOT_FOUND,
            "Simulasi Pembayaran hanya tersedia di mode sandbox.",
        ));
    }
    let mut tx = s.db.begin().await?;
    let owned: bool = sqlx::query_scalar!(
        r#"SELECT EXISTS (
               SELECT 1 FROM payments WHERE id = $1 AND project_id = $2
           ) AS "exists!""#,
        payment_id,
        project_id,
    )
    .fetch_one(&mut *tx)
    .await?;
    if !owned {
        return Err(ApiError(
            StatusCode::NOT_FOUND,
            "Pembayaran tidak ditemukan.",
        ));
    }
    settle_payment(&mut tx, payment_id, "simulate_pay").await?;
    tx.commit().await?;
    Ok(())
}

/// Satu-satunya fungsi pelunasan Tagihan (dipakai webhook Midtrans dan "Simulasikan bayar").
/// Mengembalikan `true` jika baru dilunasi, `false` jika sudah lunas (idempoten).
pub async fn settle_payment(
    tx: &mut Transaction<'_, Postgres>,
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
    if !verify_midtrans_signature(&b, &s.midtrans_server_key) {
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
        || (b.transaction_status == "capture"
            && matches!(b.fraud_status.as_deref(), None | Some("accept")));
    if is_settled {
        let mut tx = s.db.begin().await?;
        settle_payment(&mut tx, payment.id, "midtrans_webhook").await?;
        tx.commit().await?;
    }

    Ok(Json(json!({ "status": "ok" })))
}
