//! Paket Bukti: rantai hash peristiwa per proyek di `evidence_logs`.
//! Semua peristiwa ditulis lewat `append` di dalam transaksi aksi yang memicunya.

use serde_json::Value;
use sha2::{Digest, Sha256};
use sqlx::{PgConnection, Postgres, Transaction};

pub const CONTRACT_APPROVED: &str = "contract_approved";
pub const FILE_UPLOADED: &str = "file_uploaded";
pub const REVISION_ROUND_SENT: &str = "revision_round_sent";

/// `created_at` sebagai teks yang ikut di-hash; verifikasi rantai memakai format yang sama.
pub const CREATED_AT_TEXT: &str = r#"'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'"#;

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
    sqlx::query("SELECT 1 FROM projects WHERE id = $1 FOR UPDATE")
        .bind(project_id)
        .execute(&mut *conn)
        .await?;
    let prev: Option<Vec<u8>> = sqlx::query_scalar(
        "SELECT hash FROM evidence_logs WHERE project_id = $1 ORDER BY id DESC LIMIT 1",
    )
    .bind(project_id)
    .fetch_optional(&mut *conn)
    .await?;
    let created_at: String = sqlx::query_scalar(&format!(
        "SELECT to_char(now() AT TIME ZONE 'UTC', {CREATED_AT_TEXT})"
    ))
    .fetch_one(&mut *conn)
    .await?;
    let payload_json = payload.to_string();
    let hash = hash(
        prev.as_deref().unwrap_or_default(),
        kind,
        &payload_json,
        &created_at,
    );
    sqlx::query(
        "INSERT INTO evidence_logs (project_id, kind, payload, created_at, prev_hash, hash)
         VALUES ($1, $2, $3, $4::timestamptz, $5, $6)",
    )
    .bind(project_id)
    .bind(kind)
    .bind(&payload_json)
    .bind(&created_at)
    .bind(prev)
    .bind(hash)
    .execute(&mut *conn)
    .await?;
    Ok(())
}
