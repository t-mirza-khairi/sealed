//! Gambar referensi Brief (issue #154) lewat router Axum terhadap Postgres dan Garage asli.

mod common;

use axum::{
    body::Body,
    http::{header, Request},
};
use common::TestApp;
use http_body_util::BodyExt;
use serde_json::{json, Value};
use tower::ServiceExt;

const IMAGES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/fixtures/images");

fn fixture(name: &str) -> Vec<u8> {
    std::fs::read(format!("{IMAGES}/{name}")).unwrap()
}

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

async fn upload(app: &TestApp, cookie: &str, name: &str, bytes: Vec<u8>) -> (u16, Value) {
    let req = Request::builder()
        .method("POST")
        .uri(format!("/api/briefs/images?name={name}"))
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

async fn upload_ok(app: &TestApp, cookie: &str, name: &str) -> i64 {
    let (status, body) = upload(app, cookie, name, fixture(name)).await;
    assert_eq!(status, 201, "{name}: {body}");
    body["id"].as_i64().unwrap()
}

fn brief(title: &str, image_ids: Option<Vec<i64>>) -> Value {
    let mut b = json!({
        "category": "graphic_design",
        "title": title,
        "description": "Butuh logo baru untuk kedai kopi kecil di Malang. Nuansa hangat, ada unsur biji kopi.",
        "budget": 1_500_000,
        "deadline": "2026-12-20",
        "city": "Malang",
    });
    if let Some(ids) = image_ids {
        b["image_ids"] = json!(ids);
    }
    b
}

fn ai_says_complete(app: &TestApp) {
    app.llm.set(Some(
        json!({ "is_ghostwriting": false, "ghostwriting_reason": null, "missing_items": [] })
            .to_string(),
    ));
}

async fn fetch(url: &str) -> Vec<u8> {
    let res = reqwest::get(url).await.unwrap();
    assert_eq!(res.status(), 200, "{url}");
    res.bytes().await.unwrap().to_vec()
}

#[tokio::test]
async fn upload_accepts_only_client_png_or_jpg_within_size() {
    let app = common::app().await;
    let client = register(&app, "client").await;
    let freelancer = register(&app, "freelancer").await;

    let (status, _) = upload(&app, &freelancer, "kopi.png", fixture("concept-1.png")).await;
    assert_eq!(status, 403);

    let cases = [
        ("notes.txt", b"halo".to_vec(), 415),
        ("moodboard.pdf", b"%PDF-1.7".to_vec(), 415),
        ("not-an-image.png", fixture("not-an-image.png"), 400),
        ("empty.png", vec![], 400),
        ("big.png", vec![0u8; 20 * 1024 * 1024 + 1], 413),
    ];
    for (name, bytes, want) in cases {
        let (status, body) = upload(&app, &client, name, bytes).await;
        assert_eq!(status, want, "{name}: {body}");
    }

    let (status, body) = upload(&app, &client, "logo-lama.png", fixture("concept-1.png")).await;
    assert_eq!(status, 201, "{body}");
    assert_eq!(
        fetch(body["url"].as_str().unwrap()).await,
        fixture("concept-1.png")
    );
    let thumb = fetch(body["thumbnail_url"].as_str().unwrap()).await;
    let img = image::load_from_memory(&thumb).unwrap();
    assert!(
        img.width().max(img.height()) <= 600,
        "thumbnail {}x{}",
        img.width(),
        img.height()
    );
}

#[tokio::test]
async fn posted_brief_shows_thumbnail_on_board_and_gallery_on_detail() {
    let app = common::app().await;
    let client = register(&app, "client").await;
    let freelancer = register(&app, "freelancer").await;
    ai_says_complete(&app);

    let ids = vec![
        upload_ok(&app, &client, "product-photo.jpg").await,
        upload_ok(&app, &client, "concept-1.png").await,
        upload_ok(&app, &client, "concept-2.png").await,
    ];
    let title = format!("Logo bergambar {}", common::unique_email());
    let posted = app
        .send(
            "POST",
            "/api/briefs",
            Some(brief(&title, Some(ids.clone()))),
            Some(&client),
        )
        .await;
    assert_eq!(posted.status, 201, "{}", posted.body);
    let posted_ids: Vec<i64> = posted.body["images"]
        .as_array()
        .unwrap()
        .iter()
        .map(|i| i["id"].as_i64().unwrap())
        .collect();
    assert_eq!(posted_ids, ids);
    let brief_id = posted.body["id"].as_i64().unwrap();

    let plain_title = format!("Logo tanpa gambar {}", common::unique_email());
    let plain = app
        .send(
            "POST",
            "/api/briefs",
            Some(brief(&plain_title, None)),
            Some(&client),
        )
        .await;
    assert_eq!(plain.status, 201, "{}", plain.body);
    assert_eq!(plain.body["images"], json!([]));

    // Daftar milik Klien hanya berisi Brief-nya sendiri, jadi tidak tergeser Brief tes lain
    // ke halaman berikutnya.
    let board = app.send("GET", "/api/briefs", None, Some(&client)).await;
    assert_eq!(board.status, 200);
    let find = |t: &str| {
        board.body["items"]
            .as_array()
            .unwrap()
            .iter()
            .find(|b| b["title"] == t)
            .cloned()
            .unwrap()
    };
    let card = find(&title);
    let thumb = fetch(card["thumbnail_url"].as_str().unwrap()).await;
    let img = image::load_from_memory(&thumb).unwrap();
    assert!(img.width().max(img.height()) <= 600);
    assert_ne!(
        thumb,
        fixture("product-photo.jpg"),
        "daftar tidak boleh memuat file asli"
    );
    assert_eq!(find(&plain_title)["thumbnail_url"], Value::Null);

    let detail = app
        .send(
            "GET",
            &format!("/api/briefs/{brief_id}"),
            None,
            Some(&freelancer),
        )
        .await;
    assert_eq!(detail.status, 200, "{}", detail.body);
    let images = detail.body["images"].as_array().unwrap();
    assert_eq!(images.len(), 3);
    assert_eq!(images[0]["id"], ids[0]);
    assert_eq!(
        fetch(images[0]["url"].as_str().unwrap()).await,
        fixture("product-photo.jpg")
    );
    assert_eq!(
        fetch(images[2]["url"].as_str().unwrap()).await,
        fixture("concept-2.png")
    );
}

#[tokio::test]
async fn post_rejects_too_many_foreign_reused_or_duplicate_images() {
    let app = common::app().await;
    let client = register(&app, "client").await;
    let other = register(&app, "client").await;
    ai_says_complete(&app);

    let mut ids = Vec::new();
    for _ in 0..4 {
        ids.push(upload_ok(&app, &client, "concept-3.png").await);
    }
    let foreign = upload_ok(&app, &other, "concept-1.png").await;

    for (case, image_ids) in [
        ("4 gambar", ids.clone()),
        ("gambar Klien lain", vec![foreign]),
        ("id ganda", vec![ids[0], ids[0]]),
        ("id tidak ada", vec![i64::MAX]),
    ] {
        let r = app
            .send(
                "POST",
                "/api/briefs",
                Some(brief("Logo kopi", Some(image_ids))),
                Some(&client),
            )
            .await;
        assert_eq!(r.status, 400, "{case}: {}", r.body);
    }
    assert_eq!(
        app.llm.calls(),
        0,
        "input gambar salah tidak boleh memakai kuota AI"
    );

    let first = app
        .send(
            "POST",
            "/api/briefs",
            Some(brief("Logo kopi", Some(vec![ids[0]]))),
            Some(&client),
        )
        .await;
    assert_eq!(first.status, 201, "{}", first.body);
    let reused = app
        .send(
            "POST",
            "/api/briefs",
            Some(brief("Logo kopi lagi", Some(vec![ids[0]]))),
            Some(&client),
        )
        .await;
    assert_eq!(
        reused.status, 400,
        "gambar sudah menempel ke Brief lain: {}",
        reused.body
    );
}

#[tokio::test]
async fn draft_keeps_images_when_omitted_and_replaces_them_when_sent() {
    let app = common::app().await;
    let client = register(&app, "client").await;
    app.llm.set(Some(
        json!({
            "is_ghostwriting": false,
            "ghostwriting_reason": null,
            "missing_items": ["usage_rights"]
        })
        .to_string(),
    ));

    let a = upload_ok(&app, &client, "concept-1.png").await;
    let b = upload_ok(&app, &client, "concept-2.png").await;
    let draft = app
        .send(
            "POST",
            "/api/briefs",
            Some(brief("Logo kopi draft", Some(vec![a, b]))),
            Some(&client),
        )
        .await;
    assert_eq!(draft.status, 200, "{}", draft.body);
    assert_eq!(draft.body["status"], "draft");
    assert_eq!(draft.body["images"].as_array().unwrap().len(), 2);
    let draft_id = draft.body["id"].as_i64().unwrap();

    // Kirim ulang tanpa image_ids: gambar draft dipertahankan.
    let mut again = brief("Logo kopi draft", None);
    again["brief_id"] = json!(draft_id);
    let kept = app
        .send("POST", "/api/briefs", Some(again.clone()), Some(&client))
        .await;
    assert_eq!(kept.status, 200, "{}", kept.body);
    let kept_ids: Vec<i64> = kept.body["images"]
        .as_array()
        .unwrap()
        .iter()
        .map(|i| i["id"].as_i64().unwrap())
        .collect();
    assert_eq!(kept_ids, vec![a, b]);

    // Urutan baru dan satu gambar dilepas; gambar draft sendiri boleh dikirim ulang.
    again["image_ids"] = json!([b]);
    again["confirm"] = json!(true);
    let posted = app
        .send("POST", "/api/briefs", Some(again), Some(&client))
        .await;
    assert_eq!(posted.status, 201, "{}", posted.body);
    let posted_ids: Vec<i64> = posted.body["images"]
        .as_array()
        .unwrap()
        .iter()
        .map(|i| i["id"].as_i64().unwrap())
        .collect();
    assert_eq!(posted_ids, vec![b]);

    // Gambar yang dilepas kembali bebas dipakai Brief lain.
    app.llm.set(Some(
        json!({ "is_ghostwriting": false, "ghostwriting_reason": null, "missing_items": [] })
            .to_string(),
    ));
    let reuse = app
        .send(
            "POST",
            "/api/briefs",
            Some(brief("Logo kopi kedua", Some(vec![a]))),
            Some(&client),
        )
        .await;
    assert_eq!(reuse.status, 201, "{}", reuse.body);
}
