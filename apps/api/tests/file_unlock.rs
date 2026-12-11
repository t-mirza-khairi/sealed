mod common;

use axum::{
    body::Body,
    http::{header, Request},
};
use common::TestApp;
use http_body_util::BodyExt;
use sealed_api::payment::Qris;
use serde_json::{json, Value};
use tower::ServiceExt;

const IMAGES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/fixtures/images");

fn fixture_bytes(name: &str) -> Vec<u8> {
    std::fs::read(format!("{IMAGES}/{name}")).unwrap()
}

struct ReadyProject {
    id: i64,
    token: String,
    cookie: String,
    concept_id: i64,
    final_id: i64,
    concept_file_id: i64,
}

async fn upload_bytes(
    app: &TestApp,
    cookie: &str,
    project_id: i64,
    milestone_id: i64,
    name: &str,
    bytes: Vec<u8>,
) -> i64 {
    let req = Request::builder()
        .method("POST")
        .uri(format!(
            "/api/projects/{project_id}/milestones/{milestone_id}/files?name={name}"
        ))
        .header(header::COOKIE, cookie)
        .body(Body::from(bytes))
        .unwrap();
    let res = app.router().oneshot(req).await.unwrap();
    assert_eq!(res.status().as_u16(), 201);
    let body: Value =
        serde_json::from_slice(&res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    body["id"].as_i64().unwrap()
}

async fn submit_milestone(app: &TestApp, cookie: &str, project_id: i64, milestone_id: i64) {
    let res = app
        .send(
            "POST",
            &format!("/api/projects/{project_id}/milestones/{milestone_id}/submit"),
            None,
            Some(cookie),
        )
        .await;
    assert_eq!(res.status, 200, "{}", res.body);
}

async fn approve_milestone(
    app: &TestApp,
    token: &str,
    milestone_id: i64,
    selected_file_id: Option<i64>,
) {
    let body = match selected_file_id {
        Some(id) => json!({ "selected_file_id": id }),
        None => json!({}),
    };
    let res = app
        .send(
            "POST",
            &format!("/api/p/{token}/milestones/{milestone_id}/approve"),
            Some(body),
            None,
        )
        .await;
    assert_eq!(res.status, 200, "{}", res.body);
}

async fn download_status(app: &TestApp, token: &str, file_id: i64) -> (u16, Value) {
    let res = app
        .send(
            "POST",
            &format!("/api/p/{token}/files/{file_id}/download"),
            None,
            None,
        )
        .await;
    (res.status, res.body)
}

async fn setup_project(app: &TestApp) -> ReadyProject {
    let cookie = app
        .send(
            "POST",
            "/api/auth/register",
            Some(json!({
                "full_name": "Raka Pratama",
                "email": common::unique_email(),
                "phone": "081234567890",
                "password": "secret-123",
                "password_confirmation": "secret-123",
                "role": "freelancer"
            })),
            None,
        )
        .await
        .cookie();

    let res = app
        .send(
            "POST",
            "/api/projects",
            Some(json!({
                "name": "Logo Kopi Senja",
                "category": "graphic_design",
                "client_name": "Kopi Senja",
                "price": 1_000_000,
            })),
            Some(&cookie),
        )
        .await;
    assert_eq!(res.status, 201, "{}", res.body);
    let id = res.body["id"].as_i64().unwrap();
    let token = res.body["client_link"]
        .as_str()
        .unwrap()
        .strip_prefix("/p/")
        .unwrap()
        .to_owned();

    assert_eq!(
        app.send(
            "POST",
            &format!("/api/projects/{id}/contract/send"),
            None,
            Some(&cookie),
        )
        .await
        .status,
        200
    );
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/p/{token}/contract/approve"),
            Some(json!({ "name": "Rina Kopi Senja" })),
            None,
        )
        .await
        .status,
        200
    );

    let detail = app
        .send("GET", &format!("/api/projects/{id}"), None, Some(&cookie))
        .await;
    let concept_id = detail.body["milestones"][0]["id"].as_i64().unwrap();
    let final_id = detail.body["milestones"][1]["id"].as_i64().unwrap();
    let concept_file_id = upload_bytes(
        app,
        &cookie,
        id,
        concept_id,
        "concept.png",
        fixture_bytes("concept-1.png"),
    )
    .await;
    submit_milestone(app, &cookie, id, concept_id).await;

    ReadyProject {
        id,
        token,
        cookie,
        concept_id,
        final_id,
        concept_file_id,
    }
}

async fn pay_milestone(app: &TestApp, token: &str, milestone_id: i64) {
    app.payment.set(Some(Qris {
        qr_url: format!("https://qris.test/{milestone_id}"),
    }));
    let pay_res = app
        .send(
            "POST",
            &format!("/api/p/{token}/milestones/{milestone_id}/payments"),
            None,
            None,
        )
        .await;
    assert!(pay_res.status == 201 || pay_res.status == 200, "{}", pay_res.body);
    let payment_id = pay_res.body["milestones"]
        .as_array()
        .unwrap()
        .iter()
        .find(|m| m["id"].as_i64() == Some(milestone_id))
        .unwrap()["payments"]
        .as_array()
        .unwrap()
        .last()
        .unwrap()["id"]
        .as_i64()
        .unwrap();

    let sim_res = app
        .send(
            "POST",
            &format!("/api/p/{token}/payments/{payment_id}/simulate"),
            None,
            None,
        )
        .await;
    assert_eq!(sim_res.status, 200, "{}", sim_res.body);
}

#[tokio::test]
async fn original_download_is_rejected_until_final_approved_and_all_invoices_paid() {
    let app = common::app().await;
    let p = setup_project(&app).await;
    let other = setup_project(&app).await;

    // 1. Token salah atau file milik proyek lain -> 404.
    assert_eq!(download_status(&app, "token-salah", p.concept_file_id).await.0, 404);
    assert_eq!(download_status(&app, &other.token, p.concept_file_id).await.0, 404);

    // 2. Milestone konsep baru submitted (belum disetujui, final belum disetujui) -> 409.
    assert_eq!(download_status(&app, &p.token, p.concept_file_id).await.0, 409);

    // Approve Konsep & bayar Konsep, lalu upload & submit Final (belum approve Final).
    approve_milestone(&app, &p.token, p.concept_id, Some(p.concept_file_id)).await;
    pay_milestone(&app, &p.token, p.concept_id).await;

    let final_png_id = upload_bytes(
        &app,
        &p.cookie,
        p.id,
        p.final_id,
        "final.png",
        fixture_bytes("concept-2.png"),
    )
    .await;
    let final_pdf_id = upload_bytes(
        &app,
        &p.cookie,
        p.id,
        p.final_id,
        "panduan.pdf",
        b"%PDF-1.7 panduan akhir".to_vec(),
    )
    .await;
    submit_milestone(&app, &p.cookie, p.id, p.final_id).await;

    // 3. Milestone konsep lunas, tetapi Milestone final belum disetujui -> 409 & masih locked.
    assert_eq!(download_status(&app, &p.token, final_pdf_id).await.0, 409);
    let (_, client_before) = app.get(&format!("/api/p/{}", p.token)).await;
    assert_eq!(client_before["milestones"][1]["files"][0]["locked"], true);

    // 4. Approve Milestone final (Tagihan final masih unpaid) -> 409 & masih locked.
    approve_milestone(&app, &p.token, p.final_id, None).await;
    assert_eq!(download_status(&app, &p.token, final_png_id).await.0, 409);
    let (_, client_unpaid) = app.get(&format!("/api/p/{}", p.token)).await;
    assert_eq!(client_unpaid["milestones"][1]["files"][0]["locked"], true);

    // 5. Bayar Tagihan final -> semua syarat terpenuhi -> semua file & lampiran terbuka dan terunduh identik.
    pay_milestone(&app, &p.token, p.final_id).await;

    let (_, client_unlocked) = app.get(&format!("/api/p/{}", p.token)).await;
    assert_eq!(client_unlocked["milestones"][0]["files"][0]["locked"], false);
    assert_eq!(client_unlocked["milestones"][1]["files"][0]["locked"], false);
    assert_eq!(client_unlocked["milestones"][1]["files"][1]["locked"], false);

    let freelancer_unlocked = app
        .send("GET", &format!("/api/projects/{}", p.id), None, Some(&p.cookie))
        .await;
    assert_eq!(freelancer_unlocked.status, 200);
    assert_eq!(
        freelancer_unlocked.body["milestones"][1]["files"][1]["locked"],
        false
    );

    let expected_files = [
        (p.concept_file_id, fixture_bytes("concept-1.png"), "concept.png"),
        (final_png_id, fixture_bytes("concept-2.png"), "final.png"),
        (final_pdf_id, b"%PDF-1.7 panduan akhir".to_vec(), "panduan.pdf"),
    ];

    for (file_id, expected_bytes, expected_name) in expected_files {
        let (status, body) = download_status(&app, &p.token, file_id).await;
        assert_eq!(status, 200, "{body}");
        let url = body["url"].as_str().unwrap();
        let ttl = body["expires_in_seconds"].as_u64().unwrap();
        assert!(ttl <= 300, "expires_in_seconds terlalu lama: {ttl}");

        let expires: u32 = url
            .split("X-Amz-Expires=")
            .nth(1)
            .unwrap()
            .split('&')
            .next()
            .unwrap()
            .parse()
            .unwrap();
        assert!(expires <= 300, "X-Amz-Expires terlalu lama: {expires}");

        // Key file asli di Garage tidak dapat diakses langsung tanpa presign.
        let bare_url = url.split('?').next().unwrap();
        let direct_res = reqwest::get(bare_url).await.unwrap();
        assert_eq!(
            direct_res.status().as_u16(),
            403,
            "key asli harus privat di Garage: {bare_url}"
        );

        let downloaded = reqwest::get(url).await.unwrap();
        assert_eq!(downloaded.status().as_u16(), 200);
        let cd = downloaded
            .headers()
            .get("content-disposition")
            .unwrap()
            .to_str()
            .unwrap();
        assert!(cd.contains("attachment"), "{cd}");
        assert!(cd.contains(expected_name), "{cd}");
        assert_eq!(downloaded.bytes().await.unwrap().as_ref(), expected_bytes.as_slice());
    }
}

#[tokio::test]
async fn stays_locked_when_earlier_milestone_is_unpaid_or_unapproved() {
    let app = common::app().await;

    // Kasus A: Milestone final disetujui dan dibayar, tetapi Milestone konsep masih `unpaid`.
    let p = setup_project(&app).await;
    approve_milestone(&app, &p.token, p.concept_id, Some(p.concept_file_id)).await;
    let final_file = upload_bytes(
        &app,
        &p.cookie,
        p.id,
        p.final_id,
        "final.png",
        fixture_bytes("concept-2.png"),
    )
    .await;
    submit_milestone(&app, &p.cookie, p.id, p.final_id).await;
    approve_milestone(&app, &p.token, p.final_id, None).await;
    pay_milestone(&app, &p.token, p.final_id).await;

    assert_eq!(download_status(&app, &p.token, final_file).await.0, 409);
    let (_, view) = app.get(&format!("/api/p/{}", p.token)).await;
    assert_eq!(view["milestones"][1]["files"][0]["locked"], true);

    // Setelah Tagihan konsep ikut dilunasi, seluruh file proyek terbuka.
    pay_milestone(&app, &p.token, p.concept_id).await;
    assert_eq!(download_status(&app, &p.token, final_file).await.0, 200);

    // Kasus B: Milestone konsep belum disetujui sama sekali (`submitted`), Milestone final disetujui & dibayar.
    let q = setup_project(&app).await;
    let q_final_file = upload_bytes(
        &app,
        &q.cookie,
        q.id,
        q.final_id,
        "final.png",
        fixture_bytes("concept-2.png"),
    )
    .await;
    submit_milestone(&app, &q.cookie, q.id, q.final_id).await;
    approve_milestone(&app, &q.token, q.final_id, None).await;
    pay_milestone(&app, &q.token, q.final_id).await;

    assert_eq!(download_status(&app, &q.token, q_final_file).await.0, 409);
}

#[tokio::test]
async fn stays_locked_when_addendum_invoice_is_unpaid() {
    let app = common::app().await;
    let p = setup_project(&app).await;

    approve_milestone(&app, &p.token, p.concept_id, Some(p.concept_file_id)).await;
    pay_milestone(&app, &p.token, p.concept_id).await;

    // Upload & submit Final, lalu buat Addendum di Final.
    let final_file = upload_bytes(
        &app,
        &p.cookie,
        p.id,
        p.final_id,
        "final.png",
        fixture_bytes("concept-1.png"),
    )
    .await;
    submit_milestone(&app, &p.cookie, p.id, p.final_id).await;

    let scope_fixture = std::fs::read_to_string(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/fixtures/llm/scope-guard/response-sticker.json"
    ))
    .unwrap();
    app.llm.set(Some(scope_fixture));
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/p/{}/milestones/{}/revision-rounds", p.token, p.final_id),
            Some(json!({ "pins": [], "note": "Sekalian desain stiker." })),
            None,
        )
        .await
        .status,
        201
    );

    let round = {
        let mut found = None;
        for _ in 0..40 {
            let res = app
                .send("GET", &format!("/api/projects/{}", p.id), None, Some(&p.cookie))
                .await;
            if let Some(r) = res.body["milestones"][1]["revision_rounds"]
                .as_array()
                .unwrap()
                .iter()
                .find(|r| r["status"] == "awaiting_freelancer")
            {
                found = Some(r.clone());
                break;
            }
            tokio::time::sleep(std::time::Duration::from_millis(25)).await;
        }
        found.expect("Paket Revisi tidak sampai awaiting_freelancer")
    };
    let round_id = round["id"].as_i64().unwrap();
    let item_id = round["items"][0]["id"].as_i64().unwrap();

    assert_eq!(
        app.send(
            "POST",
            &format!("/api/projects/{}/revision-rounds/{round_id}/confirm", p.id),
            Some(json!({
                "items": [{
                    "id": item_id,
                    "final_label": "out_of_scope",
                    "final_reason": "Stiker di luar Kontrak.",
                    "final_price": 150_000
                }]
            })),
            Some(&p.cookie),
        )
        .await
        .status,
        200
    );
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/p/{}/revision-rounds/{round_id}/respond", p.token),
            Some(json!({
                "items": [{ "id": item_id, "decision": "approved" }]
            })),
            None,
        )
        .await
        .status,
        200
    );

    // Buat QRIS untuk Tagihan Addendum terlebih dahulu, lalu biarkan unpaid.
    app.payment.set(Some(Qris {
        qr_url: "https://qris.test/addendum".into(),
    }));
    let addendum_qr = app
        .send(
            "POST",
            &format!("/api/p/{}/milestones/{}/payments", p.token, p.final_id),
            None,
            None,
        )
        .await;
    assert_eq!(addendum_qr.status, 201, "{}", addendum_qr.body);
    let addendum_payment_id = addendum_qr.body["milestones"][1]["payments"][0]["id"]
        .as_i64()
        .unwrap();

    let sticker_zip = upload_bytes(
        &app,
        &p.cookie,
        p.id,
        p.final_id,
        "stiker.zip",
        b"PK\x03\x04stiker".to_vec(),
    )
    .await;
    submit_milestone(&app, &p.cookie, p.id, p.final_id).await;
    approve_milestone(&app, &p.token, p.final_id, None).await;

    // Bayar Tagihan Milestone Final saja (Tagihan Addendum masih unpaid) -> tetap terkunci!
    pay_milestone(&app, &p.token, p.final_id).await;
    assert_eq!(download_status(&app, &p.token, sticker_zip).await.0, 409);

    // Lunasi Tagihan Addendum -> terbuka.
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/p/{}/payments/{addendum_payment_id}/simulate", p.token),
            None,
            None,
        )
        .await
        .status,
        200
    );
    assert_eq!(download_status(&app, &p.token, final_file).await.0, 200);
    assert_eq!(download_status(&app, &p.token, sticker_zip).await.0, 200);
}
