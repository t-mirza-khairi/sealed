mod common;

use axum::{
    body::Body,
    http::{header, Request},
};
use common::TestApp;
use http_body_util::BodyExt;
use serde_json::{json, Value};
use tower::ServiceExt;

async fn register(app: &TestApp, role: &str) -> (String, i64) {
    let email = common::unique_email();
    let res = app
        .send(
            "POST",
            "/api/auth/register",
            Some(json!({
                "full_name": "Dimas Ilustra",
                "email": email,
                "phone": "081234567890",
                "password": "secret-123",
                "password_confirmation": "secret-123",
                "role": role
            })),
            None,
        )
        .await;
    let cookie = res.cookie();
    let id: i64 = sqlx::query_scalar("SELECT id FROM users WHERE email = $1")
        .bind(&email)
        .fetch_one(&app.state.db)
        .await
        .unwrap();
    (cookie, id)
}

#[tokio::test]
async fn freelancer_edits_profile_and_others_can_read_it() {
    let app = common::app().await;
    let (freelancer, id) = register(&app, "freelancer").await;
    let (client, _) = register(&app, "client").await;

    let bad = app
        .send(
            "PUT",
            "/api/profile",
            Some(json!({ "full_name": "Dimas", "city": "", "category": "illustration" })),
            Some(&freelancer),
        )
        .await;
    assert_eq!(bad.status, 400);

    let as_client = app
        .send(
            "PUT",
            "/api/profile",
            Some(json!({ "full_name": "Rina", "city": "Malang", "category": "illustration" })),
            Some(&client),
        )
        .await;
    assert_eq!(as_client.status, 403);

    let saved = app
        .send(
            "PUT",
            "/api/profile",
            Some(json!({ "full_name": " Dimas Pratama ", "city": "Malang", "category": "illustration" })),
            Some(&freelancer),
        )
        .await;
    assert_eq!(saved.status, 200, "{}", saved.body);

    let own = app
        .send("GET", "/api/profile", None, Some(&freelancer))
        .await;
    assert_eq!(own.body["id"], id);
    assert_eq!(own.body["city"], "Malang");

    let seen = app
        .send(
            "GET",
            &format!("/api/freelancers/{id}"),
            None,
            Some(&client),
        )
        .await;
    assert_eq!(seen.status, 200);
    assert_eq!(seen.body["full_name"], "Dimas Pratama");
    assert_eq!(seen.body["city"], "Malang");
    assert_eq!(seen.body["category"], "illustration");
    assert_eq!(seen.body["portfolio"], json!([]));
}

const IMAGES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/fixtures/images");

fn fixture(name: &str) -> Vec<u8> {
    std::fs::read(format!("{IMAGES}/{name}")).unwrap()
}

async fn upload_portfolio(app: &TestApp, cookie: &str, name: &str, bytes: Vec<u8>) -> (u16, Value) {
    let req = Request::builder()
        .method("POST")
        .uri(format!("/api/profile/portfolio/images?name={name}"))
        .header(header::COOKIE, cookie)
        .header(header::CONTENT_TYPE, "application/octet-stream")
        .body(Body::from(bytes))
        .unwrap();
    let res = app.router().oneshot(req).await.unwrap();
    let status = res.status().as_u16();
    let bytes = res.into_body().collect().await.unwrap().to_bytes();
    (
        status,
        serde_json::from_slice(&bytes).unwrap_or(Value::Null),
    )
}

#[tokio::test]
async fn portfolio_holds_images_and_links_that_others_can_open() {
    let app = common::app().await;
    let (freelancer, id) = register(&app, "freelancer").await;
    let (client, _) = register(&app, "client").await;

    let (status, body) =
        upload_portfolio(&app, &freelancer, "kopi.png", fixture("concept-1.png")).await;
    assert_eq!(status, 201, "{body}");
    let link = app
        .send(
            "POST",
            "/api/profile/portfolio/links",
            Some(json!({ "url": "https://www.behance.net/dimas" })),
            Some(&freelancer),
        )
        .await;
    assert_eq!(link.status, 201, "{}", link.body);

    let (status, profile) = {
        let r = app
            .send(
                "GET",
                &format!("/api/freelancers/{id}"),
                None,
                Some(&client),
            )
            .await;
        (r.status, r.body)
    };
    assert_eq!(status, 200);
    let items = profile["portfolio"].as_array().unwrap();
    assert_eq!(items.len(), 2, "{profile}");
    assert_eq!(items[0]["kind"], "image");
    let res = reqwest::get(items[0]["url"].as_str().unwrap())
        .await
        .unwrap();
    assert_eq!(res.status(), 200);
    assert_eq!(
        res.bytes().await.unwrap().to_vec(),
        fixture("concept-1.png")
    );
    assert_eq!(
        items[1],
        json!({ "id": items[1]["id"], "kind": "link", "url": "https://www.behance.net/dimas" })
    );

    // Klien tidak bisa menghapus portofolio orang lain; pemiliknya bisa.
    let item = items[1]["id"].as_i64().unwrap();
    let path = format!("/api/profile/portfolio/{item}");
    assert_eq!(
        app.send("DELETE", &path, None, Some(&client)).await.status,
        403
    );
    assert_eq!(
        app.send("DELETE", &path, None, Some(&freelancer))
            .await
            .status,
        204
    );
    let r = app
        .send(
            "GET",
            &format!("/api/freelancers/{id}"),
            None,
            Some(&client),
        )
        .await;
    assert_eq!(r.body["portfolio"].as_array().unwrap().len(), 1);
}

#[tokio::test]
async fn portfolio_rejects_bad_files_and_links_like_other_uploads() {
    let app = common::app().await;
    let (freelancer, _) = register(&app, "freelancer").await;
    let cases = [
        ("notes.txt", b"halo".to_vec(), 415),
        ("logo.pdf", b"%PDF-1.7".to_vec(), 415),
        ("not-an-image.png", fixture("not-an-image.png"), 400),
        ("empty.png", vec![], 400),
        ("big.png", vec![0u8; 20 * 1024 * 1024 + 1], 413),
    ];
    for (name, bytes, want) in cases {
        let (status, body) = upload_portfolio(&app, &freelancer, name, bytes).await;
        assert_eq!(status, want, "{name}: {body}");
    }
    for url in ["", "javascript:alert(1)", "behance.net/dimas"] {
        let r = app
            .send(
                "POST",
                "/api/profile/portfolio/links",
                Some(json!({ "url": url })),
                Some(&freelancer),
            )
            .await;
        assert_eq!(r.status, 400, "{url}: {}", r.body);
    }
}

async fn create_project(app: &TestApp, cookie: &str, name: &str) -> (i64, String) {
    let res = app
        .send(
            "POST",
            "/api/projects",
            Some(json!({
                "name": name,
                "category": "illustration",
                "client_name": "Kopi Senja",
                "price": 1_000_000,
            })),
            Some(cookie),
        )
        .await;
    assert_eq!(res.status, 201, "{}", res.body);
    (
        res.body["id"].as_i64().unwrap(),
        res.body["client_link"].as_str().unwrap().to_owned(),
    )
}

#[tokio::test]
async fn freelancer_dashboard_lists_own_projects_with_status() {
    let app = common::app().await;
    let (freelancer, _) = register(&app, "freelancer").await;
    let (other, _) = register(&app, "freelancer").await;
    let (a, link_a) = create_project(&app, &freelancer, "Maskot Kopi").await;
    let (b, _) = create_project(&app, &freelancer, "Poster Kopi").await;
    create_project(&app, &other, "Bukan milikmu").await;
    let sent = app
        .send(
            "POST",
            &format!("/api/projects/{b}/contract/send"),
            None,
            Some(&freelancer),
        )
        .await;
    assert_eq!(sent.status, 200, "{}", sent.body);

    let list = app
        .send("GET", "/api/projects", None, Some(&freelancer))
        .await;
    assert_eq!(list.status, 200, "{}", list.body);
    let items = list.body.as_array().unwrap();
    let summary: Vec<_> = items
        .iter()
        .map(|p| {
            (
                p["id"].as_i64().unwrap(),
                p["contract"]["status"].as_str().unwrap(),
            )
        })
        .collect();
    assert_eq!(
        summary,
        vec![(b, "sent"), (a, "draft")],
        "proyek terbaru di atas"
    );
    assert_eq!(items[1]["client_link"], link_a);
    assert_eq!(items[1]["milestones"][0]["status"], "in_progress");

    assert_eq!(
        app.send("GET", "/api/projects", None, None).await.status,
        401
    );
}

/// Klien memposting Brief, Freelancer menawar, Klien memilih: proyek terbentuk dari Penawaran.
async fn project_from_offer(app: &TestApp, client: &str, freelancer: &str) -> (i64, String) {
    let brief = app
        .send(
            "POST",
            "/api/briefs",
            Some(json!({
                "category": "illustration",
                "title": "Maskot untuk kedai Kopi Senja",
                "description": "Butuh maskot kucing untuk kedai kopi kecil di Malang. Nuansa hangat dan ramah, dipakai di gelas dan papan nama. Mau lihat beberapa sketsa dulu.",
                "budget": 1_500_000,
                "deadline": "2026-12-20",
                "city": "Malang",
                "confirm": true,
            })),
            Some(client),
        )
        .await;
    assert_eq!(brief.status, 201, "{}", brief.body);
    let brief_id = brief.body["id"].as_i64().unwrap();
    let offer = app
        .send(
            "POST",
            &format!("/api/briefs/{brief_id}/offers"),
            Some(json!({
                "price": 1_350_000,
                "duration_days": 6,
                "revision_quota": 3,
                "extra_revision_price": 75_000,
                "note": "Tiga sketsa awal lalu satu final.",
                "portfolio_url": "https://www.behance.net/dimas",
            })),
            Some(freelancer),
        )
        .await;
    assert_eq!(offer.status, 201, "{}", offer.body);
    let offer_id = offer.body["id"].as_i64().unwrap();
    let picked = app
        .send(
            "POST",
            &format!("/api/briefs/{brief_id}/offers/{offer_id}/select"),
            None,
            Some(client),
        )
        .await;
    assert_eq!(picked.status, 201, "{}", picked.body);
    (
        picked.body["project_id"].as_i64().unwrap(),
        picked.body["client_link"].as_str().unwrap().to_owned(),
    )
}

#[tokio::test]
async fn client_dashboard_only_links_to_project_token_page() {
    let app = common::app().await;
    let (freelancer, _) = register(&app, "freelancer").await;
    let (client, _) = register(&app, "client").await;
    let (other_client, _) = register(&app, "client").await;
    project_from_offer(&app, &client, &freelancer).await; // Kontrak masih draft
    let (sent, link) = project_from_offer(&app, &client, &freelancer).await;
    let res = app
        .send(
            "POST",
            &format!("/api/projects/{sent}/contract/send"),
            None,
            Some(&freelancer),
        )
        .await;
    assert_eq!(res.status, 200, "{}", res.body);
    create_project(&app, &freelancer, "Jalur pintas tanpa akun Klien").await;

    let others = app
        .send("GET", "/api/projects", None, Some(&other_client))
        .await;
    assert_eq!(others.body, json!([]));

    let list = app.send("GET", "/api/projects", None, Some(&client)).await;
    assert_eq!(list.status, 200, "{}", list.body);
    let items = list.body.as_array().unwrap();
    assert_eq!(
        items.len(),
        1,
        "draft Kontrak belum untuk Klien: {}",
        list.body
    );
    assert_eq!(items[0]["id"], sent);
    assert_eq!(items[0]["client_link"], link);
    assert_eq!(items[0]["freelancer_name"], "Dimas Ilustra");
    assert_eq!(items[0]["contract"]["status"], "sent");

    // Aksi proyek tetap hanya lewat link itu: rute Freelancer menolak Klien.
    let token_page = app.get(&format!("/api{link}")).await;
    assert_eq!(token_page.0, 200);
    let freelancer_route = app
        .send("GET", &format!("/api/projects/{sent}"), None, Some(&client))
        .await;
    assert_eq!(freelancer_route.status, 404);
}
