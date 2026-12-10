//! Paket Bukti: rantai hash peristiwa per proyek di `evidence_logs`.
//! Semua peristiwa ditulis lewat `append` di dalam transaksi aksi yang memicunya.

use serde_json::Value;
use sha2::{Digest, Sha256};
use sqlx::{PgConnection, Postgres, Transaction};

pub const CONTRACT_APPROVED: &str = "contract_approved";
pub const FILE_UPLOADED: &str = "file_uploaded";
pub const REVISION_ROUND_SENT: &str = "revision_round_sent";
pub const REVISION_LABELS_CONFIRMED: &str = "revision_labels_confirmed";
pub const ADDENDUM_RESPONDED: &str = "addendum_responded";
pub const INVOICE_PAID: &str = "invoice_paid";

/// `sha256(prev_hash || kind || payload_json || created_at)`; peristiwa pertama memakai prev_hash kosong.
pub fn hash(prev_hash: &[u8], kind: &str, payload_json: &str, created_at: &str) -> Vec<u8> {
    let mut h = Sha256::new();
    h.update(prev_hash);
    h.update(kind);
    h.update(payload_json);
    h.update(created_at);
    h.finalize().to_vec()
}

/// Tambahkan satu peristiwa ke ujung rantai proyek. Butuh transaksi agar kunci baris proyek
/// bertahan sampai peristiwa tersimpan.
pub async fn append(
    tx: &mut Transaction<'_, Postgres>,
    project_id: i64,
    kind: &str,
    payload: &Value,
) -> Result<(), sqlx::Error> {
    let conn: &mut PgConnection = tx;
    // Kunci baris proyek agar dua peristiwa serentak tidak menyambung ke prev_hash yang sama.
    sqlx::query!("SELECT 1 AS one FROM projects WHERE id = $1 FOR UPDATE", project_id)
        .fetch_one(&mut *conn)
        .await?;
    let prev: Option<Vec<u8>> = sqlx::query_scalar!(
        "SELECT hash FROM evidence_logs WHERE project_id = $1 ORDER BY id DESC LIMIT 1",
        project_id,
    )
    .fetch_optional(&mut *conn)
    .await?;
    let created_at: String = sqlx::query_scalar!(
        r#"SELECT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "created_at!""#,
    )
    .fetch_one(&mut *conn)
    .await?;
    let payload_json = payload.to_string();
    let hash = hash(
        prev.as_deref().unwrap_or_default(),
        kind,
        &payload_json,
        &created_at,
    );
    sqlx::query!(
        "INSERT INTO evidence_logs (project_id, kind, payload, created_at, prev_hash, hash)
         VALUES ($1, $2, $3, $4::text::timestamptz, $5, $6)",
        project_id,
        kind,
        &payload_json,
        &created_at,
        prev.as_deref(),
        &hash,
    )
    .execute(&mut *conn)
    .await?;
    Ok(())
}
