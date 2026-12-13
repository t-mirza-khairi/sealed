//! Penjaga Scope: klasifikasi AI untuk Paket Revisi di latar belakang (ADR-0003)
//! dengan batas panggilan per proyek dan jalur cadangan otomatis.

use std::{collections::HashMap, sync::Arc, time::Duration};

use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::{PgConnection, PgPool, Postgres, Transaction};

use crate::{llm::LlmClient, project::load};

const FALLBACK_AI_NOTE: &str = "AI tidak tersedia, silakan beri label manual";
const MAX_AI_CALLS_PER_PROJECT: i32 = 20;

#[derive(Serialize)]
struct PromptAddendumItem {
    kind: &'static str,
    description: String,
    amount: i64,
}

#[derive(Serialize)]
struct PromptAddendum {
    total_amount: i64,
    items: Vec<PromptAddendumItem>,
}

struct ScopePromptItem {
    id: i64,
    kind: String,
    comment: String,
}

#[derive(Deserialize)]
struct AiOutput {
    requests: Vec<AiItemOutput>,
}

#[derive(Deserialize)]
struct AiItemOutput {
    id: String,
    label: String,
    reason: String,
    suggested_price: Option<i64>,
}

struct ValidatedAiItem {
    id: i64,
    label: String,
    reason: String,
    suggested_price: Option<i64>,
}

fn parse_ai_output(raw: &str, items: &[ScopePromptItem], expected_ids: &[String]) -> Option<Vec<ValidatedAiItem>> {
    let parsed: AiOutput = serde_json::from_str(raw.trim()).ok()?;
    if parsed.requests.len() != expected_ids.len() {
        return None;
    }
    let mut by_id = HashMap::with_capacity(parsed.requests.len());
    for item in parsed.requests {
        if by_id.insert(item.id.clone(), item).is_some() {
            return None;
        }
    }
    let mut out = Vec::with_capacity(expected_ids.len());
    for (db_item, id) in items.iter().zip(expected_ids.iter()) {
        let item = by_id.remove(id)?;
        let reason = item.reason.trim();
        if reason.is_empty() {
            return None;
        }
        match (item.label.as_str(), item.suggested_price) {
            ("in_scope", None) => {}
            ("out_of_scope", Some(price)) if price > 0 && price % 10_000 == 0 => {}
            _ => return None,
        }
        out.push(ValidatedAiItem {
            id: db_item.id,
            label: item.label,
            reason: reason.to_owned(),
            suggested_price: item.suggested_price,
        });
    }
    Some(out)
}

fn build_scope_guard_prompt(input: &serde_json::Value) -> String {
    format!(
        "Kamu adalah Penjaga Scope untuk proyek kreatif di Sealed.\n\
         Analisis setiap Permintaan Klien berdasarkan 8 butir Kontrak, harga Penawaran, dan sisa kuota.\n\
         Aturan:\n\
         - Kembalikan HANYA JSON valid berbentuk {{\"requests\": [{{\"id\": \"...\", \"label\": \"in_scope\" | \"out_of_scope\", \"reason\": \"...\", \"suggested_price\": integer | null}}]}}.\n\
         - Sertakan tepat satu entri per id Permintaan masukan dengan id yang sama persis.\n\
         - Gunakan \"in_scope\" jika perbaikan masih dalam hasil akhir yang disepakati, dengan suggested_price = null.\n\
         - Gunakan \"out_of_scope\" jika pekerjaan baru di luar kesepakatan, dengan suggested_price kelipatan 10000 rupiah (> 0).\n\
         - Tulis reason singkat sepenuhnya dalam bahasa Indonesia dan rujuk nama butir Kontrak berbahasa Indonesia (Hasil akhir, Konsep awal, Format file, Kuota Putaran, Pembagian Milestone, Tenggat pengerjaan, Tidak termasuk, Hak pakai). Jangan pakai istilah Inggris seperti \"Initial Concepts\", \"Revision Quota\", \"Exclusions\", \"Deliverable\", atau \"Usage Rights\".\n\n\
         Data proyek:\n{}",
        serde_json::to_string_pretty(input).unwrap_or_default()
    )
}

async fn load_prompt_addendums(
    db: &PgPool,
    project_id: i64,
) -> Result<Vec<PromptAddendum>, sqlx::Error> {
    let addendums = sqlx::query!(
        "SELECT round_id, total_amount, includes_extra_round, extra_round_price
         FROM addendums
         WHERE project_id = $1
         ORDER BY id",
        project_id,
    )
    .fetch_all(db)
    .await?;
    if addendums.is_empty() {
        return Ok(Vec::new());
    }
    let scope_items = sqlx::query!(
        "SELECT si.round_id, si.comment, si.final_price
         FROM scope_items si
         JOIN addendums a ON a.round_id = si.round_id
         WHERE a.project_id = $1 AND si.final_label = 'out_of_scope' AND si.status = 'approved'
         ORDER BY si.id",
        project_id,
    )
    .fetch_all(db)
    .await?;
    Ok(addendums
        .into_iter()
        .map(|a| {
            let mut items: Vec<PromptAddendumItem> = scope_items
                .iter()
                .filter(|si| si.round_id == a.round_id)
                .map(|si| PromptAddendumItem {
                    kind: "scope_item",
                    description: si.comment.clone(),
                    amount: si.final_price.unwrap_or(0),
                })
                .collect();
            if a.includes_extra_round {
                items.push(PromptAddendumItem {
                    kind: "extra_round",
                    description: "Putaran tambahan".into(),
                    amount: a.extra_round_price.unwrap_or(0),
                });
            }
            PromptAddendum {
                total_amount: a.total_amount,
                items,
            }
        })
        .collect())
}

async fn prepare_and_call_llm(
    db: &PgPool,
    llm: &dyn LlmClient,
    llm_timeout: Duration,
    project_id: i64,
    round_id: i64,
) -> Result<Option<Vec<ValidatedAiItem>>, String> {
    let mut conn = db.acquire().await.map_err(|e| format!("acquire db: {e}"))?;
    let project = load(&mut conn, project_id)
        .await
        .map_err(|e| format!("load project {project_id}: {}", e.1))?;
    drop(conn);

    let items = sqlx::query_as!(
        ScopePromptItem,
        "SELECT id, kind, comment FROM scope_items WHERE round_id = $1 ORDER BY id",
        round_id,
    )
    .fetch_all(db)
    .await
    .map_err(|e| format!("load scope_items: {e}"))?;
    if items.is_empty() {
        return Ok(None);
    }

    let addendums = load_prompt_addendums(db, project_id)
        .await
        .map_err(|e| format!("load addendums: {e}"))?;
    let expected_ids: Vec<String> = (1..=items.len()).map(|i| format!("p{i}")).collect();
    let req_json: Vec<_> = items
        .iter()
        .zip(expected_ids.iter())
        .map(|(item, pid)| {
            json!({
                "id": pid,
                "kind": item.kind,
                "comment": item.comment,
            })
        })
        .collect();
    let input = json!({
        "kontrak": {
            "1. Hasil akhir": project.contract.scope.deliverable,
            "2. Konsep awal": project.contract.scope.initial_concepts,
            "3. Format file": project.contract.scope.format,
            "4. Kuota Putaran": project.contract.scope.revision_quota,
            "5. Pembagian Milestone": project.contract.scope.milestones_payment,
            "6. Tenggat pengerjaan": project.contract.scope.deadline,
            "7. Tidak termasuk": project.contract.scope.exclusions,
            "8. Hak pakai": project.contract.scope.usage_rights,
        },
        "addendums": addendums,
        "offer_price": project.contract.price,
        "remaining_quota": project.remaining_revision_quota,
        "requests": req_json,
    });
    let prompt = build_scope_guard_prompt(&input);

    let claimed = sqlx::query!(
        "UPDATE projects SET ai_calls_used = ai_calls_used + 1
         WHERE id = $1 AND ai_calls_used < $2",
        project_id,
        MAX_AI_CALLS_PER_PROJECT,
    )
    .execute(db)
    .await
    .map_err(|e| format!("claim ai call: {e}"))?;

    if claimed.rows_affected() == 0 {
        return Ok(None);
    }

    let raw = match tokio::time::timeout(llm_timeout, llm.complete(&prompt)).await {
        Ok(Ok(raw)) => raw,
        _ => return Ok(None),
    };
    Ok(parse_ai_output(&raw, &items, &expected_ids))
}

/// Jalankan Penjaga Scope di latar belakang lewat `tokio::spawn` (ADR-0003).
/// Setiap kegagalan persiapan maupun LLM bermuara ke jalur cadangan agar status tidak macet.
pub async fn run(
    db: PgPool,
    llm: Arc<dyn LlmClient>,
    llm_timeout: Duration,
    project_id: i64,
    round_id: i64,
) {
    let ai_result =
        match prepare_and_call_llm(&db, llm.as_ref(), llm_timeout, project_id, round_id).await {
            Ok(res) => res,
            Err(err) => {
                eprintln!("Penjaga Scope gagal menyiapkan round {round_id}: {err}");
                None
            }
        };
    if let Err(e) = save_result(&db, round_id, ai_result).await {
        eprintln!("gagal menyimpan hasil Penjaga Scope round {round_id}: {e}");
    }
}

async fn save_result(
    db: &PgPool,
    round_id: i64,
    ai_result: Option<Vec<ValidatedAiItem>>,
) -> Result<(), sqlx::Error> {
    let mut tx = db.begin().await?;
    let status: Option<String> = sqlx::query_scalar!(
        "SELECT status FROM revision_rounds WHERE id = $1 FOR UPDATE",
        round_id,
    )
    .fetch_optional(&mut *tx)
    .await?;
    if status.as_deref() != Some("awaiting_label") {
        return Ok(());
    }
    match ai_result {
        Some(labels) => {
            for labeled in labels {
                sqlx::query!(
                    "UPDATE scope_items
                     SET ai_label = $2, ai_reason = $3, ai_suggested_price = $4
                     WHERE id = $1",
                    labeled.id,
                    &labeled.label,
                    &labeled.reason,
                    labeled.suggested_price,
                )
                .execute(&mut *tx)
                .await?;
            }
            sqlx::query!(
                "UPDATE revision_rounds
                 SET status = 'awaiting_freelancer', ai_note = NULL
                 WHERE id = $1",
                round_id,
            )
            .execute(&mut *tx)
            .await?;
        }
        None => {
            apply_fallback_tx(&mut tx, round_id).await?;
        }
    }
    tx.commit().await
}

async fn apply_fallback_tx(
    tx: &mut Transaction<'_, Postgres>,
    round_id: i64,
) -> Result<(), sqlx::Error> {
    let conn: &mut PgConnection = tx;
    sqlx::query!(
        "UPDATE scope_items
         SET ai_label = 'in_scope', ai_reason = NULL, ai_suggested_price = NULL
         WHERE round_id = $1",
        round_id,
    )
    .execute(&mut *conn)
    .await?;
    sqlx::query!(
        "UPDATE revision_rounds
         SET status = 'awaiting_freelancer', ai_note = $2
         WHERE id = $1 AND status = 'awaiting_label'",
        round_id,
        FALLBACK_AI_NOTE,
    )
    .execute(&mut *conn)
    .await?;
    Ok(())
}

/// Saat API start, semua Paket Revisi yang masih `awaiting_label` langsung diberi label cadangan (ADR-0003).
pub async fn recover_awaiting_revision_rounds(db: &PgPool) -> Result<(), sqlx::Error> {
    let mut tx = db.begin().await?;
    let pending: Vec<i64> = sqlx::query_scalar!(
        "SELECT id FROM revision_rounds WHERE status = 'awaiting_label' FOR UPDATE"
    )
    .fetch_all(&mut *tx)
    .await?;
    for round_id in pending {
        apply_fallback_tx(&mut tx, round_id).await?;
    }
    tx.commit().await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_items() -> (Vec<ScopePromptItem>, Vec<String>) {
        let items = vec![
            ScopePromptItem {
                id: 10,
                kind: "pin".into(),
                comment: "Gelapkan warna".into(),
            },
            ScopePromptItem {
                id: 11,
                kind: "note".into(),
                comment: "Tambah stiker".into(),
            },
        ];
        let ids = vec!["p1".into(), "p2".into()];
        (items, ids)
    }

    #[test]
    fn parse_ai_output_accepts_valid_json_and_maps_ids() {
        let (items, ids) = sample_items();
        let raw = r#"{
            "requests": [
                { "id": "p2", "label": "out_of_scope", "reason": "  Di luar exclusions. ", "suggested_price": 150000 },
                { "id": "p1", "label": "in_scope", "reason": "Sesuai deliverable.", "suggested_price": null }
            ]
        }"#;
        let parsed = parse_ai_output(raw, &items, &ids).expect("output valid harus diterima");
        assert_eq!(parsed.len(), 2);
        assert_eq!(parsed[0].id, 10);
        assert_eq!(parsed[0].label, "in_scope");
        assert_eq!(parsed[0].suggested_price, None);
        assert_eq!(parsed[1].id, 11);
        assert_eq!(parsed[1].label, "out_of_scope");
        assert_eq!(parsed[1].reason, "Di luar exclusions.");
        assert_eq!(parsed[1].suggested_price, Some(150_000));
    }

    #[test]
    fn parse_ai_output_rejects_invalid_variants() {
        let (items, ids) = sample_items();
        let cases = [
            "bukan json",
            // jumlah item kurang
            r#"{"requests":[{"id":"p1","label":"in_scope","reason":"ok","suggested_price":null}]}"#,
            // id duplikat
            r#"{"requests":[{"id":"p1","label":"in_scope","reason":"a","suggested_price":null},{"id":"p1","label":"in_scope","reason":"b","suggested_price":null}]}"#,
            // reason kosong
            r#"{"requests":[{"id":"p1","label":"in_scope","reason":"   ","suggested_price":null},{"id":"p2","label":"out_of_scope","reason":"ok","suggested_price":10000}]}"#,
            // in_scope tidak boleh punya harga
            r#"{"requests":[{"id":"p1","label":"in_scope","reason":"ok","suggested_price":10000},{"id":"p2","label":"out_of_scope","reason":"ok","suggested_price":10000}]}"#,
            // out_of_scope wajib kelipatan 10_000 > 0
            r#"{"requests":[{"id":"p1","label":"in_scope","reason":"ok","suggested_price":null},{"id":"p2","label":"out_of_scope","reason":"ok","suggested_price":15000}]}"#,
            r#"{"requests":[{"id":"p1","label":"in_scope","reason":"ok","suggested_price":null},{"id":"p2","label":"out_of_scope","reason":"ok","suggested_price":0}]}"#,
            r#"{"requests":[{"id":"p1","label":"in_scope","reason":"ok","suggested_price":null},{"id":"p2","label":"out_of_scope","reason":"ok","suggested_price":null}]}"#,
            // label tidak dikenal
            r#"{"requests":[{"id":"p1","label":"maybe","reason":"ok","suggested_price":null},{"id":"p2","label":"out_of_scope","reason":"ok","suggested_price":10000}]}"#,
        ];
        for raw in cases {
            assert!(
                parse_ai_output(raw, &items, &ids).is_none(),
                "kasus tidak valid harus ditolak: {raw}"
            );
        }
    }

    #[test]
    fn build_scope_guard_prompt_embeds_contract_and_requests() {
        let prompt = build_scope_guard_prompt(&json!({
            "kontrak": {
                "1. Hasil akhir": "Logo utama",
                "2. Konsep awal": "3 konsep",
                "7. Tidak termasuk": "Stiker kemasan",
            },
            "offer_price": 1_500_000,
            "requests": [{ "id": "p1", "comment": "Desain stiker" }]
        }));
        assert!(prompt.contains("Penjaga Scope"));
        assert!(prompt.contains("1500000"));
        assert!(prompt.contains("Desain stiker"));
        assert!(prompt.contains("1. Hasil akhir"));
        assert!(prompt.contains("2. Konsep awal"));
        assert!(prompt.contains("7. Tidak termasuk"));
        assert!(!prompt.contains("\"initial_concepts\""));
        assert!(!prompt.contains("\"revision_quota\""));
        assert!(!prompt.contains("\"exclusions\""));
    }
}
