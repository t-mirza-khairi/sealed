mod common;

use common::TestApp;
use serde_json::{json, Value};

async fn start_demo(app: &TestApp) -> (String, Value) {
    let res = app.send("POST", "/api/demo", None, None).await;
    assert_eq!(res.status, 201, "{}", res.body);
    (res.cookie(), res.body)
}

async fn switch(app: &TestApp, cookie: &str, role: &str) -> common::TestResponse {
    app.send(
        "POST",
        "/api/demo/switch",
        Some(json!({ "role": role })),
        Some(cookie),
    )
    .await
}

async fn register(app: &TestApp, role: &str) -> String {
    app.send(
        "POST",
        "/api/auth/register",
        Some(json!({
            "full_name": "Pengunjung Biasa",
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

async fn board_ids(app: &TestApp, cookie: &str) -> Vec<i64> {
    // Papan diurutkan terbaru dulu; Salinan Demo baru pasti di halaman pertama bila bocor.
    let page = app.send("GET", "/api/briefs", None, Some(cookie)).await.body;
    page["items"]
        .as_array()
        .unwrap()
        .iter()
        .map(|i| i["id"].as_i64().unwrap())
        .collect()
}

#[tokio::test]
async fn two_visitors_get_separate_copies_hidden_from_public_board() {
    let app = common::app().await;
    let (a, a_body) = start_demo(&app).await;
    let (b, b_body) = start_demo(&app).await;
    let a_brief = a_body["brief_id"].as_i64().unwrap();
    let b_brief = b_body["brief_id"].as_i64().unwrap();
    assert_ne!(a_brief, b_brief);
    assert_eq!(a_body["redirect"], format!("/briefs/{a_brief}"));

    // Pemilik melihat Brief, gambar referensi, dan 3 Penawarannya; pengunjung lain tidak melihatnya sama sekali.
    let own = app
        .send("GET", &format!("/api/briefs/{a_brief}"), None, Some(&a))
        .await;
    assert_eq!(own.status, 200, "{}", own.body);
    assert_eq!(own.body["offers"].as_array().unwrap().len(), 3);
    assert_eq!(own.body["images"].as_array().unwrap().len(), 1);
    assert!(own.body["images"][0]["url"].as_str().is_some());
    assert!(own.body["images"][0]["thumbnail_url"].as_str().is_some());
    let other = app
        .send("GET", &format!("/api/briefs/{a_brief}"), None, Some(&b))
        .await;
    assert_eq!(other.status, 404);

    // Papan publik (dilihat Freelancer biasa) tidak memuat Brief Salinan Demo.
    let freelancer = register(&app, "freelancer").await;
    let board = board_ids(&app, &freelancer).await;
    assert!(!board.contains(&a_brief) && !board.contains(&b_brief));
    let direct = app
        .send("GET", &format!("/api/briefs/{a_brief}"), None, Some(&freelancer))
        .await;
    assert_eq!(direct.status, 404);

    // Akun Salinan Demo tidak bisa menawar Brief sungguhan, agar penghapusan 24 jam tidak menyentuh data orang lain.
    let real_client = register(&app, "client").await;
    app.llm.set(Some(
        json!({"is_ghostwriting": false, "ghostwriting_reason": null, "missing_items": []}).to_string(),
    ));
    let real_brief = app
        .send(
            "POST",
            "/api/briefs",
            Some(json!({
                "category": "graphic_design",
                "title": "Logo toko roti",
                "description": "Butuh logo toko roti rumahan dengan nuansa hangat dan sederhana.",
                "budget": 1_000_000,
                "deadline": "2026-12-30",
                "city": "Malang",
            })),
            Some(&real_client),
        )
        .await;
    assert_eq!(real_brief.status, 201, "{}", real_brief.body);
    let offer_id = own.body["offers"][0]["id"].as_i64().unwrap();
    app.send(
        "POST",
        &format!("/api/briefs/{a_brief}/offers/{offer_id}/select"),
        None,
        Some(&a),
    )
    .await;
    let demo_freelancer = switch(&app, &a, "freelancer").await.cookie();
    let cross = app
        .send(
            "POST",
            &format!("/api/briefs/{}/offers", real_brief.body["id"]),
            Some(json!({
                "price": 1_000_000,
                "duration_days": 7,
                "revision_quota": 3,
                "extra_revision_price": 100_000,
                "note": "Siap mengerjakan.",
                "portfolio_url": "https://example.com"
            })),
            Some(&demo_freelancer),
        )
        .await;
    assert_eq!(cross.status, 404, "{}", cross.body);
}

#[tokio::test]
async fn switch_moves_between_client_and_selected_freelancer() {
    let app = common::app().await;
    let (client, body) = start_demo(&app).await;
    let brief_id = body["brief_id"].as_i64().unwrap();

    let early = switch(&app, &client, "freelancer").await;
    assert_eq!(early.status, 409, "{}", early.body);

    let state = app.send("GET", "/api/demo", None, Some(&client)).await;
    assert_eq!(state.status, 200);
    assert_eq!(state.body["role"], "client");
    assert_eq!(state.body["project_id"], Value::Null);

    let brief = app
        .send("GET", &format!("/api/briefs/{brief_id}"), None, Some(&client))
        .await;
    let offer_id = brief.body["offers"][1]["id"].as_i64().unwrap();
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
    let client_link = selected.body["client_link"].as_str().unwrap().to_owned();

    let to_freelancer = switch(&app, &client, "freelancer").await;
    assert_eq!(to_freelancer.status, 200, "{}", to_freelancer.body);
    assert_eq!(to_freelancer.body["redirect"], format!("/projects/{project_id}"));
    let freelancer = to_freelancer.cookie();
    let project = app
        .send("GET", &format!("/api/projects/{project_id}"), None, Some(&freelancer))
        .await;
    assert_eq!(project.status, 200, "{}", project.body);

    let state = app.send("GET", "/api/demo", None, Some(&freelancer)).await;
    assert_eq!(state.body["role"], "freelancer");
    assert_eq!(state.body["client_link"], client_link.as_str());

    let back = switch(&app, &freelancer, "client").await;
    assert_eq!(back.status, 200, "{}", back.body);
    assert_eq!(back.body["redirect"], client_link.as_str());

    // Akun biasa tidak punya Salinan Demo.
    let normal = register(&app, "client").await;
    assert_eq!(app.send("GET", "/api/demo", None, Some(&normal)).await.status, 404);
    assert_eq!(switch(&app, &normal, "freelancer").await.status, 404);
}

async fn object_exists(app: &TestApp, key: &str) -> bool {
    app.state
        .s3
        .head_object()
        .bucket(&app.state.bucket)
        .key(key)
        .send()
        .await
        .is_ok()
}

#[tokio::test]
async fn copies_past_expiry_are_deleted_with_their_objects() {
    let app = common::app().await;
    let (_old, old_body) = start_demo(&app).await;
    let (_fresh, fresh_body) = start_demo(&app).await;
    let old_brief = old_body["brief_id"].as_i64().unwrap();
    let fresh_brief = fresh_body["brief_id"].as_i64().unwrap();

    let old_keys: Vec<String> = sqlx::query_scalar(
        "SELECT k FROM (
           SELECT p.image_key AS k FROM portfolio_items p JOIN offers o ON o.freelancer_id = p.user_id
             WHERE o.brief_id = $1 AND p.image_key IS NOT NULL
           UNION ALL
           SELECT bi.original_key FROM brief_images bi WHERE bi.brief_id = $1
           UNION ALL
           SELECT bi.thumbnail_key FROM brief_images bi WHERE bi.brief_id = $1
         ) keys",
    )
    .bind(old_brief)
    .fetch_all(&app.state.db)
    .await
    .unwrap();
    assert_eq!(old_keys.len(), 5);
    assert!(object_exists(&app, &old_keys[0]).await);
    assert!(object_exists(&app, &old_keys[3]).await);

    sqlx::query(
        "UPDATE demo_copies SET expires_at = now() - interval '1 hour'
         WHERE id = (SELECT u.demo_copy_id FROM briefs b JOIN users u ON u.id = b.client_id WHERE b.id = $1)",
    )
    .bind(old_brief)
    .execute(&app.state.db)
    .await
    .unwrap();

    sealed_api::demo::purge_expired(&app.state).await.unwrap();

    let remaining: Vec<i64> = sqlx::query_scalar("SELECT id FROM briefs WHERE id = ANY($1)")
        .bind(vec![old_brief, fresh_brief])
        .fetch_all(&app.state.db)
        .await
        .unwrap();
    assert_eq!(remaining, vec![fresh_brief]);
    for key in &old_keys {
        assert!(!object_exists(&app, key).await, "{key} masih ada");
    }
}

#[tokio::test]
async fn seed_accounts_are_reset_by_the_same_seed_function() {
    let app = common::app().await;
    sealed_api::demo::reset_seed(&app.state).await.unwrap();
    sealed_api::demo::reset_seed(&app.state).await.unwrap();

    let login = app
        .send(
            "POST",
            "/api/auth/login",
            Some(json!({ "email": sealed_api::demo::SEED_CLIENT_EMAIL, "password": sealed_api::demo::SEED_PASSWORD })),
            None,
        )
        .await;
    assert_eq!(login.status, 200, "{}", login.body);
    let client = login.cookie();

    let mine = app.send("GET", "/api/briefs", None, Some(&client)).await;
    let items = mine.body["items"].as_array().unwrap();
    assert_eq!(items.len(), 1, "reset tidak boleh menggandakan Brief seed");
    assert_eq!(items[0]["offer_count"], 3);

    // Akun seed juga Salinan Demo (permanen): Brief-nya tidak terbuka untuk akun biasa.
    let freelancer = register(&app, "freelancer").await;
    let hidden = app
        .send("GET", &format!("/api/briefs/{}", items[0]["id"]), None, Some(&freelancer))
        .await;
    assert_eq!(hidden.status, 404);
}

#[tokio::test]
async fn demo_hint_cookie_is_set_on_demo_and_cleared_on_logout_and_register() {
    let app = common::app().await;
    let start_res = app.send("POST", "/api/demo", None, None).await;
    assert_eq!(start_res.status, 201);
    assert!(start_res
        .set_cookies
        .iter()
        .any(|c| c.starts_with("sealed_demo=1")));
    let demo_cookie = start_res.cookie();

    let logout_res = app
        .send("POST", "/api/auth/logout", None, Some(&demo_cookie))
        .await;
    assert_eq!(logout_res.status, 204);
    assert!(logout_res
        .set_cookies
        .iter()
        .any(|c| c.starts_with("sealed_demo=;") && c.contains("Max-Age=0")));

    let reg_res = app
        .send(
            "POST",
            "/api/auth/register",
            Some(json!({
                "full_name": "Akun Biasa",
                "email": common::unique_email(),
                "phone": "081234567890",
                "password": "secret-123",
                "password_confirmation": "secret-123",
                "role": "client"
            })),
            None,
        )
        .await;
    assert_eq!(reg_res.status, 201);
    assert!(reg_res
        .set_cookies
        .iter()
        .any(|c| c.starts_with("sealed_demo=;") && c.contains("Max-Age=0")));
}
