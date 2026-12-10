//! Paket Bukti: rantai hash peristiwa per proyek di `evidence_logs`.
//! Semua peristiwa ditulis lewat `append` di dalam transaksi aksi yang memicunya.

use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use sqlx::{PgConnection, PgPool, Postgres, Transaction};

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

#[derive(Serialize)]
pub struct EvidenceEvent {
    pub id: i64,
    pub kind: String,
    pub payload: Value,
    pub created_at: String,
    pub prev_hash: Option<String>,
    pub hash: String,
}

#[derive(Serialize)]
pub struct EvidencePackage {
    pub project_id: i64,
    pub project_name: String,
    pub category: String,
    pub client_name: String,
    pub contract_status: String,
    pub events: Vec<EvidenceEvent>,
}

fn hex_encode(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// Baca metadata ringkas proyek dan seluruh linimasa Paket Bukti berurutan berdasarkan `id`.
pub async fn load_package(db: &PgPool, project_id: i64) -> Result<EvidencePackage, sqlx::Error> {
    let project = sqlx::query!(
        "SELECT id, name, category, client_name, contract_status FROM projects WHERE id = $1",
        project_id,
    )
    .fetch_one(db)
    .await?;

    let rows = sqlx::query!(
        r#"SELECT id, kind, payload,
                  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "created_at!",
                  prev_hash, hash
           FROM evidence_logs
           WHERE project_id = $1
           ORDER BY id ASC"#,
        project_id,
    )
    .fetch_all(db)
    .await?;

    let events = rows
        .into_iter()
        .map(|r| EvidenceEvent {
            id: r.id,
            kind: r.kind,
            payload: serde_json::from_str(&r.payload).unwrap_or_else(|_| Value::String(r.payload)),
            created_at: r.created_at,
            prev_hash: r.prev_hash.as_deref().map(hex_encode),
            hash: hex_encode(&r.hash),
        })
        .collect();

    Ok(EvidencePackage {
        project_id: project.id,
        project_name: project.name,
        category: project.category,
        client_name: project.client_name,
        contract_status: project.contract_status,
        events,
    })
}

#[derive(Serialize)]
pub struct EvidenceVerification {
    pub valid: bool,
    pub total_events: usize,
    pub checked_events: usize,
    pub broken_event_id: Option<i64>,
    pub verified_at: String,
}

/// Hitung ulang seluruh rantai SHA-256 milik proyek di server dari baris pertama hingga terakhir.
pub async fn verify(db: &PgPool, project_id: i64) -> Result<EvidenceVerification, sqlx::Error> {
    let rows = sqlx::query!(
        r#"SELECT id, kind, payload,
                  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "created_at!",
                  prev_hash, hash
           FROM evidence_logs
           WHERE project_id = $1
           ORDER BY id ASC"#,
        project_id,
    )
    .fetch_all(db)
    .await?;

    let verified_at: String = sqlx::query_scalar!(
        r#"SELECT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "now!""#,
    )
    .fetch_one(db)
    .await?;

    let total_events = rows.len();
    let mut expected_prev: Option<&[u8]> = None;

    for (idx, row) in rows.iter().enumerate() {
        let prev_matches = row.prev_hash.as_deref() == expected_prev;
        let recomputed = hash(
            expected_prev.unwrap_or_default(),
            &row.kind,
            &row.payload,
            &row.created_at,
        );
        if !prev_matches || row.hash != recomputed {
            return Ok(EvidenceVerification {
                valid: false,
                total_events,
                checked_events: idx + 1,
                broken_event_id: Some(row.id),
                verified_at,
            });
        }
        expected_prev = Some(row.hash.as_slice());
    }

    Ok(EvidenceVerification {
        valid: true,
        total_events,
        checked_events: total_events,
        broken_event_id: None,
        verified_at,
    })
}
