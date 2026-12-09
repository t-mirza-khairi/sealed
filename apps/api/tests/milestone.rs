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

async fn account(app: &TestApp, role: &str) -> String {
    app.send(
        "POST",
        "/api/auth/register",
        Some(json!({
            "full_name": "Raka Pratama",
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

struct Project {
    id: i64,
    token: String,
    cookie: String,
    /// Id Milestone konsep dan final.
    milestones: Vec<i64>,
}

/// Proyek jalur pintas dengan Kontrak yang sudah disetujui Klien.
async fn approved_project(app: &TestApp) -> Project {
    approved_project_priced(app, 1_000_000).await
}

async fn approved_project_priced(app: &TestApp, price: i64) -> Project {
    let cookie = account(app, "freelancer").await;
    let res = app
        .send(
            "POST",
            "/api/projects",
            Some(json!({
                "name": "Logo Kopi Senja",
                "category": "graphic_design",
                "client_name": "Kopi Senja",
                "price": price,
            })),
            Some(&cookie),
        )
        .await;
    let id = res.body["id"].as_i64().unwrap();
    let token = res.body["client_link"]
        .as_str()
        .unwrap()
        .strip_prefix("/p/")
        .unwrap()
        .to_owned();
    app.send(
        "POST",
        &format!("/api/projects/{id}/contract/send"),
        None,
        Some(&cookie),
    )
    .await;
    let res = app
        .send(
            "POST",
            &format!("/api/p/{token}/contract/approve"),
            Some(json!({ "name": "Budi" })),
            None,
        )
        .await;
    assert_eq!(res.status, 200, "{}", res.body);
    let res = app
        .send("GET", &format!("/api/projects/{id}"), None, Some(&cookie))
        .await;
    let milestones = res.body["milestones"]
        .as_array()
        .unwrap()
        .iter()
        .map(|m| m["id"].as_i64().unwrap())
        .collect();
    Project {
        id,
        token,
        cookie,
        milestones,
    }
}

/// Unggah byte mentah sebagai satu file; kembalikan status dan body.
async fn upload(
    app: &TestApp,
    cookie: &str,
    project: i64,
    milestone: i64,
    name: &str,
    bytes: Vec<u8>,
) -> (u16, Value) {
    let req = Request::builder()
        .method("POST")
        .uri(format!(
            "/api/projects/{project}/milestones/{milestone}/files?name={name}"
        ))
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
async fn image_upload_gives_client_a_small_watermarked_preview() {
    let app = common::app().await;
    let p = approved_project(&app).await;
    let (status, body) = upload(
        &app,
        &p.cookie,
        p.id,
        p.milestones[0],
        "concept-1.png",
        fixture("concept-1.png"),
    )
    .await;
    assert_eq!(status, 201, "{body}");

    let (status, body) = app.get(&format!("/api/p/{}", p.token)).await;
    assert_eq!(status, 200, "{body}");
    let file = &body["milestones"][0]["files"][0];
    assert_eq!(file["name"], "concept-1.png");
    assert_eq!(file["kind"], "image");
    let url = file["preview_url"].as_str().unwrap();
    // Presigned URL berumur pendek.
    let expires: u32 = url
        .split("X-Amz-Expires=")
        .nth(1)
        .unwrap()
        .split('&')
        .next()
        .unwrap()
        .parse()
        .unwrap();
    assert!(expires <= 900, "umur URL {expires} detik");

    let res = reqwest::get(url).await.unwrap();
    assert_eq!(res.status(), 200);
    let preview = image::load_from_memory(&res.bytes().await.unwrap())
        .unwrap()
        .to_rgb8();
    // Asli 1200×1200; preview dikecilkan.
    assert!(preview.width() <= 800 && preview.height() <= 800);
    // Latar transparan asli menjadi putih; watermark menggelapkan sebagian latar itu.
    let corner = (0..120).flat_map(|x| (0..120).map(move |y| (x, y)));
    let marked = corner
        .filter(|&(x, y)| preview.get_pixel(x, y).0.iter().all(|&c| c < 220))
        .count();
    assert!(
        marked > 100,
        "watermark tidak terlihat di pojok ({marked} piksel)"
    );
}

#[tokio::test]
async fn upload_rejects_unsupported_fake_and_oversized_files() {
    let app = common::app().await;
    let p = approved_project(&app).await;
    let concept = p.milestones[0];
    let cases = [
        ("notes.txt", b"halo".to_vec(), 415),
        ("not-an-image.png", fixture("not-an-image.png"), 400),
        ("logo.svg", b"<svg></svg>".to_vec(), 400), // lampiran hanya di Milestone final
        ("big.png", vec![0u8; 20 * 1024 * 1024 + 1], 413),
    ];
    for (name, bytes, want) in cases {
        let (status, body) = upload(&app, &p.cookie, p.id, concept, name, bytes).await;
        assert_eq!(status, want, "{name}: {body}");
    }
    let final_ = p.milestones[1];
    let (status, body) = upload(
        &app,
        &p.cookie,
        p.id,
        final_,
        "fake.pdf",
        b"bukan pdf".to_vec(),
    )
    .await;
    assert_eq!(status, 400, "{body}");
}

#[tokio::test]
async fn attachment_shows_to_client_as_locked_name_without_url() {
    let app = common::app().await;
    let p = approved_project(&app).await;
    let (status, body) = upload(
        &app,
        &p.cookie,
        p.id,
        p.milestones[1],
        "logo.pdf",
        b"%PDF-1.7 isi".to_vec(),
    )
    .await;
    assert_eq!(status, 201, "{body}");
    let (_, body) = app.get(&format!("/api/p/{}", p.token)).await;
    assert_eq!(
        body["milestones"][1]["files"][0],
        json!({ "id": body["milestones"][1]["files"][0]["id"], "name": "logo.pdf", "kind": "attachment", "locked": true })
    );
    assert!(!body.to_string().contains("original"), "{body}");
}

#[tokio::test]
async fn upload_needs_approved_contract_and_project_owner() {
    let app = common::app().await;
    let cookie = account(&app, "freelancer").await;
    let res = app
        .send(
            "POST",
            "/api/projects",
            Some(json!({ "name": "Logo", "category": "graphic_design", "client_name": "K", "price": 100_000 })),
            Some(&cookie),
        )
        .await;
    let id = res.body["id"].as_i64().unwrap();
    let milestone = app
        .send("GET", &format!("/api/projects/{id}"), None, Some(&cookie))
        .await
        .body["milestones"][0]["id"]
        .as_i64()
        .unwrap();
    let (status, _) = upload(
        &app,
        &cookie,
        id,
        milestone,
        "a.png",
        fixture("concept-1.png"),
    )
    .await;
    assert_eq!(status, 409);

    let p = approved_project(&app).await;
    let other = account(&app, "freelancer").await;
    let (status, _) = upload(
        &app,
        &other,
        p.id,
        p.milestones[0],
        "a.png",
        fixture("concept-1.png"),
    )
    .await;
    assert_eq!(status, 404);
    // Milestone proyek lain lewat id proyek sendiri juga tidak bisa.
    let (status, _) = upload(
        &app,
        &cookie,
        id,
        p.milestones[0],
        "a.png",
        fixture("concept-1.png"),
    )
    .await;
    assert_eq!(status, 404);
    let submit = format!(
        "/api/projects/{}/milestones/{}/submit",
        p.id, p.milestones[0]
    );
    assert_eq!(
        app.send("POST", &submit, None, Some(&other)).await.status,
        404
    );
}

#[tokio::test]
async fn submit_moves_milestone_to_submitted_and_locks_upload() {
    let app = common::app().await;
    let p = approved_project(&app).await;
    let m = p.milestones[0];
    let submit = format!("/api/projects/{}/milestones/{m}/submit", p.id);
    // Belum ada hasil.
    assert_eq!(
        app.send("POST", &submit, None, Some(&p.cookie))
            .await
            .status,
        409
    );

    let (status, _) = upload(&app, &p.cookie, p.id, m, "c.png", fixture("concept-2.png")).await;
    assert_eq!(status, 201);
    let res = app.send("POST", &submit, None, Some(&p.cookie)).await;
    assert_eq!(res.status, 200, "{}", res.body);
    let (_, body) = app.get(&format!("/api/p/{}", p.token)).await;
    assert_eq!(body["milestones"][0]["status"], "submitted");
    assert_eq!(body["milestones"][1]["status"], "in_progress");

    assert_eq!(
        app.send("POST", &submit, None, Some(&p.cookie))
            .await
            .status,
        409
    );
    let (status, _) = upload(&app, &p.cookie, p.id, m, "d.png", fixture("concept-3.png")).await;
    assert_eq!(status, 409);
}

#[tokio::test]
async fn upload_writes_file_uploaded_event_with_original_sha256() {
    let app = common::app().await;
    let p = approved_project(&app).await;
    let bytes = fixture("product-photo.jpg");
    let (status, _) = upload(
        &app,
        &p.cookie,
        p.id,
        p.milestones[0],
        "foto.jpg",
        bytes.clone(),
    )
    .await;
    assert_eq!(status, 201);
    // Paket Bukti belum punya endpoint (tiket #13), jadi peristiwa dibaca dari tabelnya.
    let row = sqlx::query!(
        "SELECT kind, payload FROM evidence_logs WHERE project_id = $1 ORDER BY id DESC LIMIT 1",
        p.id,
    )
    .fetch_one(&app.state.db)
    .await
    .unwrap();
    assert_eq!(row.kind, "file_uploaded");
    let payload: Value = serde_json::from_str(&row.payload).unwrap();
    use sha2::Digest;
    let expected: String = sha2::Sha256::digest(&bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect();
    assert_eq!(payload["sha256"], expected);
    assert_eq!(payload["name"], "foto.jpg");
}

#[tokio::test]
async fn upload_stores_file_before_locking_milestone_and_rechecks_status() {
    let app = common::app().await;
    let p = approved_project(&app).await;
    let m = p.milestones[0];
    // Tahan kunci Milestone seperti "Kirim milestone" yang sedang berjalan.
    let mut held = app.state.db.begin().await.unwrap();
    sqlx::query!("SELECT id FROM milestones WHERE id = $1 FOR UPDATE", m)
        .fetch_one(&mut *held)
        .await
        .unwrap();

    let task = {
        let (app, cookie, id) = (app.clone(), p.cookie.clone(), p.id);
        tokio::spawn(async move {
            upload(&app, &cookie, id, m, "c.png", fixture("concept-1.png")).await
        })
    };

    // File asli sudah sampai di Garage walau kunci Milestone masih dipegang pihak lain:
    // pemrosesan tidak menunggu, apalagi menahan, koneksi DB.
    let prefix = format!("original/{}/{m}/", p.id);
    let mut stored = false;
    for _ in 0..100 {
        let list = app
            .state
            .s3
            .list_objects_v2()
            .bucket(&app.state.bucket)
            .prefix(&prefix)
            .send()
            .await
            .unwrap();
        if list.key_count().unwrap_or(0) > 0 {
            stored = true;
            break;
        }
        tokio::time::sleep(std::time::Duration::from_millis(100)).await;
    }
    assert!(
        stored,
        "file asli belum dikirim ke Garage saat baris Milestone dikunci"
    );
    assert!(!task.is_finished());

    sqlx::query!("UPDATE milestones SET status = 'submitted' WHERE id = $1", m)
        .execute(&mut *held)
        .await
        .unwrap();
    held.commit().await.unwrap();

    let (status, body) = task.await.unwrap();
    assert_eq!(status, 409, "{body}");
    assert!(body["message"].is_string());
    let (_, body) = app.get(&format!("/api/p/{}", p.token)).await;
    assert_eq!(body["milestones"][0]["files"].as_array().unwrap().len(), 0);
}

/// Unggah satu gambar lalu "Kirim milestone"; kembalikan id file-nya.
async fn submit_with_image(app: &TestApp, p: &Project, milestone: i64) -> i64 {
    let (status, body) = upload(
        app,
        &p.cookie,
        p.id,
        milestone,
        "c.png",
        fixture("concept-1.png"),
    )
    .await;
    assert_eq!(status, 201, "{body}");
    let submit = format!("/api/projects/{}/milestones/{milestone}/submit", p.id);
    assert_eq!(
        app.send("POST", &submit, None, Some(&p.cookie))
            .await
            .status,
        200
    );
    body["id"].as_i64().unwrap()
}

fn approve_path(p: &Project, milestone: i64) -> String {
    format!("/api/p/{}/milestones/{milestone}/approve", p.token)
}

#[tokio::test]
async fn approving_concept_with_chosen_image_issues_one_invoice_for_both_sides() {
    let app = common::app().await;
    let p = approved_project(&app).await;
    let concept = p.milestones[0];
    let file = submit_with_image(&app, &p, concept).await;

    let res = app
        .send(
            "POST",
            &approve_path(&p, concept),
            Some(json!({ "selected_file_id": file })),
            None,
        )
        .await;
    assert_eq!(res.status, 200, "{}", res.body);
    let m = &res.body["milestones"][0];
    assert_eq!(m["status"], "approved");
    assert_eq!(m["selected_file_id"], file);
    // Harga 1.000.000, Konsep 50%.
    assert_eq!(
        m["invoices"],
        json!([{ "id": m["invoices"][0]["id"], "amount": 500_000, "status": "unpaid" }])
    );
    assert_eq!(res.body["milestones"][1]["invoices"], json!([]));

    let freelancer = app
        .send(
            "GET",
            &format!("/api/projects/{}", p.id),
            None,
            Some(&p.cookie),
        )
        .await;
    assert_eq!(freelancer.body["milestones"][0]["invoices"], m["invoices"]);
    let (_, client) = app.get(&format!("/api/p/{}", p.token)).await;
    assert_eq!(client["milestones"][0]["invoices"], m["invoices"]);

    // Persetujuan kedua ditolak dan tidak menerbitkan Tagihan lagi.
    let again = app
        .send(
            "POST",
            &approve_path(&p, concept),
            Some(json!({ "selected_file_id": file })),
            None,
        )
        .await;
    assert_eq!(again.status, 409);
    let (_, client) = app.get(&format!("/api/p/{}", p.token)).await;
    assert_eq!(
        client["milestones"][0]["invoices"]
            .as_array()
            .unwrap()
            .len(),
        1
    );
}

#[tokio::test]
async fn approval_is_rejected_outside_submitted_or_without_valid_concept_choice() {
    let app = common::app().await;
    let p = approved_project(&app).await;
    let (concept, final_) = (p.milestones[0], p.milestones[1]);
    let none = json!({ "selected_file_id": null });

    // Masih `in_progress`.
    let res = app
        .send("POST", &approve_path(&p, final_), Some(none.clone()), None)
        .await;
    assert_eq!(res.status, 409, "{}", res.body);

    let file = submit_with_image(&app, &p, concept).await;
    let other = submit_with_image(&app, &p, final_).await;
    let cases = [
        (concept, none.clone()),                         // konsep tanpa pilihan
        (concept, json!({ "selected_file_id": other })), // gambar Milestone lain
        (final_, json!({ "selected_file_id": other })),  // bukan Milestone konsep
    ];
    for (m, body) in cases {
        let res = app
            .send("POST", &approve_path(&p, m), Some(body.clone()), None)
            .await;
        assert_eq!(res.status, 400, "{body}: {}", res.body);
    }
    let (_, client) = app.get(&format!("/api/p/{}", p.token)).await;
    assert_eq!(client["milestones"][0]["status"], "submitted");
    assert_eq!(client["milestones"][0]["invoices"], json!([]));

    // Token salah atau Milestone proyek lain.
    let res = app
        .send(
            "POST",
            &format!("/api/p/salah/milestones/{concept}/approve"),
            Some(none.clone()),
            None,
        )
        .await;
    assert_eq!(res.status, 404);
    let q = approved_project(&app).await;
    let res = app
        .send(
            "POST",
            &approve_path(&q, concept),
            Some(json!({ "selected_file_id": file })),
            None,
        )
        .await;
    assert_eq!(res.status, 404);
}

#[tokio::test]
async fn approved_milestone_is_locked_and_next_one_proceeds_while_invoice_unpaid() {
    let app = common::app().await;
    // Harga ganjil: 50% dibulatkan ke bawah, sisanya masuk Tagihan final.
    let p = approved_project_priced(&app, 1_000_001).await;
    let (concept, final_) = (p.milestones[0], p.milestones[1]);
    let file = submit_with_image(&app, &p, concept).await;
    let res = app
        .send(
            "POST",
            &approve_path(&p, concept),
            Some(json!({ "selected_file_id": file })),
            None,
        )
        .await;
    assert_eq!(res.status, 200, "{}", res.body);

    let (status, _) = upload(
        &app,
        &p.cookie,
        p.id,
        concept,
        "x.png",
        fixture("concept-2.png"),
    )
    .await;
    assert_eq!(status, 409);
    let submit = format!("/api/projects/{}/milestones/{concept}/submit", p.id);
    assert_eq!(
        app.send("POST", &submit, None, Some(&p.cookie))
            .await
            .status,
        409
    );

    // Tagihan konsep masih `unpaid`, Milestone final tetap bisa dikerjakan dan disetujui.
    submit_with_image(&app, &p, final_).await;
    let res = app
        .send("POST", &approve_path(&p, final_), Some(json!({})), None)
        .await;
    assert_eq!(res.status, 200, "{}", res.body);
    let amounts: Vec<_> = res.body["milestones"]
        .as_array()
        .unwrap()
        .iter()
        .map(|m| {
            (
                m["invoices"][0]["amount"].clone(),
                m["invoices"][0]["status"].clone(),
            )
        })
        .collect();
    assert_eq!(
        amounts,
        [
            (json!(500_000), json!("unpaid")),
            (json!(500_001), json!("unpaid"))
        ]
    );
    assert_eq!(res.body["milestones"][1]["selected_file_id"], Value::Null);
}
