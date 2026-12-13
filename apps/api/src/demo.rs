//! Data seed dan Salinan Demo (dokumen desain bagian 9). Keduanya dibuat `seed_demo()`: Klien, tiga
//! Freelancer berportofolio, dan Brief logo kedai kopi dengan 3 Penawaran. Setiap salinan terisolasi:
//! Brief-nya hanya terlihat dan bisa ditawar oleh akun salinan yang sama.

use axum::{
    extract::State,
    http::{header, StatusCode},
    response::{AppendHeaders, IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};

use crate::{
    auth::{password, session, CurrentUser},
    error::{ApiError, JsonBody},
    milestone, project, token, AppState,
};

pub const SEED_CLIENT_EMAIL: &str = "klien@contoh.sealed.my.id";
const SEED_FREELANCER_EMAILS: [&str; 3] = [
    "freelancer1@contoh.sealed.my.id",
    "freelancer2@contoh.sealed.my.id",
    "freelancer3@contoh.sealed.my.id",
];
/// Password akun seed, sengaja publik di README agar juri bisa masuk.
pub const SEED_PASSWORD: &str = "coba-sealed-2027";

const BRIEF_REF_IMAGE: &[u8] = include_bytes!("../fixtures/images/product-photo.jpg");

fn demo_brief_thumbnail() -> Result<&'static [u8], ApiError> {
    static THUMB: std::sync::OnceLock<Vec<u8>> = std::sync::OnceLock::new();
    if let Some(bytes) = THUMB.get() {
        return Ok(bytes.as_slice());
    }
    let generated = crate::brief_image::thumbnail(BRIEF_REF_IMAGE).ok_or_else(ApiError::internal)?;
    Ok(THUMB.get_or_init(|| generated).as_slice())
}

const FREELANCERS: [(&str, &str, &[u8]); 3] = [
    ("Dimas Pratama", "Malang", include_bytes!("../fixtures/images/concept-1.png")),
    ("Ayu Lestari", "Surabaya", include_bytes!("../fixtures/images/concept-2.png")),
    ("Bagas Wicaksono", "Yogyakarta", include_bytes!("../fixtures/images/concept-3.png")),
];
// (harga, hari, kuota Putaran, harga Putaran tambahan, catatan)
const OFFERS: [(i64, i32, i32, i64, &str); 3] = [
    (1_200_000, 7, 3, 150_000, "Saya kirim 3 konsep logo bernuansa hangat dengan unsur biji kopi, lalu kita kerucutkan bersama."),
    (1_500_000, 5, 3, 150_000, "Fokus pada logo yang tetap terbaca di gelas dan papan nama. Termasuk variasi hitam-putih."),
    (1_000_000, 10, 2, 100_000, "Gaya ilustratif tangan, cocok untuk kedai kecil yang ingin terasa akrab."),
];

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/demo", get(current).post(start))
        .route("/api/demo/switch", post(switch))
}

/// Buat satu Salinan Demo berisi data contoh dan kembalikan id Brief-nya. `seed_password_hash` diisi untuk
/// akun seed (email tetap, bisa login, tidak kedaluwarsa); `None` untuk salinan pengunjung (24 jam, tanpa login password).
pub async fn seed_demo(s: &AppState, seed_password_hash: Option<&str>) -> Result<i64, ApiError> {
    // Salinan lahir dalam transaksi yang sama dengan akunnya, jadi pembersihan tidak pernah melihatnya kosong.
    let mut tx = s.db.begin().await?;
    let copy: i64 = sqlx::query_scalar!(
        "INSERT INTO demo_copies (expires_at)
         VALUES (CASE WHEN $1 THEN NULL ELSE now() + interval '24 hours' END) RETURNING id",
        seed_password_hash.is_some(),
    )
    .fetch_one(&mut *tx)
    .await?;
    let password_hash = seed_password_hash.unwrap_or_default();
    let email = |seed: &str, role: &str| match seed_password_hash {
        Some(_) => seed.to_owned(),
        None => format!("salinan{copy}-{role}@contoh.sealed.my.id"),
    };
    let client_id: i64 = sqlx::query_scalar!(
        "INSERT INTO users (full_name, email, phone, password_hash, role, demo_copy_id)
         VALUES ('Rina (Kedai Kopi Senja)', $1, '081234567890', $2, 'client', $3) RETURNING id",
        email(SEED_CLIENT_EMAIL, "klien"),
        password_hash,
        copy,
    )
    .fetch_one(&mut *tx)
    .await?;
    let brief_id: i64 = sqlx::query_scalar!(
        "INSERT INTO briefs (client_id, category, title, description, budget, deadline, city, status)
         VALUES ($1, 'graphic_design', 'Logo untuk Kedai Kopi Senja',
                 'Butuh logo baru untuk kedai kopi kecil di Malang. Nuansa hangat, ada unsur biji kopi. Mau lihat beberapa pilihan dulu sebelum final.',
                 1500000, to_char(now() + interval '14 days', 'YYYY-MM-DD'), 'Malang', 'open')
         RETURNING id",
        client_id,
    )
    .fetch_one(&mut *tx)
    .await?;
    let thumb = demo_brief_thumbnail()?;
    let ref_base = format!("brief-images/{client_id}/{}", token::new());
    let ref_original = format!("{ref_base}.jpg");
    let ref_thumb = format!("{ref_base}-thumb.jpg");
    milestone::put(s, &ref_original, BRIEF_REF_IMAGE.to_vec(), Some("image/jpeg")).await?;
    milestone::put(s, &ref_thumb, thumb.to_vec(), Some("image/jpeg")).await?;
    sqlx::query!(
        "INSERT INTO brief_images (client_id, brief_id, position, original_key, thumbnail_key)
         VALUES ($1, $2, 0, $3, $4)",
        client_id,
        brief_id,
        &ref_original,
        &ref_thumb,
    )
    .execute(&mut *tx)
    .await?;
    for (i, ((name, city, image), (price, days, quota, extra, note))) in
        FREELANCERS.into_iter().zip(OFFERS).enumerate()
    {
        let id: i64 = sqlx::query_scalar!(
            "INSERT INTO users (full_name, email, phone, password_hash, role, demo_copy_id)
             VALUES ($1, $2, '081298765432', $3, 'freelancer', $4) RETURNING id",
            name,
            email(SEED_FREELANCER_EMAILS[i], &format!("freelancer{}", i + 1)),
            password_hash,
            copy,
        )
        .fetch_one(&mut *tx)
        .await?;
        sqlx::query!(
            "INSERT INTO freelancer_profiles (user_id, city, category) VALUES ($1, $2, 'graphic_design')",
            id,
            city,
        )
        .execute(&mut *tx)
        .await?;
        let key = format!("portfolio/{id}/{}.png", token::new());
        milestone::put(s, &key, image.to_vec(), Some("image/png")).await?;
        sqlx::query!(
            "INSERT INTO portfolio_items (user_id, kind, image_key) VALUES ($1, 'image', $2)",
            id,
            &key,
        )
        .execute(&mut *tx)
        .await?;
        sqlx::query!(
            "INSERT INTO offers (brief_id, freelancer_id, price, duration_days, revision_quota, extra_revision_price, note, portfolio_url)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
            brief_id,
            id,
            price,
            days,
            quota,
            extra,
            note,
            format!("/freelancers/{id}"),
        )
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;
    Ok(brief_id)
}

/// Hapus akun beserta Brief, Penawaran, proyek, dan objek storage-nya. Hanya untuk akun Salinan Demo,
/// yang tidak pernah bersinggungan dengan data akun lain (lihat syarat salinan di `brief.rs`).
async fn purge_users(s: &AppState, ids: &[i64]) -> Result<(), ApiError> {
    if ids.is_empty() {
        return Ok(());
    }
    let mut tx = s.db.begin().await?;
    let keys: Vec<String> = sqlx::query_scalar!(
        r#"SELECT k AS "k!" FROM (
             SELECT f.original_key AS k FROM files f JOIN milestones m ON m.id = f.milestone_id
               JOIN projects p ON p.id = m.project_id WHERE p.freelancer_id = ANY($1)
             UNION ALL SELECT f.preview_key FROM files f JOIN milestones m ON m.id = f.milestone_id
               JOIN projects p ON p.id = m.project_id WHERE p.freelancer_id = ANY($1)
             UNION ALL SELECT original_key FROM brief_images WHERE client_id = ANY($1)
             UNION ALL SELECT thumbnail_key FROM brief_images WHERE client_id = ANY($1)
             UNION ALL SELECT image_key FROM portfolio_items WHERE user_id = ANY($1)
           ) keys WHERE k IS NOT NULL"#,
        ids,
    )
    .fetch_all(&mut *tx)
    .await?;
    sqlx::query!(
        "UPDATE briefs SET selected_offer_id = NULL, project_id = NULL WHERE client_id = ANY($1)",
        ids,
    )
    .execute(&mut *tx)
    .await?;
    sqlx::query!("DELETE FROM projects WHERE freelancer_id = ANY($1)", ids)
        .execute(&mut *tx)
        .await?;
    sqlx::query!("DELETE FROM offers WHERE freelancer_id = ANY($1)", ids)
        .execute(&mut *tx)
        .await?;
    sqlx::query!("DELETE FROM briefs WHERE client_id = ANY($1)", ids)
        .execute(&mut *tx)
        .await?;
    sqlx::query!("DELETE FROM users WHERE id = ANY($1)", ids)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    for key in keys {
        // Baris DB sudah hilang; objek yang gagal dihapus hanya tertinggal tanpa pemilik.
        if let Err(e) = s.s3.delete_object().bucket(&s.bucket).key(&key).send().await {
            eprintln!("objek Salinan Demo {key} gagal dihapus: {e}");
        }
    }
    Ok(())
}

async fn delete_empty_copies(s: &AppState) -> Result<(), ApiError> {
    sqlx::query!(
        "DELETE FROM demo_copies d WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.demo_copy_id = d.id)"
    )
    .execute(&s.db)
    .await?;
    Ok(())
}

/// Hapus Salinan Demo yang sudah lewat 24 jam.
pub async fn purge_expired(s: &AppState) -> Result<(), ApiError> {
    let ids: Vec<i64> = sqlx::query_scalar!(
        "SELECT u.id FROM users u JOIN demo_copies d ON d.id = u.demo_copy_id WHERE d.expires_at < now()"
    )
    .fetch_all(&s.db)
    .await?;
    purge_users(s, &ids).await?;
    delete_empty_copies(s).await
}

/// Kembalikan akun seed ke keadaan awal: hapus semua jejaknya lalu buat ulang dengan `seed_demo()`.
pub async fn reset_seed(s: &AppState) -> Result<(), ApiError> {
    let mut emails = SEED_FREELANCER_EMAILS.map(str::to_owned).to_vec();
    emails.push(SEED_CLIENT_EMAIL.to_owned());
    let ids: Vec<i64> = sqlx::query_scalar!("SELECT id FROM users WHERE email = ANY($1)", &emails)
        .fetch_all(&s.db)
        .await?;
    purge_users(s, &ids).await?;
    delete_empty_copies(s).await?;
    let hash = password::hash(SEED_PASSWORD.to_owned()).await?;
    seed_demo(s, Some(&hash)).await?;
    Ok(())
}

#[derive(Serialize)]
struct StartView {
    brief_id: i64,
    redirect: String,
}

/// Tombol "Coba demo": buat Salinan Demo 24 jam dan masuk sebagai Klien-nya.
async fn start(State(s): State<AppState>) -> Result<Response, ApiError> {
    let brief_id = seed_demo(&s, None).await?;
    let client_id: i64 = sqlx::query_scalar!("SELECT client_id FROM briefs WHERE id = $1", brief_id)
        .fetch_one(&s.db)
        .await?;
    let cookie = session::create(&s, client_id).await?;
    Ok((
        StatusCode::CREATED,
        AppendHeaders([
            (header::SET_COOKIE, cookie),
            (header::SET_COOKIE, session::demo_hint_cookie()),
        ]),
        Json(StartView {
            brief_id,
            redirect: format!("/briefs/{brief_id}"),
        }),
    )
        .into_response())
}

struct DemoCopy {
    client_id: i64,
    brief_id: i64,
    project_id: Option<i64>,
    freelancer_id: Option<i64>,
}

/// Salinan Demo milik pengguna: Klien-nya dan Brief contoh pertama beserta proyek terpilih bila ada.
async fn copy_of(s: &AppState, user: &CurrentUser) -> Result<DemoCopy, ApiError> {
    let row = sqlx::query!(
        r#"SELECT c.id AS client_id, b.id AS brief_id, b.project_id, p.freelancer_id AS "freelancer_id?"
           FROM users me
           JOIN users c ON c.demo_copy_id = me.demo_copy_id AND c.role = 'client'
           JOIN briefs b ON b.client_id = c.id
           LEFT JOIN projects p ON p.id = b.project_id
           WHERE me.id = $1
           ORDER BY b.id LIMIT 1"#,
        user.id,
    )
    .fetch_optional(&s.db)
    .await?
    .ok_or(ApiError(StatusCode::NOT_FOUND, "Akun ini bukan Salinan Demo."))?;
    Ok(DemoCopy {
        client_id: row.client_id,
        brief_id: row.brief_id,
        project_id: row.project_id,
        freelancer_id: row.freelancer_id,
    })
}

#[derive(Serialize)]
struct DemoView {
    role: Option<String>,
    brief_id: i64,
    project_id: Option<i64>,
    client_link: Option<String>,
}

async fn current(user: CurrentUser, State(s): State<AppState>) -> Result<Json<DemoView>, ApiError> {
    let copy = copy_of(&s, &user).await?;
    let client_link = match copy.project_id {
        Some(id) => Some(project::freelancer::client_link(&s, id).await?),
        None => None,
    };
    Ok(Json(DemoView {
        role: user.role,
        brief_id: copy.brief_id,
        project_id: copy.project_id,
        client_link,
    }))
}

#[derive(Deserialize)]
struct SwitchBody {
    role: String,
}

#[derive(Serialize)]
struct SwitchView {
    redirect: String,
}

/// Toggle "Lihat sebagai": tukar sesi ke Klien atau Freelancer terpilih di Salinan Demo yang sama.
async fn switch(
    user: CurrentUser,
    State(s): State<AppState>,
    JsonBody(b): JsonBody<SwitchBody>,
) -> Result<Response, ApiError> {
    let copy = copy_of(&s, &user).await?;
    let (target, redirect) = match (b.role.as_str(), copy.project_id, copy.freelancer_id) {
        ("client", Some(id), _) => (copy.client_id, project::freelancer::client_link(&s, id).await?),
        ("client", None, _) => (copy.client_id, format!("/briefs/{}", copy.brief_id)),
        ("freelancer", Some(id), Some(f)) => (f, format!("/projects/{id}")),
        ("freelancer", _, _) => {
            return Err(ApiError(
                StatusCode::CONFLICT,
                "Pilih salah satu Penawaran dulu sebagai Klien.",
            ))
        }
        _ => {
            return Err(ApiError(
                StatusCode::BAD_REQUEST,
                "Peran harus Freelancer atau Klien.",
            ))
        }
    };
    let cookie = session::create(&s, target).await?;
    Ok((
        AppendHeaders([
            (header::SET_COOKIE, cookie),
            (header::SET_COOKIE, session::demo_hint_cookie()),
        ]),
        Json(SwitchView { redirect }),
    )
        .into_response())
}
