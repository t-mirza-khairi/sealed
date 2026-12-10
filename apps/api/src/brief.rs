//! Posting Brief dan pemeriksaan Brief AI (dokumen desain bagian 7 langkah 1-2 dan bagian 11).

use std::{borrow::Cow, fmt::Write as _};

use axum::{
    extract::State,
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::types::Json as SqlxJson;

use crate::{
    auth::CurrentUser,
    error::{ApiError, JsonBody},
    project::{is_valid_price, trim_required},
    AppState,
};

const MAX_AI_CALLS_PER_BRIEF: i32 = 5;

const GHOSTWRITING_PHRASES: &[&str] = &[
    "skripsi",
    "tugas kuliah",
    "tugas sekolah",
    "tugas akhir",
    "makalah",
    "karya ilmiah",
    "tesis",
    "disertasi",
    "soal ujian",
    "ujian online",
    "uts",
    "uas",
    "pr sekolah",
    "push rank",
    "boost rank",
    "akun game",
    "joki",
    "followers",
    "follower",
    "subscriber",
];

fn normalize_words(text: &str) -> String {
    let mut out = String::with_capacity(text.len() + 2);
    out.push(' ');
    let mut prev_space = true;
    for ch in text.chars() {
        if ch.is_alphanumeric() {
            for lc in ch.to_lowercase() {
                out.push(lc);
            }
            prev_space = false;
        } else if !prev_space {
            out.push(' ');
            prev_space = true;
        }
    }
    if !prev_space {
        out.push(' ');
    }
    out
}

fn detect_ghostwriting_keyword(fields: &ValidatedFields) -> Option<&'static str> {
    let haystack = normalize_words(&format!(
        "{} {} {}",
        fields.title, fields.description, fields.city
    ));
    GHOSTWRITING_PHRASES.iter().copied().find(|phrase| {
        let needle = format!(" {phrase} ");
        haystack.contains(&needle)
    })
}

const VALID_MISSING_ITEMS: &[&str] = &[
    "final_deliverable",
    "initial_concepts",
    "format_and_size",
    "revision_quota",
    "milestones_and_payment",
    "deadline",
    "exclusions",
    "usage_rights",
];

pub fn router() -> Router<AppState> {
    Router::new().route("/api/briefs", get(list_briefs).post(post_brief))
}

struct BriefError(StatusCode, Cow<'static, str>);

impl From<ApiError> for BriefError {
    fn from(err: ApiError) -> Self {
        Self(err.0, Cow::Borrowed(err.1))
    }
}

impl From<sqlx::Error> for BriefError {
    fn from(err: sqlx::Error) -> Self {
        Self::from(ApiError::from(err))
    }
}

impl IntoResponse for BriefError {
    fn into_response(self) -> Response {
        (self.0, Json(json!({ "message": self.1 }))).into_response()
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct PostBriefBody {
    brief_id: Option<i64>,
    category: String,
    title: String,
    description: String,
    budget: i64,
    deadline: String,
    city: String,
    #[serde(default)]
    confirm: bool,
}

#[derive(Serialize)]
struct BriefView {
    id: i64,
    category: String,
    title: String,
    description: String,
    budget: i64,
    deadline: String,
    city: String,
    status: String,
    missing_items: Vec<String>,
    fallback: bool,
    client_name: String,
}

#[derive(Serialize)]
struct BriefListItem {
    id: i64,
    category: String,
    title: String,
    description: String,
    budget: i64,
    deadline: String,
    city: String,
    status: String,
    missing_items: Vec<String>,
    client_name: String,
    offer_count: i64,
    created_at: String,
}

struct BriefListRow {
    id: i64,
    category: String,
    title: String,
    description: String,
    budget: i64,
    deadline: String,
    city: String,
    status: String,
    missing_items: SqlxJson<Vec<String>>,
    client_name: String,
    created_at: String,
}

#[derive(Deserialize)]
struct AiBriefOutput {
    is_ghostwriting: bool,
    ghostwriting_reason: Option<String>,
    missing_items: Vec<String>,
}

struct ValidatedFields {
    category: String,
    title: String,
    description: String,
    budget: i64,
    deadline: String,
    city: String,
}

struct DraftRow {
    id: i64,
    client_id: i64,
    status: String,
    missing_items: SqlxJson<Vec<String>>,
    ai_calls_used: i32,
    last_check_hash: Option<String>,
    last_check_fallback: bool,
}

fn category_label(category: &str) -> Option<&'static str> {
    match category {
        "graphic_design" => Some("Desain grafis"),
        "illustration" => Some("Ilustrasi"),
        "product_photo_editing" => Some("Edit foto produk"),
        _ => None,
    }
}

fn is_valid_date(raw: &str) -> bool {
    let bytes = raw.as_bytes();
    if bytes.len() != 10 || bytes[4] != b'-' || bytes[7] != b'-' {
        return false;
    }
    let Ok(year) = raw[0..4].parse::<i32>() else {
        return false;
    };
    let Ok(month) = raw[5..7].parse::<u32>() else {
        return false;
    };
    let Ok(day) = raw[8..10].parse::<u32>() else {
        return false;
    };
    if !(1900..=2100).contains(&year) || !(1..=12).contains(&month) || day == 0 {
        return false;
    }
    let leap = (year % 4 == 0 && year % 100 != 0) || (year % 400 == 0);
    let max_day = match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if leap => 29,
        2 => 28,
        _ => return false,
    };
    day <= max_day
}

fn validate_fields(body: PostBriefBody) -> Result<ValidatedFields, ApiError> {
    let bad = |msg| ApiError(StatusCode::BAD_REQUEST, msg);
    if category_label(&body.category).is_none() {
        return Err(bad(
            "Kategori Brief harus Desain grafis, Ilustrasi, atau Edit foto produk.",
        ));
    }
    let title = trim_required(&body.title, 150)
        .ok_or_else(|| bad("Judul Brief wajib diisi (maksimal 150 karakter)."))?;
    let description = trim_required(&body.description, 5000)
        .ok_or_else(|| bad("Deskripsi Brief wajib diisi (maksimal 5000 karakter)."))?;
    if !is_valid_price(body.budget) {
        return Err(bad("Anggaran Brief harus lebih dari Rp0."));
    }
    let deadline = body.deadline.trim().to_owned();
    if !is_valid_date(&deadline) {
        return Err(bad(
            "Tenggat Brief harus berupa tanggal valid berformat YYYY-MM-DD.",
        ));
    }
    let city = trim_required(&body.city, 100)
        .ok_or_else(|| bad("Kota wajib diisi (maksimal 100 karakter)."))?;
    Ok(ValidatedFields {
        category: body.category,
        title,
        description,
        budget: body.budget,
        deadline,
        city,
    })
}

fn hash_fields(fields: &ValidatedFields) -> String {
    let mut h = Sha256::new();
    for part in [
        fields.category.as_str(),
        fields.title.as_str(),
        fields.description.as_str(),
        &fields.budget.to_string(),
        fields.deadline.as_str(),
        fields.city.as_str(),
    ] {
        h.update(part.as_bytes());
        h.update([0u8]);
    }
    let digest = h.finalize();
    let mut hex = String::with_capacity(digest.len() * 2);
    for b in digest {
        let _ = write!(hex, "{b:02x}");
    }
    hex
}

pub fn build_brief_check_prompt(input: &Value) -> String {
    format!(
        "Kamu adalah pemeriksa Brief untuk platform kreatif Sealed.\n\
         Tugasmu memeriksa apakah Brief terindikasi permintaan joki dan memetakan isi Brief ke 8 butir Kontrak berikut:\n\
         - final_deliverable (hasil akhir yang diharapkan)\n\
         - initial_concepts (jumlah konsep awal)\n\
         - format_and_size (format file dan ukuran)\n\
         - revision_quota (kuota revisi)\n\
         - milestones_and_payment (pembagian milestone dan pembayaran)\n\
         - deadline (tenggat waktu)\n\
         - exclusions (hal yang tidak termasuk)\n\
         - usage_rights (hak penggunaan)\n\n\
         Aturan keluaran:\n\
         - Kembalikan HANYA JSON valid berbentuk {{\"is_ghostwriting\": boolean, \"ghostwriting_reason\": string | null, \"missing_items\": string[]}}.\n\
         - Jika Brief meminta joki (skripsi, tugas kuliah/sekolah, makalah, karya ilmiah, soal ujian, push rank/akun game, beli followers/likes, atau pengerjaan tugas akademik/curang atas nama orang lain), isi \"is_ghostwriting\": true dan \"ghostwriting_reason\" berisi alasan singkat dalam bahasa Indonesia, serta \"missing_items\": [].\n\
         - Jika bukan joki, isi \"is_ghostwriting\": false, \"ghostwriting_reason\": null, dan \"missing_items\" berisi kunci butir yang belum disebut di Brief (hanya dari 8 kunci di atas).\n\n\
         Data Brief:\n{}",
        serde_json::to_string_pretty(input).unwrap_or_default()
    )
}

fn parse_ai_output(raw: &str) -> Option<AiBriefOutput> {
    let parsed: AiBriefOutput = serde_json::from_str(raw.trim()).ok()?;
    let mut seen = Vec::new();
    for item in parsed.missing_items {
        if !VALID_MISSING_ITEMS.contains(&item.as_str()) {
            return None;
        }
        if !seen.contains(&item) {
            seen.push(item);
        }
    }
    if parsed.is_ghostwriting {
        let reason = parsed
            .ghostwriting_reason
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())?
            .to_owned();
        return Some(AiBriefOutput {
            is_ghostwriting: true,
            ghostwriting_reason: Some(reason),
            missing_items: Vec::new(),
        });
    }
    if parsed.ghostwriting_reason.is_some() {
        return None;
    }
    Some(AiBriefOutput {
        is_ghostwriting: false,
        ghostwriting_reason: None,
        missing_items: seen,
    })
}

/// Pengecekan sederhana butir scope yang belum disebut saat AI tidak tersedia atau kuota habis.
fn fallback_missing_items(fields: &ValidatedFields) -> Vec<String> {
    let text = normalize_words(&format!("{} {}", fields.title, fields.description));
    let has_any = |needles: &[&str]| {
        needles
            .iter()
            .any(|n| text.contains(&format!(" {n} ")))
    };
    let checks: &[(&str, &[&str])] = &[
        (
            "final_deliverable",
            &["final", "hasil akhir", "deliverable", "logo", "ilustrasi", "foto"],
        ),
        (
            "initial_concepts",
            &["konsep", "sketsa", "pilihan", "opsi", "alternatif"],
        ),
        (
            "format_and_size",
            &["format", "ukuran", "resolusi", "png", "jpg", "jpeg", "svg", "pdf", "px", "dpi"],
        ),
        ("revision_quota", &["revisi", "putaran"]),
        (
            "milestones_and_payment",
            &["milestone", "tahap", "termin", "dp", "pembayaran"],
        ),
        ("exclusions", &["tidak termasuk", "kecuali", "di luar"]),
        (
            "usage_rights",
            &["hak pakai", "hak guna", "komersial", "hak cipta", "lisensi"],
        ),
    ];
    let mut missing = Vec::new();
    for (key, needles) in checks {
        if !has_any(needles) {
            missing.push((*key).to_owned());
        }
    }
    missing
}

async fn post_brief(
    user: CurrentUser,
    State(s): State<AppState>,
    JsonBody(body): JsonBody<PostBriefBody>,
) -> Result<Response, BriefError> {
    if user.role != "client" {
        return Err(ApiError(
            StatusCode::FORBIDDEN,
            "Hanya Klien yang dapat memposting Brief.",
        )
        .into());
    }
    let brief_id = body.brief_id;
    let confirm = body.confirm;
    let fields = validate_fields(body)?;
    if let Some(matched) = detect_ghostwriting_keyword(&fields) {
        return Err(BriefError(
            StatusCode::BAD_REQUEST,
            Cow::Owned(format!(
                "Brief ditolak karena mengandung kata joki ({matched})."
            )),
        ));
    }

    let existing = match brief_id {
        Some(id) => {
            let row = sqlx::query_as!(
                DraftRow,
                r#"SELECT id, client_id, status,
                          missing_items AS "missing_items: SqlxJson<Vec<String>>",
                          ai_calls_used, last_check_hash, last_check_fallback
                   FROM briefs WHERE id = $1"#,
                id,
            )
            .fetch_optional(&s.db)
            .await?;
            let Some(row) = row.filter(|r| r.client_id == user.id) else {
                return Err(ApiError(StatusCode::NOT_FOUND, "Brief tidak ditemukan.").into());
            };
            if row.status != "draft" {
                return Err(ApiError(
                    StatusCode::CONFLICT,
                    "Brief sudah diposting dan tidak bisa diubah dari alur posting.",
                )
                .into());
            }
            Some(row)
        }
        None => None,
    };

    let payload_hash = hash_fields(&fields);
    let can_reuse_check = confirm
        && existing
            .as_ref()
            .and_then(|r| r.last_check_hash.as_deref())
            == Some(payload_hash.as_str());

    let (missing_items, fallback, new_ai_calls) = if can_reuse_check {
        let row = existing.as_ref().unwrap();
        (row.missing_items.0.clone(), row.last_check_fallback, row.ai_calls_used)
    } else {
        let current_calls = existing.as_ref().map_or(0, |r| r.ai_calls_used);
        if current_calls >= MAX_AI_CALLS_PER_BRIEF {
            (fallback_missing_items(&fields), true, current_calls)
        } else {
            let cat_label = category_label(&fields.category).unwrap_or("Desain grafis");
            let prompt_input = json!({
                "category": cat_label,
                "title": fields.title,
                "description": fields.description,
                "budget": fields.budget,
                "deadline": fields.deadline,
                "city": fields.city,
            });
            let prompt = build_brief_check_prompt(&prompt_input);
            let next_calls = current_calls + 1;
            let ai_raw = tokio::time::timeout(s.llm_timeout, s.llm.complete(&prompt))
                .await
                .ok()
                .and_then(Result::ok);
            match ai_raw.as_deref().and_then(parse_ai_output) {
                Some(out) if out.is_ghostwriting => {
                    if let Some(ref row) = existing {
                        sqlx::query!(
                            "UPDATE briefs SET ai_calls_used = $2, last_check_hash = NULL, updated_at = now() WHERE id = $1",
                            row.id,
                            next_calls,
                        )
                        .execute(&s.db)
                        .await?;
                    }
                    let reason = out
                        .ghostwriting_reason
                        .unwrap_or_else(|| "Brief terindikasi permintaan joki.".into());
                    return Err(BriefError(StatusCode::BAD_REQUEST, Cow::Owned(reason)));
                }
                Some(out) => (out.missing_items, false, next_calls),
                None => (fallback_missing_items(&fields), true, next_calls),
            }
        }
    };

    let publish = confirm || missing_items.is_empty();
    let status = if publish { "open" } else { "draft" };
    let http_status = if publish {
        StatusCode::CREATED
    } else {
        StatusCode::OK
    };

    let client_name: String =
        sqlx::query_scalar!("SELECT full_name FROM users WHERE id = $1", user.id)
            .fetch_one(&s.db)
            .await?;

    let missing_json = SqlxJson(missing_items.clone());
    let id = match existing {
        Some(row) => {
            sqlx::query!(
                "UPDATE briefs
                 SET category = $2, title = $3, description = $4, budget = $5,
                     deadline = $6, city = $7, status = $8, missing_items = $9,
                     ai_calls_used = $10, last_check_hash = $11, last_check_fallback = $12,
                     updated_at = now()
                 WHERE id = $1",
                row.id,
                &fields.category,
                &fields.title,
                &fields.description,
                fields.budget,
                &fields.deadline,
                &fields.city,
                status,
                missing_json as SqlxJson<Vec<String>>,
                new_ai_calls,
                &payload_hash,
                fallback,
            )
            .execute(&s.db)
            .await?;
            row.id
        }
        None => {
            sqlx::query_scalar!(
                "INSERT INTO briefs (client_id, category, title, description, budget, deadline, city, status, missing_items, ai_calls_used, last_check_hash, last_check_fallback)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
                 RETURNING id",
                user.id,
                &fields.category,
                &fields.title,
                &fields.description,
                fields.budget,
                &fields.deadline,
                &fields.city,
                status,
                missing_json as SqlxJson<Vec<String>>,
                new_ai_calls,
                &payload_hash,
                fallback,
            )
            .fetch_one(&s.db)
            .await?
        }
    };

    Ok((
        http_status,
        Json(BriefView {
            id,
            category: fields.category,
            title: fields.title,
            description: fields.description,
            budget: fields.budget,
            deadline: fields.deadline,
            city: fields.city,
            status: status.into(),
            missing_items,
            fallback,
            client_name,
        }),
    )
        .into_response())
}

async fn list_briefs(
    user: CurrentUser,
    State(s): State<AppState>,
) -> Result<Json<Vec<BriefListItem>>, ApiError> {
    let rows = if user.role == "client" {
        sqlx::query_as!(
            BriefListRow,
            r#"SELECT b.id, b.category, b.title, b.description, b.budget, b.deadline, b.city, b.status,
                      b.missing_items AS "missing_items: SqlxJson<Vec<String>>",
                      u.full_name AS client_name,
                      to_char(b.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "created_at!"
               FROM briefs b
               JOIN users u ON u.id = b.client_id
               WHERE b.client_id = $1 AND b.status IN ('open', 'closed') AND b.is_demo = false
               ORDER BY b.created_at DESC, b.id DESC"#,
            user.id,
        )
        .fetch_all(&s.db)
        .await?
    } else {
        sqlx::query_as!(
            BriefListRow,
            r#"SELECT b.id, b.category, b.title, b.description, b.budget, b.deadline, b.city, b.status,
                      b.missing_items AS "missing_items: SqlxJson<Vec<String>>",
                      u.full_name AS client_name,
                      to_char(b.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "created_at!"
               FROM briefs b
               JOIN users u ON u.id = b.client_id
               WHERE b.status = 'open' AND b.is_demo = false
               ORDER BY b.created_at DESC, b.id DESC"#,
        )
        .fetch_all(&s.db)
        .await?
    };

    let items = rows
        .into_iter()
        .map(|r| BriefListItem {
            id: r.id,
            category: r.category,
            title: r.title,
            description: r.description,
            budget: r.budget,
            deadline: r.deadline,
            city: r.city,
            status: r.status,
            missing_items: r.missing_items.0,
            client_name: r.client_name,
            offer_count: 0,
            created_at: r.created_at,
        })
        .collect();

    Ok(Json(items))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn prompt_uses_indonesian_and_embeds_brief_input() {
        let input: Value =
            serde_json::from_str(include_str!("../fixtures/llm/brief-check/input-coffee-logo.json"))
                .unwrap();
        let prompt = build_brief_check_prompt(&input);
        assert!(prompt.contains("pemeriksa Brief"));
        assert!(prompt.contains("is_ghostwriting"));
        assert!(prompt.contains("Logo untuk kedai Kopi Senja"));
        assert!(prompt.contains("Malang"));
    }

    #[test]
    fn parse_ai_output_accepts_fixtures_and_rejects_invalid_shapes() {
        let missing = parse_ai_output(include_str!(
            "../fixtures/llm/brief-check/response-missing-items.json"
        ))
        .expect("fixture missing-items harus valid");
        assert!(!missing.is_ghostwriting);
        assert_eq!(missing.missing_items.len(), 4);

        let ghost = parse_ai_output(include_str!(
            "../fixtures/llm/brief-check/response-ghostwriting.json"
        ))
        .expect("fixture ghostwriting harus valid");
        assert!(ghost.is_ghostwriting);
        assert!(ghost.ghostwriting_reason.is_some());

        for bad in [
            include_str!("../fixtures/llm/brief-check/response-not-json.txt"),
            r#"{"is_ghostwriting": true, "ghostwriting_reason": "   ", "missing_items": []}"#,
            r#"{"is_ghostwriting": false, "ghostwriting_reason": "ada alasan", "missing_items": []}"#,
            r#"{"is_ghostwriting": false, "ghostwriting_reason": null, "missing_items": ["unknown_key"]}"#,
        ] {
            assert!(parse_ai_output(bad).is_none(), "harus ditolak: {bad}");
        }
    }
}
