mod common;

use common::TestApp;
use serde_json::{json, Value};

async fn register(app: &TestApp, role: &str) -> String {
    app.send(
        "POST",
        "/api/auth/register",
        Some(json!({
            "full_name": "Rina Kopi Senja",
            "email": common::unique_email(),
            "phone": "081234567890",
            "password": "secret-123",
            "password_confirmation": "secret-123",
            "role": role
        })),
        None,
    )
    .await
    .cookie()
}

/// Label unik per tes karena semua tes berbagi satu Postgres.
fn unique_label(prefix: &str) -> String {
    let id = common::unique_email();
    let digits: String = id.chars().filter(char::is_ascii_digit).collect();
    format!("{prefix} {}", &digits[digits.len() - 12..])
}

fn brief(category: &str) -> Value {
    json!({
        "category": category,
        "title": "Halaman landing kedai Kopi Senja",
        "description": "Butuh desain halaman landing untuk kedai kopi di Malang, nuansa hangat, file desain diunggah ke Sealed.",
        "budget": 2_000_000,
        "deadline": "2026-12-28",
        "city": "Malang",
    })
}

fn slugs(body: &Value) -> Vec<String> {
    body.as_array()
        .unwrap()
        .iter()
        .map(|c| c["slug"].as_str().unwrap().to_owned())
        .collect()
}

async fn deactivate(app: &TestApp, slug: &str) {
    sqlx::query("UPDATE categories SET is_active = false WHERE slug = $1")
        .bind(slug)
        .execute(&app.state.db)
        .await
        .unwrap();
}

#[tokio::test]
async fn public_list_has_seed_categories_sorted_by_label() {
    let app = common::app().await;
    let (status, body) = app.get("/api/categories").await;
    assert_eq!(status, 200);
    let list = body.as_array().unwrap();
    for (slug, label) in [
        ("graphic_design", "Desain grafis"),
        ("illustration", "Ilustrasi"),
        ("product_photo_editing", "Edit foto produk"),
    ] {
        assert!(
            list.contains(&json!({ "slug": slug, "label": label })),
            "{slug} hilang: {body}"
        );
    }
    let labels: Vec<String> = list
        .iter()
        .map(|c| c["label"].as_str().unwrap().to_lowercase())
        .collect();
    let mut sorted = labels.clone();
    sorted.sort();
    assert_eq!(labels, sorted);
}

#[tokio::test]
async fn only_client_creates_category_and_same_name_is_reused() {
    let app = common::app().await;
    let client = register(&app, "client").await;
    let freelancer = register(&app, "freelancer").await;
    let label = unique_label("Desain Web");

    let unauth = app
        .send(
            "POST",
            "/api/categories",
            Some(json!({ "label": label })),
            None,
        )
        .await;
    assert_eq!(unauth.status, 401);
    let forbidden = app
        .send(
            "POST",
            "/api/categories",
            Some(json!({ "label": label })),
            Some(&freelancer),
        )
        .await;
    assert_eq!(forbidden.status, 403);

    for bad in ["ab", "  ab  ", &"x".repeat(41)] {
        let res = app
            .send(
                "POST",
                "/api/categories",
                Some(json!({ "label": bad })),
                Some(&client),
            )
            .await;
        assert_eq!(res.status, 400, "{bad:?}");
        assert!(res.body["message"].is_string());
    }

    let created = app
        .send(
            "POST",
            "/api/categories",
            Some(json!({ "label": label })),
            Some(&client),
        )
        .await;
    assert_eq!(created.status, 201, "{}", created.body);
    assert_eq!(created.body["label"], label);
    let slug = created.body["slug"].as_str().unwrap().to_owned();
    assert!(slug.starts_with("desain_web_"), "{slug}");

    let messy = format!("  {}  ", label.to_lowercase().replace(' ', "   "));
    let again = app
        .send(
            "POST",
            "/api/categories",
            Some(json!({ "label": messy })),
            Some(&client),
        )
        .await;
    assert_eq!(again.status, 200, "{}", again.body);
    assert_eq!(again.body["slug"], slug);
    assert_eq!(again.body["label"], label);

    let (_, list) = app.get("/api/categories").await;
    assert!(slugs(&list).contains(&slug));
}

#[tokio::test]
async fn colliding_slug_with_different_label_gets_numeric_suffix() {
    let app = common::app().await;
    let client = register(&app, "client").await;
    let label = unique_label("Edit Video");
    let first = app
        .send(
            "POST",
            "/api/categories",
            Some(json!({ "label": label })),
            Some(&client),
        )
        .await;
    assert_eq!(first.status, 201);
    // Label berbeda setelah dinormalisasi, tetapi slug-nya sama.
    let second = app
        .send(
            "POST",
            "/api/categories",
            Some(json!({ "label": label.replace(' ', "-") })),
            Some(&client),
        )
        .await;
    assert_eq!(second.status, 201, "{}", second.body);
    assert_eq!(
        second.body["slug"],
        format!("{}_2", first.body["slug"].as_str().unwrap())
    );
}

#[tokio::test]
async fn deactivated_category_is_hidden_rejected_and_not_revived_but_old_data_stays_readable() {
    let app = common::app().await;
    let client = register(&app, "client").await;
    let freelancer = register(&app, "freelancer").await;
    let label = unique_label("Copywriting");
    let created = app
        .send(
            "POST",
            "/api/categories",
            Some(json!({ "label": label })),
            Some(&client),
        )
        .await;
    let slug = created.body["slug"].as_str().unwrap().to_owned();

    app.llm.set(Some(
        json!({ "is_ghostwriting": false, "ghostwriting_reason": null, "missing_items": [] })
            .to_string(),
    ));
    let posted = app
        .send("POST", "/api/briefs", Some(brief(&slug)), Some(&client))
        .await;
    assert_eq!(posted.status, 201, "{}", posted.body);
    let brief_id = posted.body["id"].as_i64().unwrap();

    deactivate(&app, &slug).await;

    let (_, list) = app.get("/api/categories").await;
    assert!(!slugs(&list).contains(&slug));

    let rejected = app
        .send("POST", "/api/briefs", Some(brief(&slug)), Some(&client))
        .await;
    assert_eq!(rejected.status, 400);

    let profile = app
        .send(
            "PUT",
            "/api/profile",
            Some(json!({ "full_name": "Fajar", "city": "Malang", "category": slug })),
            Some(&freelancer),
        )
        .await;
    assert_eq!(profile.status, 400);

    let shortcut = app
        .send(
            "POST",
            "/api/projects",
            Some(json!({
                "name": "Proyek",
                "category": slug,
                "client_name": "Budi",
                "price": 500_000
            })),
            Some(&freelancer),
        )
        .await;
    assert_eq!(shortcut.status, 400);

    let revive = app
        .send(
            "POST",
            "/api/categories",
            Some(json!({ "label": label })),
            Some(&client),
        )
        .await;
    assert_eq!(revive.status, 409);

    let old = app
        .send(
            "GET",
            &format!("/api/briefs/{brief_id}"),
            None,
            Some(&client),
        )
        .await;
    assert_eq!(old.status, 200, "{}", old.body);
    assert_eq!(old.body["category"], slug);
}

#[tokio::test]
async fn brief_with_new_category_becomes_project_with_generic_scope() {
    let app = common::app().await;
    let client = register(&app, "client").await;
    let freelancer = register(&app, "freelancer").await;
    let created = app
        .send(
            "POST",
            "/api/categories",
            Some(json!({ "label": unique_label("Desain Web") })),
            Some(&client),
        )
        .await;
    let slug = created.body["slug"].as_str().unwrap().to_owned();

    app.llm.set(Some(
        json!({ "is_ghostwriting": false, "ghostwriting_reason": null, "missing_items": [] })
            .to_string(),
    ));
    let posted = app
        .send("POST", "/api/briefs", Some(brief(&slug)), Some(&client))
        .await;
    assert_eq!(posted.status, 201, "{}", posted.body);
    let brief_id = posted.body["id"].as_i64().unwrap();

    let board = app
        .send(
            "GET",
            &format!("/api/briefs?category={slug}"),
            None,
            Some(&freelancer),
        )
        .await
        .body;
    let ids: Vec<i64> = board["items"]
        .as_array()
        .map(|a| a.iter().map(|b| b["id"].as_i64().unwrap()).collect())
        .unwrap_or_default();
    assert!(ids.contains(&brief_id), "{board}");

    let offer = app
        .send(
            "POST",
            &format!("/api/briefs/{brief_id}/offers"),
            Some(json!({
                "price": 1_800_000,
                "duration_days": 7,
                "revision_quota": 2,
                "extra_revision_price": 50_000,
                "note": "Desain di Figma, file diekspor dan diunggah.",
                "portfolio_url": "https://portofolio.contoh.id/web"
            })),
            Some(&freelancer),
        )
        .await;
    assert_eq!(offer.status, 201, "{}", offer.body);
    let offer_id = offer.body["id"].as_i64().unwrap();

    // Kategori dinonaktifkan setelah Brief terbuka; Proyek tetap terbentuk.
    deactivate(&app, &slug).await;

    let selected = app
        .send(
            "POST",
            &format!("/api/briefs/{brief_id}/offers/{offer_id}/select"),
            None,
            Some(&client),
        )
        .await;
    assert_eq!(selected.status, 201, "{}", selected.body);
    let project_id = selected.body["project_id"].as_i64().unwrap();

    let scope: Value = sqlx::query_scalar("SELECT scope FROM projects WHERE id = $1")
        .bind(project_id)
        .fetch_one(&app.state.db)
        .await
        .unwrap();
    assert_eq!(
        scope["initial_concepts"],
        "1 konsep awal, Klien memberi masukan"
    );
    assert_eq!(
        scope["format"],
        "File digital sesuai kesepakatan dengan Klien"
    );
    assert_eq!(scope["exclusions"], "Pekerjaan di luar Brief");
}
