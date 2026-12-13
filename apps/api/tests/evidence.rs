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

async fn create_and_approve_project(app: &TestApp, cookie: &str, name: &str) -> (i64, String) {
    let created = app
        .send(
            "POST",
            "/api/projects",
            Some(json!({
                "name": name,
                "category": "graphic_design",
                "client_name": "Kopi Senja",
                "client_whatsapp": "081234567890",
                "price": 1_000_000,
            })),
            Some(cookie),
        )
        .await;
    assert_eq!(created.status, 201, "{}", created.body);
    let id = created.body["id"].as_i64().unwrap();
    let token = created.body["client_link"]
        .as_str()
        .unwrap()
        .strip_prefix("/p/")
        .unwrap()
        .to_owned();

    let sent = app
        .send("POST", &format!("/api/projects/{id}/contract/send"), None, Some(cookie))
        .await;
    assert_eq!(sent.status, 200, "{}", sent.body);

    let approved = app
        .send(
            "POST",
            &format!("/api/p/{token}/contract/approve"),
            Some(json!({ "name": "Rina Kopi Senja" })),
            None,
        )
        .await;
    assert_eq!(approved.status, 200, "{}", approved.body);

    (id, token)
}

#[tokio::test]
async fn owner_and_client_can_read_evidence_timeline_while_others_are_denied() {
    let app = common::app().await;
    let owner = account(&app, "freelancer").await;
    let other_freelancer = account(&app, "freelancer").await;
    let client_account = account(&app, "client").await;

    let (id, token) = create_and_approve_project(&app, &owner, "Logo Kopi Senja").await;

    // Freelancer pemilik proyek dapat membaca linimasa Paket Bukti.
    let res = app
        .send("GET", &format!("/api/projects/{id}/evidence"), None, Some(&owner))
        .await;
    assert_eq!(res.status, 200, "{}", res.body);
    assert_eq!(res.body["project_id"], id);
    assert_eq!(res.body["project_name"], "Logo Kopi Senja");
    assert_eq!(res.body["contract_status"], "approved");
    let events = res.body["events"].as_array().unwrap();
    assert_eq!(events.len(), 1);
    assert_eq!(events[0]["kind"], "contract_approved");
    assert!(events[0]["prev_hash"].is_null());
    let hash_hex = events[0]["hash"].as_str().unwrap();
    assert_eq!(hash_hex.len(), 64);
    assert!(hash_hex.chars().all(|c| c.is_ascii_hexdigit()));
    assert!(events[0]["created_at"].as_str().unwrap().ends_with('Z'));

    // Klien pemegang link /p/{token} juga dapat membaca linimasa yang sama tanpa login.
    let client_res = app
        .send("GET", &format!("/api/p/{token}/evidence"), None, None)
        .await;
    assert_eq!(client_res.status, 200, "{}", client_res.body);
    assert_eq!(client_res.body["events"], res.body["events"]);

    let client_project = app
        .send("GET", &format!("/api/p/{token}"), None, None)
        .await;
    assert_eq!(client_project.status, 200, "{}", client_project.body);
    assert_eq!(
        client_project.body["evidence_count"].as_u64(),
        Some(events.len() as u64)
    );

    // Pihak lain ditolak.
    assert_eq!(
        app.send("GET", &format!("/api/projects/{id}/evidence"), None, None)
            .await
            .status,
        401
    );
    assert_eq!(
        app.send(
            "GET",
            &format!("/api/projects/{id}/evidence"),
            None,
            Some(&other_freelancer)
        )
        .await
        .status,
        404
    );
    assert_eq!(
        app.send(
            "GET",
            &format!("/api/projects/{id}/evidence"),
            None,
            Some(&client_account)
        )
        .await
        .status,
        404
    );
    assert_eq!(
        app.send("GET", "/api/p/token-palsu-tidak-ada/evidence", None, None)
            .await
            .status,
        404
    );
    assert_eq!(
        app.send("POST", &format!("/api/projects/{id}/evidence/verify"), None, None)
            .await
            .status,
        401
    );
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/projects/{id}/evidence/verify"),
            None,
            Some(&other_freelancer)
        )
        .await
        .status,
        404
    );
    assert_eq!(
        app.send(
            "POST",
            "/api/p/token-palsu-tidak-ada/evidence/verify",
            None,
            None
        )
        .await
        .status,
        404
    );
}

fn sample_png() -> Vec<u8> {
    let mut img = image::RgbaImage::new(8, 8);
    for p in img.pixels_mut() {
        *p = image::Rgba([21, 132, 119, 255]);
    }
    let mut out = Vec::new();
    img.write_to(&mut std::io::Cursor::new(&mut out), image::ImageFormat::Png)
        .unwrap();
    out
}

async fn upload_png(app: &TestApp, cookie: &str, project_id: i64, milestone_id: i64) -> i64 {
    let req = Request::builder()
        .method("POST")
        .uri(format!(
            "/api/projects/{project_id}/milestones/{milestone_id}/files?name=konsep.png"
        ))
        .header(header::COOKIE, cookie)
        .body(Body::from(sample_png()))
        .unwrap();
    let res = app.router().oneshot(req).await.unwrap();
    let status = res.status().as_u16();
    let bytes = res.into_body().collect().await.unwrap().to_bytes();
    let body: Value = serde_json::from_slice(&bytes).unwrap_or(Value::Null);
    assert_eq!(status, 201, "{body}");
    body["id"].as_i64().unwrap()
}

/// Bangun proyek normal dengan 3 peristiwa berantai: contract_approved -> file_uploaded -> invoice_paid.
async fn create_multi_event_project(app: &TestApp, cookie: &str, name: &str) -> (i64, String) {
    let (id, token) = create_and_approve_project(app, cookie, name).await;
    let detail = app
        .send("GET", &format!("/api/projects/{id}"), None, Some(cookie))
        .await;
    assert_eq!(detail.status, 200, "{}", detail.body);
    let ms_id = detail.body["milestones"][0]["id"].as_i64().unwrap();

    let file_id = upload_png(app, cookie, id, ms_id).await;
    let submitted = app
        .send(
            "POST",
            &format!("/api/projects/{id}/milestones/{ms_id}/submit"),
            None,
            Some(cookie),
        )
        .await;
    assert_eq!(submitted.status, 200, "{}", submitted.body);

    let ms_approved = app
        .send(
            "POST",
            &format!("/api/p/{token}/milestones/{ms_id}/approve"),
            Some(json!({ "selected_file_id": file_id })),
            None,
        )
        .await;
    assert_eq!(ms_approved.status, 200, "{}", ms_approved.body);

    app.payment.set(Some(Qris {
        qr_url: "https://api.sandbox.midtrans.com/v2/qris/qr-evidence/qr-code".into(),
    }));
    let pay_created = app
        .send(
            "POST",
            &format!("/api/p/{token}/milestones/{ms_id}/payments"),
            None,
            None,
        )
        .await;
    assert_eq!(pay_created.status, 201, "{}", pay_created.body);
    let payment_id = pay_created.body["milestones"][0]["payments"][0]["id"]
        .as_i64()
        .unwrap();

    let paid = app
        .send(
            "POST",
            &format!("/api/p/{token}/payments/{payment_id}/simulate"),
            None,
            None,
        )
        .await;
    assert_eq!(paid.status, 200, "{}", paid.body);

    (id, token)
}

#[tokio::test]
async fn verify_chain_passes_for_valid_project_and_detects_db_tamper() {
    let app = common::app().await;
    let owner = account(&app, "freelancer").await;
    let (id, token) = create_multi_event_project(&app, &owner, "Poster Festival").await;

    let list = app
        .send("GET", &format!("/api/projects/{id}/evidence"), None, Some(&owner))
        .await;
    assert_eq!(list.status, 200, "{}", list.body);
    let events = list.body["events"].as_array().unwrap();
    assert_eq!(events.len(), 3);
    assert_eq!(events[0]["kind"], "contract_approved");
    assert_eq!(events[1]["kind"], "file_uploaded");
    assert_eq!(events[2]["kind"], "invoice_paid");
    assert_eq!(events[1]["prev_hash"], events[0]["hash"]);
    assert_eq!(events[2]["prev_hash"], events[1]["hash"]);

    // Verifikasi valid lewat jalur Freelancer dan Klien.
    let v_owner = app
        .send(
            "POST",
            &format!("/api/projects/{id}/evidence/verify"),
            None,
            Some(&owner),
        )
        .await;
    assert_eq!(v_owner.status, 200, "{}", v_owner.body);
    assert_eq!(v_owner.body["valid"], true);
    assert_eq!(v_owner.body["total_events"], 3);
    assert_eq!(v_owner.body["checked_events"], 3);
    assert!(v_owner.body["broken_event_id"].is_null());

    let v_client = app
        .send("POST", &format!("/api/p/{token}/evidence/verify"), None, None)
        .await;
    assert_eq!(v_client.status, 200, "{}", v_client.body);
    assert_eq!(v_client.body["valid"], true);
    assert_eq!(v_client.body["total_events"], 3);

    // Ubah satu baris langsung di DB -> verifikasi mendeteksi id baris yang rusak.
    let target_event_id = events[1]["id"].as_i64().unwrap();
    sqlx::query("UPDATE evidence_logs SET payload = '{\"tampered\":true}' WHERE id = $1")
        .bind(target_event_id)
        .execute(&app.state.db)
        .await
        .unwrap();

    let v_tampered = app
        .send(
            "POST",
            &format!("/api/projects/{id}/evidence/verify"),
            None,
            Some(&owner),
        )
        .await;
    assert_eq!(v_tampered.status, 200, "{}", v_tampered.body);
    assert_eq!(v_tampered.body["valid"], false);
    assert_eq!(v_tampered.body["total_events"], 3);
    assert_eq!(v_tampered.body["checked_events"], 2);
    assert_eq!(v_tampered.body["broken_event_id"], target_event_id);

    let v_client_tampered = app
        .send("POST", &format!("/api/p/{token}/evidence/verify"), None, None)
        .await;
    assert_eq!(v_client_tampered.status, 200, "{}", v_client_tampered.body);
    assert_eq!(v_client_tampered.body["valid"], false);
    assert_eq!(v_client_tampered.body["broken_event_id"], target_event_id);
}

#[tokio::test]
async fn evidence_chain_is_isolated_per_project_and_respects_draft_guard() {
    let app = common::app().await;
    let owner = account(&app, "freelancer").await;

    // Proyek draft belum bisa diakses Klien lewat /p/{token}/evidence maupun /verify.
    let draft = app
        .send(
            "POST",
            "/api/projects",
            Some(json!({
                "name": "Draft Belum Dikirim",
                "category": "illustration",
                "client_name": "Budi",
                "price": 500_000,
            })),
            Some(&owner),
        )
        .await;
    assert_eq!(draft.status, 201);
    let draft_token = draft.body["client_link"]
        .as_str()
        .unwrap()
        .strip_prefix("/p/")
        .unwrap()
        .to_owned();
    assert_eq!(
        app.send("GET", &format!("/api/p/{draft_token}/evidence"), None, None)
            .await
            .status,
        409
    );
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/p/{draft_token}/evidence/verify"),
            None,
            None
        )
        .await
        .status,
        409
    );

    // Dua proyek terpisah: merusak rantai proyek B tidak memengaruhi proyek A.
    let (id_a, token_a) = create_and_approve_project(&app, &owner, "Proyek A").await;
    let (id_b, _) = create_and_approve_project(&app, &owner, "Proyek B").await;

    sqlx::query("UPDATE evidence_logs SET payload = 'RUSAK_NON_JSON' WHERE project_id = $1")
        .bind(id_b)
        .execute(&app.state.db)
        .await
        .unwrap();

    // Proyek B terdeteksi rusak dan GET tetap 200 (tidak crash 500).
    let list_b = app
        .send("GET", &format!("/api/projects/{id_b}/evidence"), None, Some(&owner))
        .await;
    assert_eq!(list_b.status, 200, "{}", list_b.body);
    let verify_b = app
        .send(
            "POST",
            &format!("/api/projects/{id_b}/evidence/verify"),
            None,
            Some(&owner),
        )
        .await;
    assert_eq!(verify_b.status, 200, "{}", verify_b.body);
    assert_eq!(verify_b.body["valid"], false);

    // Proyek A tetap valid 100%.
    let verify_a_owner = app
        .send(
            "POST",
            &format!("/api/projects/{id_a}/evidence/verify"),
            None,
            Some(&owner),
        )
        .await;
    assert_eq!(verify_a_owner.status, 200, "{}", verify_a_owner.body);
    assert_eq!(verify_a_owner.body["valid"], true);

    let verify_a_client = app
        .send("POST", &format!("/api/p/{token_a}/evidence/verify"), None, None)
        .await;
    assert_eq!(verify_a_client.status, 200, "{}", verify_a_client.body);
    assert_eq!(verify_a_client.body["valid"], true);
}
