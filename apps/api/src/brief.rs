//! Posting Brief dan pemeriksaan Brief AI (dokumen desain bagian 7 langkah 1-2 dan bagian 11).

use std::{borrow::Cow, fmt::Write as _};

use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::types::Json as SqlxJson;

use crate::{
    auth::CurrentUser,
    brief_image::{self, BriefImageView, IMAGE_TTL},
    error::{ApiError, JsonBody},
    project::{self, is_valid_price, snapshot::presign, trim_required},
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
    Router::new()
        .route("/api/briefs", get(list_briefs).post(post_brief))
        .route(
            "/api/briefs/{id}",
            get(get_brief).patch(update_brief).delete(delete_brief),
        )
        .route("/api/briefs/{id}/offers", post(create_offer))
        .route(
            "/api/briefs/{id}/offers/{offer_id}/select",
            post(select_offer),
        )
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
    /// Id gambar referensi dari `POST /api/briefs/images`, urutan = urutan tampil. Tidak dikirim:
    /// gambar draft yang sudah ada dipertahankan; `[]` melepas semuanya.
    #[serde(default)]
    image_ids: Option<Vec<i64>>,
}

/// Isi baru Brief `open` untuk `PATCH /api/briefs/{id}`; semua isian wajib dikirim.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct UpdateBriefBody {
    category: String,
    title: String,
    description: String,
    budget: i64,
    deadline: String,
    city: String,
    /// Sama seperti posting: tidak dikirim = gambar dipertahankan, `[]` = lepas semuanya.
    #[serde(default)]
    image_ids: Option<Vec<i64>>,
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
    images: Vec<BriefImageView>,
}

#[derive(Deserialize)]
struct ListBriefsQuery {
    category: Option<String>,
    city: Option<String>,
    // String agar `page=abc` tetap dijawab dengan format error biasa, bukan rejection Axum.
    page: Option<String>,
}

const BRIEFS_PER_PAGE: i64 = 12;

#[derive(Serialize)]
struct BriefPage {
    items: Vec<BriefListItem>,
    total: i64,
    page: i64,
    per_page: i64,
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
    selected_offer_id: Option<i64>,
    project_id: Option<i64>,
    created_at: String,
    /// Presigned URL thumbnail gambar referensi pertama, atau `null` bila Brief tanpa gambar.
    thumbnail_url: Option<String>,
}

#[derive(Serialize)]
struct OfferView {
    id: i64,
    brief_id: i64,
    freelancer_id: i64,
    freelancer_name: String,
    price: i64,
    duration_days: i32,
    revision_quota: i32,
    extra_revision_price: i64,
    note: String,
    portfolio_url: String,
    created_at: String,
}

#[derive(Serialize)]
struct BriefDetailView {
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
    is_owner: bool,
    offer_count: i64,
    selected_offer_id: Option<i64>,
    project_id: Option<i64>,
    client_link: Option<String>,
    offers: Vec<OfferView>,
    my_offer: Option<OfferView>,
    created_at: String,
    images: Vec<BriefImageView>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct CreateOfferBody {
    price: i64,
    duration_days: i32,
    revision_quota: i32,
    extra_revision_price: i64,
    note: String,
    portfolio_url: String,
}

struct ValidatedOffer {
    price: i64,
    duration_days: i32,
    revision_quota: i32,
    extra_revision_price: i64,
    note: String,
    portfolio_url: String,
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
    offer_count: i64,
    selected_offer_id: Option<i64>,
    project_id: Option<i64>,
    created_at: String,
    thumbnail_key: Option<String>,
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
         - revision_quota (kuota Putaran)\n\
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
/// `deadline` sudah terisi wajib di form Brief, sehingga tidak ditandai kosong pada mode cadangan.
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

/// Validasi isian Brief, Kategori aktif, lalu filter kata joki tanpa AI.
async fn screen_fields(
    s: &AppState,
    body: PostBriefBody,
) -> Result<(ValidatedFields, String), BriefError> {
    let fields = validate_fields(body)?;
    let category_label = crate::category::require_active(&s.db, &fields.category).await?;
    if let Some(matched) = detect_ghostwriting_keyword(&fields) {
        return Err(BriefError(
            StatusCode::BAD_REQUEST,
            Cow::Owned(format!(
                "Brief ditolak karena mengandung kata joki ({matched})."
            )),
        ));
    }
    Ok((fields, category_label))
}

/// Pemeriksaan Brief (AI dengan jalur cadangan) untuk posting dan ubah. Mengembalikan
/// `(missing_items, fallback, ai_calls_used baru)`. Hasil pemeriksaan sebelumnya dipakai ulang
/// bila `reuse` dan isi Brief sama; joki menurut AI ditolak tanpa mengubah isi Brief.
async fn check_brief(
    s: &AppState,
    fields: &ValidatedFields,
    category_label: &str,
    existing: Option<&DraftRow>,
    payload_hash: &str,
    reuse: bool,
) -> Result<(Vec<String>, bool, i32), BriefError> {
    if let Some(row) = existing.filter(|r| reuse && r.last_check_hash.as_deref() == Some(payload_hash)) {
        return Ok((row.missing_items.0.clone(), row.last_check_fallback, row.ai_calls_used));
    }
    let current_calls = existing.map_or(0, |r| r.ai_calls_used);
    if current_calls >= MAX_AI_CALLS_PER_BRIEF {
        return Ok((fallback_missing_items(fields), true, current_calls));
    }
    let prompt = build_brief_check_prompt(&json!({
        "category": category_label,
        "title": fields.title,
        "description": fields.description,
        "budget": fields.budget,
        "deadline": fields.deadline,
        "city": fields.city,
    }));
    let next_calls = current_calls + 1;
    let ai_raw = tokio::time::timeout(s.llm_timeout, s.llm.complete(&prompt))
        .await
        .ok()
        .and_then(Result::ok);
    match ai_raw.as_deref().and_then(parse_ai_output) {
        Some(out) if out.is_ghostwriting => {
            if let Some(row) = existing {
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
            Err(BriefError(StatusCode::BAD_REQUEST, Cow::Owned(reason)))
        }
        Some(out) => Ok((out.missing_items, false, next_calls)),
        None => Ok((fallback_missing_items(fields), true, next_calls)),
    }
}

async fn post_brief(
    user: CurrentUser,
    State(s): State<AppState>,
    JsonBody(body): JsonBody<PostBriefBody>,
) -> Result<Response, BriefError> {
    if user.role.as_deref() != Some("client") {
        return Err(ApiError(
            StatusCode::FORBIDDEN,
            "Hanya Klien yang dapat memposting Brief.",
        )
        .into());
    }
    let brief_id = body.brief_id;
    let confirm = body.confirm;
    let image_ids = body.image_ids.clone();
    let (fields, category_label) = screen_fields(&s, body).await?;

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

    if let Some(ids) = &image_ids {
        let mut conn = s.db.acquire().await?;
        brief_image::validate_ids(&mut conn, user.id, brief_id, ids).await?;
    }

    let payload_hash = hash_fields(&fields);
    let (missing_items, fallback, new_ai_calls) = check_brief(
        &s,
        &fields,
        &category_label,
        existing.as_ref(),
        &payload_hash,
        confirm,
    )
    .await?;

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
    let mut tx = s.db.begin().await?;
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
            .execute(&mut *tx)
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
            .fetch_one(&mut *tx)
            .await?
        }
    };
    if let Some(ids) = &image_ids {
        brief_image::attach(&mut tx, user.id, id, ids).await?;
    }
    tx.commit().await?;
    let images = brief_image::for_brief(&s, id).await?;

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
            images,
        }),
    )
        .into_response())
}

async fn list_briefs(
    user: CurrentUser,
    State(s): State<AppState>,
    Query(query): Query<ListBriefsQuery>,
) -> Result<Json<BriefPage>, ApiError> {
    let page = match query.page.as_deref() {
        None => 1,
        Some(raw) => raw
            .parse::<i64>()
            .ok()
            .filter(|p| (1..=1_000_000).contains(p))
            .ok_or(ApiError(
                StatusCode::BAD_REQUEST,
                "Nomor halaman harus bilangan bulat mulai dari 1.",
            ))?,
    };
    let is_client = user.role.as_deref() == Some("client");
    let category_filter = query
        .category
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty());
    let city_filter = query
        .city
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty());

    let rows = sqlx::query_as!(
        BriefListRow,
        r#"SELECT b.id, b.category, b.title, b.description, b.budget, b.deadline, b.city, b.status,
                  b.missing_items AS "missing_items: SqlxJson<Vec<String>>",
                  u.full_name AS client_name,
                  (SELECT count(*) FROM offers o WHERE o.brief_id = b.id) AS "offer_count!",
                  b.selected_offer_id,
                  b.project_id,
                  to_char(b.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "created_at!",
                  (SELECT bi.thumbnail_key FROM brief_images bi
                   WHERE bi.brief_id = b.id ORDER BY bi.position LIMIT 1) AS thumbnail_key
           FROM briefs b
           JOIN users u ON u.id = b.client_id
           WHERE b.deleted_at IS NULL AND (
                 ($1 AND b.client_id = $2 AND b.status IN ('open', 'closed'))
              OR (NOT $1 AND b.status = 'open')
           )
             -- Salinan Demo hanya terlihat oleh akun salinan yang sama, dan sebaliknya.
             AND u.demo_copy_id IS NOT DISTINCT FROM (SELECT demo_copy_id FROM users WHERE id = $2)
             AND ($3::text IS NULL OR b.category = $3)
             AND ($4::text IS NULL OR POSITION(LOWER($4) IN LOWER(b.city)) > 0)
           ORDER BY b.created_at DESC, b.id DESC
           LIMIT $5 OFFSET $6"#,
        is_client,
        user.id,
        category_filter,
        city_filter,
        BRIEFS_PER_PAGE,
        (page - 1) * BRIEFS_PER_PAGE,
    )
    .fetch_all(&s.db)
    .await?;

    let total = sqlx::query_scalar!(
        r#"SELECT count(*) AS "total!" FROM briefs b
           JOIN users u ON u.id = b.client_id
           WHERE b.deleted_at IS NULL AND (
                 ($1 AND b.client_id = $2 AND b.status IN ('open', 'closed'))
              OR (NOT $1 AND b.status = 'open')
           )
             AND u.demo_copy_id IS NOT DISTINCT FROM (SELECT demo_copy_id FROM users WHERE id = $2)
             AND ($3::text IS NULL OR b.category = $3)
             AND ($4::text IS NULL OR POSITION(LOWER($4) IN LOWER(b.city)) > 0)"#,
        is_client,
        user.id,
        category_filter,
        city_filter,
    )
    .fetch_one(&s.db)
    .await?;

    let mut items = Vec::with_capacity(rows.len());
    for r in rows {
        let thumbnail_url = match &r.thumbnail_key {
            Some(key) => Some(presign(&s, key, IMAGE_TTL, None).await?),
            None => None,
        };
        items.push(BriefListItem {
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
            offer_count: r.offer_count,
            selected_offer_id: r.selected_offer_id,
            project_id: r.project_id,
            created_at: r.created_at,
            thumbnail_url,
        });
    }

    Ok(Json(BriefPage {
        items,
        total,
        page,
        per_page: BRIEFS_PER_PAGE,
    }))
}

fn require_client(user: &CurrentUser) -> Result<(), ApiError> {
    if user.role.as_deref() != Some("client") {
        return Err(ApiError(
            StatusCode::FORBIDDEN,
            "Hanya Klien pemilik Brief yang dapat mengubah atau menghapus Brief.",
        ));
    }
    Ok(())
}

/// Alasan ubah/hapus gagal setelah `UPDATE ... WHERE status = 'open'` tidak mengenai baris:
/// Brief bukan milik Klien atau sudah terhapus → 404, sisanya (draft/closed) → 409.
async fn not_open_error(s: &AppState, client_id: i64, id: i64) -> ApiError {
    let found = sqlx::query_scalar!(
        r#"SELECT 1 AS "one!" FROM briefs WHERE id = $1 AND client_id = $2 AND deleted_at IS NULL"#,
        id,
        client_id,
    )
    .fetch_optional(&s.db)
    .await;
    match found {
        Ok(Some(_)) => ApiError(
            StatusCode::CONFLICT,
            "Brief hanya bisa diubah atau dihapus selama masih terbuka dan belum ada Penawaran terpilih.",
        ),
        Ok(None) => ApiError(StatusCode::NOT_FOUND, "Brief tidak ditemukan."),
        Err(err) => err.into(),
    }
}

async fn delete_brief(
    user: CurrentUser,
    State(s): State<AppState>,
    Path(id): Path<i64>,
) -> Result<StatusCode, ApiError> {
    require_client(&user)?;
    let deleted = sqlx::query!(
        "UPDATE briefs SET deleted_at = now(), updated_at = now()
         WHERE id = $1 AND client_id = $2 AND status = 'open' AND deleted_at IS NULL",
        id,
        user.id,
    )
    .execute(&s.db)
    .await?
    .rows_affected();
    if deleted == 0 {
        return Err(not_open_error(&s, user.id, id).await);
    }
    Ok(StatusCode::NO_CONTENT)
}

async fn update_brief(
    user: CurrentUser,
    State(s): State<AppState>,
    Path(id): Path<i64>,
    JsonBody(body): JsonBody<UpdateBriefBody>,
) -> Result<Json<BriefView>, BriefError> {
    require_client(&user)?;
    // Pemilik dan status dicek sebelum isian, agar Brief milik Klien lain tetap 404 apa pun isinya.
    let existing = sqlx::query_as!(
        DraftRow,
        r#"SELECT id, client_id, status,
                  missing_items AS "missing_items: SqlxJson<Vec<String>>",
                  ai_calls_used, last_check_hash, last_check_fallback
           FROM briefs
           WHERE id = $1 AND client_id = $2 AND status = 'open' AND deleted_at IS NULL"#,
        id,
        user.id,
    )
    .fetch_optional(&s.db)
    .await?;
    let Some(existing) = existing else {
        return Err(not_open_error(&s, user.id, id).await.into());
    };
    let image_ids = body.image_ids;
    let (fields, category_label) = screen_fields(
        &s,
        PostBriefBody {
            brief_id: Some(id),
            category: body.category,
            title: body.title,
            description: body.description,
            budget: body.budget,
            deadline: body.deadline,
            city: body.city,
            confirm: false,
            image_ids: None,
        },
    )
    .await?;

    if let Some(ids) = &image_ids {
        let mut conn = s.db.acquire().await?;
        brief_image::validate_ids(&mut conn, user.id, Some(id), ids).await?;
    }

    let payload_hash = hash_fields(&fields);
    let (missing_items, fallback, new_ai_calls) = check_brief(
        &s,
        &fields,
        &category_label,
        Some(&existing),
        &payload_hash,
        true,
    )
    .await?;

    let mut tx = s.db.begin().await?;
    // Syarat `open` diulang di sini: Penawaran bisa saja dipilih atau Brief dihapus selama pemeriksaan AI.
    let updated = sqlx::query!(
        "UPDATE briefs
         SET category = $3, title = $4, description = $5, budget = $6, deadline = $7, city = $8,
             missing_items = $9, ai_calls_used = GREATEST(ai_calls_used, $10), last_check_hash = $11,
             last_check_fallback = $12, updated_at = now()
         WHERE id = $1 AND client_id = $2 AND status = 'open' AND deleted_at IS NULL",
        id,
        user.id,
        &fields.category,
        &fields.title,
        &fields.description,
        fields.budget,
        &fields.deadline,
        &fields.city,
        SqlxJson(missing_items.clone()) as SqlxJson<Vec<String>>,
        new_ai_calls,
        &payload_hash,
        fallback,
    )
    .execute(&mut *tx)
    .await?
    .rows_affected();
    if updated == 0 {
        return Err(not_open_error(&s, user.id, id).await.into());
    }
    if let Some(ids) = &image_ids {
        brief_image::attach(&mut tx, user.id, id, ids).await?;
    }
    tx.commit().await?;

    let client_name: String =
        sqlx::query_scalar!("SELECT full_name FROM users WHERE id = $1", user.id)
            .fetch_one(&s.db)
            .await?;
    let images = brief_image::for_brief(&s, id).await?;
    Ok(Json(BriefView {
        id,
        category: fields.category,
        title: fields.title,
        description: fields.description,
        budget: fields.budget,
        deadline: fields.deadline,
        city: fields.city,
        status: "open".into(),
        missing_items,
        fallback,
        client_name,
        images,
    }))
}

fn is_safe_portfolio_url(url: &str) -> bool {
    let lower = url.to_ascii_lowercase();
    lower.starts_with("https://")
        || lower.starts_with("http://")
        || (url.starts_with('/') && !url.starts_with("//"))
}

fn validate_offer(body: CreateOfferBody) -> Result<ValidatedOffer, ApiError> {
    let bad = |msg| ApiError(StatusCode::BAD_REQUEST, msg);
    if !is_valid_price(body.price) {
        return Err(bad("Harga Penawaran harus lebih dari Rp0."));
    }
    if !(1..=3650).contains(&body.duration_days) {
        return Err(bad("Durasi pengerjaan harus 1 sampai 3650 hari."));
    }
    if !(0..=100).contains(&body.revision_quota) {
        return Err(bad("Kuota Putaran harus 0 sampai 100."));
    }
    if !is_valid_price(body.extra_revision_price) {
        return Err(bad("Harga Putaran tambahan harus lebih dari Rp0."));
    }
    let note = trim_required(&body.note, 2000)
        .ok_or_else(|| bad("Catatan Penawaran wajib diisi (maksimal 2000 karakter)."))?;
    let portfolio_url = trim_required(&body.portfolio_url, 500)
        .filter(|u| is_safe_portfolio_url(u))
        .ok_or_else(|| bad("Link atau URL gambar portofolio wajib diisi dan valid."))?;
    Ok(ValidatedOffer {
        price: body.price,
        duration_days: body.duration_days,
        revision_quota: body.revision_quota,
        extra_revision_price: body.extra_revision_price,
        note,
        portfolio_url,
    })
}

async fn get_brief(
    user: CurrentUser,
    State(s): State<AppState>,
    Path(id): Path<i64>,
) -> Result<Json<BriefDetailView>, ApiError> {
    let brief = sqlx::query!(
        r#"SELECT b.id, b.client_id, b.category, b.title, b.description, b.budget, b.deadline, b.city,
                  b.status, b.missing_items AS "missing_items: SqlxJson<Vec<String>>",
                  b.selected_offer_id, b.project_id, u.full_name AS client_name,
                  to_char(b.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "created_at!"
           FROM briefs b
           JOIN users u ON u.id = b.client_id
           WHERE b.id = $1 AND b.status <> 'draft' AND b.deleted_at IS NULL
             AND u.demo_copy_id IS NOT DISTINCT FROM (SELECT demo_copy_id FROM users WHERE id = $2)"#,
        id,
        user.id,
    )
    .fetch_optional(&s.db)
    .await?
    .ok_or(ApiError(StatusCode::NOT_FOUND, "Brief tidak ditemukan."))?;

    let is_owner = brief.client_id == user.id;
    let offer_count: i64 = sqlx::query_scalar!(
        r#"SELECT count(*) AS "count!" FROM offers WHERE brief_id = $1"#,
        id,
    )
    .fetch_one(&s.db)
    .await?;

    let offers = if is_owner {
        sqlx::query_as!(
            OfferView,
            r#"SELECT o.id, o.brief_id, o.freelancer_id, u.full_name AS freelancer_name,
                      o.price, o.duration_days, o.revision_quota, o.extra_revision_price,
                      o.note, o.portfolio_url,
                      to_char(o.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "created_at!"
               FROM offers o
               JOIN users u ON u.id = o.freelancer_id
               WHERE o.brief_id = $1
               ORDER BY o.created_at ASC, o.id ASC"#,
            id,
        )
        .fetch_all(&s.db)
        .await?
    } else {
        Vec::new()
    };

    let my_offer = if !is_owner && user.role.as_deref() == Some("freelancer") {
        sqlx::query_as!(
            OfferView,
            r#"SELECT o.id, o.brief_id, o.freelancer_id, u.full_name AS freelancer_name,
                      o.price, o.duration_days, o.revision_quota, o.extra_revision_price,
                      o.note, o.portfolio_url,
                      to_char(o.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "created_at!"
               FROM offers o
               JOIN users u ON u.id = o.freelancer_id
               WHERE o.brief_id = $1 AND o.freelancer_id = $2"#,
            id,
            user.id,
        )
        .fetch_optional(&s.db)
        .await?
    } else {
        None
    };

    let client_link = if is_owner {
        match brief.project_id {
            Some(pid) => {
                let tok = sqlx::query!(
                    "SELECT client_token_hash, client_token_encrypted FROM projects WHERE id = $1",
                    pid,
                )
                .fetch_optional(&s.db)
                .await?;
                tok.and_then(|t| {
                    project::link::decrypt(
                        &s.link_token_key,
                        &t.client_token_encrypted,
                        &t.client_token_hash,
                    )
                })
                .map(|t| format!("/p/{t}"))
            }
            None => None,
        }
    } else {
        None
    };

    Ok(Json(BriefDetailView {
        id: brief.id,
        category: brief.category,
        title: brief.title,
        description: brief.description,
        budget: brief.budget,
        deadline: brief.deadline,
        city: brief.city,
        status: brief.status,
        missing_items: brief.missing_items.0,
        client_name: brief.client_name,
        is_owner,
        offer_count,
        selected_offer_id: brief.selected_offer_id,
        project_id: is_owner.then_some(brief.project_id).flatten(),
        client_link,
        offers,
        my_offer,
        created_at: brief.created_at,
        images: brief_image::for_brief(&s, id).await?,
    }))
}

async fn create_offer(
    user: CurrentUser,
    State(s): State<AppState>,
    Path(brief_id): Path<i64>,
    JsonBody(body): JsonBody<CreateOfferBody>,
) -> Result<(StatusCode, Json<OfferView>), ApiError> {
    if user.role.as_deref() != Some("freelancer") {
        return Err(ApiError(
            StatusCode::FORBIDDEN,
            "Hanya Freelancer yang dapat mengajukan Penawaran.",
        ));
    }
    let validated = validate_offer(body)?;

    let mut tx = s.db.begin().await?;
    let status: Option<String> = sqlx::query_scalar!(
        // Penawaran tidak menyeberang Salinan Demo, agar penghapusannya tidak menyentuh data akun lain.
        "SELECT b.status FROM briefs b JOIN users u ON u.id = b.client_id
         WHERE b.id = $1 AND b.status <> 'draft' AND b.deleted_at IS NULL
           AND u.demo_copy_id IS NOT DISTINCT FROM (SELECT demo_copy_id FROM users WHERE id = $2)
         FOR SHARE OF b",
        brief_id,
        user.id,
    )
    .fetch_optional(&mut *tx)
    .await?;

    let Some(status) = status else {
        return Err(ApiError(StatusCode::NOT_FOUND, "Brief tidak ditemukan."));
    };
    if status != "open" {
        return Err(ApiError(
            StatusCode::CONFLICT,
            "Brief sudah tertutup dan tidak menerima Penawaran baru.",
        ));
    }

    let inserted = sqlx::query!(
        r#"INSERT INTO offers (brief_id, freelancer_id, price, duration_days, revision_quota, extra_revision_price, note, portfolio_url)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING id, to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "created_at!""#,
        brief_id,
        user.id,
        validated.price,
        validated.duration_days,
        validated.revision_quota,
        validated.extra_revision_price,
        &validated.note,
        &validated.portfolio_url,
    )
    .fetch_one(&mut *tx)
    .await;

    let row = match inserted {
        Ok(row) => row,
        Err(err) => {
            if err
                .as_database_error()
                .and_then(|e| e.code())
                .as_deref()
                == Some("23505")
            {
                return Err(ApiError(
                    StatusCode::CONFLICT,
                    "Kamu sudah mengajukan Penawaran untuk Brief ini.",
                ));
            }
            return Err(err.into());
        }
    };

    let freelancer_name: String =
        sqlx::query_scalar!("SELECT full_name FROM users WHERE id = $1", user.id)
            .fetch_one(&mut *tx)
            .await?;

    tx.commit().await?;

    Ok((
        StatusCode::CREATED,
        Json(OfferView {
            id: row.id,
            brief_id,
            freelancer_id: user.id,
            freelancer_name,
            price: validated.price,
            duration_days: validated.duration_days,
            revision_quota: validated.revision_quota,
            extra_revision_price: validated.extra_revision_price,
            note: validated.note,
            portfolio_url: validated.portfolio_url,
            created_at: row.created_at,
        }),
    ))
}

#[derive(Serialize)]
struct SelectOfferResponse {
    project_id: i64,
    brief_id: i64,
    selected_offer_id: i64,
    client_link: String,
    project: project::Project,
}

fn format_rupiah(amount: i64) -> String {
    let digits = amount.abs().to_string();
    let mut out = String::with_capacity(digits.len() + digits.len() / 3 + 3);
    if amount < 0 {
        out.push('-');
    }
    out.push_str("Rp");
    let len = digits.len();
    for (idx, ch) in digits.chars().enumerate() {
        if idx > 0 && (len - idx).is_multiple_of(3) {
            out.push('.');
        }
        out.push(ch);
    }
    out
}

fn cap_chars(s: &str, max: usize) -> String {
    s.chars().take(max).collect()
}

async fn select_offer(
    user: CurrentUser,
    State(s): State<AppState>,
    Path((brief_id, offer_id)): Path<(i64, i64)>,
) -> Result<(StatusCode, Json<SelectOfferResponse>), ApiError> {
    if user.role.as_deref() != Some("client") {
        return Err(ApiError(
            StatusCode::FORBIDDEN,
            "Hanya Klien pemilik Brief yang dapat memilih Penawaran.",
        ));
    }

    let mut tx = s.db.begin().await?;
    let brief = sqlx::query!(
        "SELECT id, client_id, category, title, description, deadline, status
         FROM briefs
         WHERE id = $1 AND status <> 'draft' AND deleted_at IS NULL
         FOR UPDATE",
        brief_id,
    )
    .fetch_optional(&mut *tx)
    .await?
    .filter(|b| b.client_id == user.id)
    .ok_or(ApiError(StatusCode::NOT_FOUND, "Brief tidak ditemukan."))?;

    if brief.status != "open" {
        return Err(ApiError(
            StatusCode::CONFLICT,
            "Brief sudah tertutup; Penawaran sudah dipilih sebelumnya.",
        ));
    }

    let offer = sqlx::query!(
        "SELECT id, freelancer_id, price, duration_days, revision_quota, extra_revision_price, note
         FROM offers
         WHERE id = $1 AND brief_id = $2",
        offer_id,
        brief_id,
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(ApiError(
        StatusCode::NOT_FOUND,
        "Penawaran tidak ditemukan pada Brief ini.",
    ))?;

    let client = sqlx::query!(
        "SELECT full_name, phone FROM users WHERE id = $1",
        brief.client_id,
    )
    .fetch_one(&mut *tx)
    .await?;

    let mut scope = project::defaults::scope(&mut *tx, &brief.category)
        .await?
        .ok_or_else(ApiError::internal)?;
    scope.deliverable = cap_chars(
        &format!(
            "{} — {}\n\nCatatan Penawaran: {}",
            brief.title, brief.description, offer.note
        ),
        2000,
    );
    scope.revision_quota = cap_chars(
        &format!(
            "{} Putaran; berikutnya {}/Putaran",
            offer.revision_quota,
            format_rupiah(offer.extra_revision_price)
        ),
        2000,
    );
    scope.deadline = cap_chars(
        &format!("{} hari (tenggat Brief {})", offer.duration_days, brief.deadline),
        2000,
    );

    let project_name = cap_chars(&brief.title, 200);
    let client_name = {
        let trimmed = client.full_name.trim();
        if trimmed.is_empty() {
            "Klien".to_owned()
        } else {
            cap_chars(trimmed, 200)
        }
    };
    let client_whatsapp = {
        let trimmed = client.phone.trim();
        (!trimmed.is_empty()).then(|| cap_chars(trimmed, 30))
    };

    let tok = crate::token::new();
    let project_id: i64 = sqlx::query_scalar!(
        "INSERT INTO projects (freelancer_id, name, category, client_name, client_whatsapp,
                               client_token_hash, client_token_encrypted, price, scope,
                               revision_quota, extra_revision_price, brief_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         RETURNING id",
        offer.freelancer_id,
        &project_name,
        &brief.category,
        &client_name,
        client_whatsapp.as_deref(),
        &crate::token::hash(&tok),
        &project::link::encrypt(&s.link_token_key, &tok),
        offer.price,
        SqlxJson(scope) as _,
        offer.revision_quota,
        offer.extra_revision_price,
        brief.id,
    )
    .fetch_one(&mut *tx)
    .await?;

    crate::milestone::replace(&mut tx, project_id, &project::defaults::milestones()).await?;

    sqlx::query!(
        "UPDATE briefs
         SET status = 'closed', selected_offer_id = $2, project_id = $3, updated_at = now()
         WHERE id = $1",
        brief.id,
        offer.id,
        project_id,
    )
    .execute(&mut *tx)
    .await?;

    let project = project::load(&mut tx, project_id).await?;
    tx.commit().await?;

    Ok((
        StatusCode::CREATED,
        Json(SelectOfferResponse {
            project_id,
            brief_id: brief.id,
            selected_offer_id: offer.id,
            client_link: format!("/p/{tok}"),
            project,
        }),
    ))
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
