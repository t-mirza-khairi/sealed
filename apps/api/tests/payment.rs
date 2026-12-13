mod common;

use axum::{
    body::Body,
    http::{header, Request},
};
use common::TestApp;
use http_body_util::BodyExt;
use sealed_api::payment::{MidtransPayment, PaymentGateway, Qris};
use serde_json::{json, Value};
use sha2::{Digest, Sha512};
use tower::ServiceExt;

const IMAGES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/fixtures/images");
const SCOPE_FIXTURES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/fixtures/llm/scope-guard");

fn fixture_image(name: &str) -> Vec<u8> {
    std::fs::read(format!("{IMAGES}/{name}")).unwrap()
}

fn scope_fixture(name: &str) -> String {
    std::fs::read_to_string(format!("{SCOPE_FIXTURES}/{name}")).unwrap()
}

async fn upload_image(app: &TestApp, cookie: &str, project_id: i64, milestone_id: i64) -> i64 {
    let req = Request::builder()
        .method("POST")
        .uri(format!(
            "/api/projects/{project_id}/milestones/{milestone_id}/files?name=concept.png"
        ))
        .header(header::COOKIE, cookie)
        .body(Body::from(fixture_image("concept-1.png")))
        .unwrap();
    let res = app.router().oneshot(req).await.unwrap();
    assert_eq!(res.status().as_u16(), 201);
    let body: Value =
        serde_json::from_slice(&res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    body["id"].as_i64().unwrap()
}

struct ReadyProject {
    id: i64,
    token: String,
    cookie: String,
    concept_id: i64,
    final_id: i64,
    concept_file_id: i64,
}

async fn setup_approved_contract_project(app: &TestApp) -> ReadyProject {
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
    let concept_file_id = upload_image(app, &cookie, id, concept_id).await;
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/projects/{id}/milestones/{concept_id}/submit"),
            None,
            Some(&cookie),
        )
        .await
        .status,
        200
    );

    ReadyProject {
        id,
        token,
        cookie,
        concept_id,
        final_id,
        concept_file_id,
    }
}

async fn wait_for_round_awaiting_freelancer(app: &TestApp, cookie: &str, project_id: i64) -> Value {
    for _ in 0..40 {
        let res = app
            .send("GET", &format!("/api/projects/{project_id}"), None, Some(cookie))
            .await;
        for m in res.body["milestones"].as_array().unwrap() {
            for r in m["revision_rounds"].as_array().unwrap() {
                if r["status"] == "awaiting_freelancer" {
                    return r.clone();
                }
            }
        }
        tokio::time::sleep(std::time::Duration::from_millis(25)).await;
    }
    panic!("Paket Revisi tidak sampai awaiting_freelancer");
}

#[tokio::test]
async fn one_qris_covers_milestone_and_attached_addendum_invoices() {
    let app = common::app().await;
    let p = setup_approved_contract_project(&app).await;

    // Approve Konsep
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/p/{}/milestones/{}/approve", p.token, p.concept_id),
            Some(json!({ "selected_file_id": p.concept_file_id })),
            None,
        )
        .await
        .status,
        200
    );

    // Upload & submit Final, then add out-of-scope Addendum on Final
    upload_image(&app, &p.cookie, p.id, p.final_id).await;
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/projects/{}/milestones/{}/submit", p.id, p.final_id),
            None,
            Some(&p.cookie),
        )
        .await
        .status,
        200
    );

    app.llm.set(Some(scope_fixture("response-sticker.json")));
    let round_res = app
        .send(
            "POST",
            &format!("/api/p/{}/milestones/{}/revision-rounds", p.token, p.final_id),
            Some(json!({ "pins": [], "note": "Sekalian desain stiker." })),
            None,
        )
        .await;
    assert_eq!(round_res.status, 201, "{}", round_res.body);

    let round = wait_for_round_awaiting_freelancer(&app, &p.cookie, p.id).await;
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
            Some(json!({ "items": [{ "id": item_id, "decision": "approved" }] })),
            None,
        )
        .await
        .status,
        200
    );

    // Fulfill Addendum upload & approve Final
    upload_image(&app, &p.cookie, p.id, p.final_id).await;
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/projects/{}/milestones/{}/submit", p.id, p.final_id),
            None,
            Some(&p.cookie),
        )
        .await
        .status,
        200
    );
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/p/{}/milestones/{}/approve", p.token, p.final_id),
            Some(json!({})),
            None,
        )
        .await
        .status,
        200
    );

    // Create 1 QRIS for Milestone Final -> covers Addendum (150k) + Final (500k) = 650k
    app.payment.set(Some(Qris {
        qr_url: "https://api.sandbox.midtrans.com/v2/qris/qr-final/qr-code".into(),
    }));
    let pay_res = app
        .send(
            "POST",
            &format!("/api/p/{}/milestones/{}/payments", p.token, p.final_id),
            None,
            None,
        )
        .await;
    assert_eq!(pay_res.status, 201, "{}", pay_res.body);
    assert_eq!(pay_res.body["payment_mode"], "sandbox");

    let final_ms = &pay_res.body["milestones"][1];
    assert_eq!(final_ms["invoices"].as_array().unwrap().len(), 2);
    let payments = final_ms["payments"].as_array().unwrap();
    assert_eq!(payments.len(), 1);
    assert_eq!(payments[0]["amount"], 650_000);
    assert_eq!(payments[0]["status"], "pending");
    assert_eq!(
        payments[0]["qr_url"],
        "https://api.sandbox.midtrans.com/v2/qris/qr-final/qr-code"
    );
    assert_eq!(payments[0]["invoice_ids"].as_array().unwrap().len(), 2);

    // Calling again while all unpaid invoices are already covered returns the existing QR (200)
    let again = app
        .send(
            "POST",
            &format!("/api/p/{}/milestones/{}/payments", p.token, p.final_id),
            None,
            None,
        )
        .await;
    assert_eq!(again.status, 200, "{}", again.body);
    assert_eq!(
        again.body["milestones"][1]["payments"].as_array().unwrap().len(),
        1
    );
}

#[tokio::test]
async fn locked_amount_does_not_change_when_new_invoice_arrives() {
    let app = common::app().await;
    let p = setup_approved_contract_project(&app).await;

    // Approve Konsep
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/p/{}/milestones/{}/approve", p.token, p.concept_id),
            Some(json!({ "selected_file_id": p.concept_file_id })),
            None,
        )
        .await
        .status,
        200
    );

    // Final gets an Addendum invoice (150k) BEFORE Final itself is approved
    upload_image(&app, &p.cookie, p.id, p.final_id).await;
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/projects/{}/milestones/{}/submit", p.id, p.final_id),
            None,
            Some(&p.cookie),
        )
        .await
        .status,
        200
    );
    app.llm.set(Some(scope_fixture("response-sticker.json")));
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
    let round = wait_for_round_awaiting_freelancer(&app, &p.cookie, p.id).await;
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
            Some(json!({ "items": [{ "id": item_id, "decision": "approved" }] })),
            None,
        )
        .await
        .status,
        200
    );

    // Create QR #1 now -> locked at 150k
    app.payment.set(Some(Qris {
        qr_url: "https://api.sandbox.midtrans.com/v2/qris/qr-1/qr-code".into(),
    }));
    let qr1_res = app
        .send(
            "POST",
            &format!("/api/p/{}/milestones/{}/payments", p.token, p.final_id),
            None,
            None,
        )
        .await;
    assert_eq!(qr1_res.status, 201, "{}", qr1_res.body);
    let qr1 = &qr1_res.body["milestones"][1]["payments"][0];
    assert_eq!(qr1["amount"], 150_000);

    // Now Freelancer uploads & submits Addendum deliverable and Client approves Final (adds 500k invoice!)
    upload_image(&app, &p.cookie, p.id, p.final_id).await;
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/projects/{}/milestones/{}/submit", p.id, p.final_id),
            None,
            Some(&p.cookie),
        )
        .await
        .status,
        200
    );
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/p/{}/milestones/{}/approve", p.token, p.final_id),
            Some(json!({})),
            None,
        )
        .await
        .status,
        200
    );

    // Verify QR #1 STILL has locked amount 150k and bound to only 1 invoice
    let view = app.send("GET", &format!("/api/p/{}", p.token), None, None).await;
    assert_eq!(view.status, 200);
    let payments = view.body["milestones"][1]["payments"].as_array().unwrap();
    assert_eq!(payments.len(), 1);
    assert_eq!(payments[0]["amount"], 150_000);
    assert_eq!(payments[0]["invoice_ids"].as_array().unwrap().len(), 1);

    // Creating QR #2 covers ONLY the newly added 500k invoice
    app.payment.set(Some(Qris {
        qr_url: "https://api.sandbox.midtrans.com/v2/qris/qr-2/qr-code".into(),
    }));
    let qr2_res = app
        .send(
            "POST",
            &format!("/api/p/{}/milestones/{}/payments", p.token, p.final_id),
            None,
            None,
        )
        .await;
    assert_eq!(qr2_res.status, 201, "{}", qr2_res.body);
    let payments2 = qr2_res.body["milestones"][1]["payments"].as_array().unwrap();
    assert_eq!(payments2.len(), 2);
    assert_eq!(payments2[0]["amount"], 150_000);
    assert_eq!(payments2[1]["amount"], 500_000);
    assert_eq!(payments2[1]["invoice_ids"].as_array().unwrap().len(), 1);

    // Settling QR #1 via webhook marks ONLY the Addendum invoice paid; Milestone invoice stays unpaid
    let qr1_order = payments2[0]["order_id"].as_str().unwrap();
    let sig = midtrans_signature(qr1_order, "200", "150000.00", &app.state.midtrans_server_key);
    assert_eq!(
        app.send(
            "POST",
            "/api/payments/midtrans/webhook",
            Some(json!({
                "order_id": qr1_order,
                "status_code": "200",
                "gross_amount": "150000.00",
                "transaction_status": "settlement",
                "signature_key": sig
            })),
            None,
        )
        .await
        .status,
        200
    );
    let after_qr1 = app.send("GET", &format!("/api/p/{}", p.token), None, None).await;
    let invs = after_qr1.body["milestones"][1]["invoices"].as_array().unwrap();
    assert_eq!(invs[0]["status"], "paid");
    assert_eq!(invs[1]["status"], "unpaid");
}

fn midtrans_signature(order_id: &str, status_code: &str, gross_amount: &str, server_key: &str) -> String {
    let mut h = Sha512::new();
    h.update(order_id.as_bytes());
    h.update(status_code.as_bytes());
    h.update(gross_amount.as_bytes());
    h.update(server_key.as_bytes());
    h.finalize().iter().map(|b| format!("{b:02x}")).collect()
}

#[tokio::test]
async fn webhook_verifies_signature_is_idempotent_and_records_evidence() {
    let app = common::app().await;
    let p = setup_approved_contract_project(&app).await;

    assert_eq!(
        app.send(
            "POST",
            &format!("/api/p/{}/milestones/{}/approve", p.token, p.concept_id),
            Some(json!({ "selected_file_id": p.concept_file_id })),
            None,
        )
        .await
        .status,
        200
    );

    app.payment.set(Some(Qris {
        qr_url: "https://api.sandbox.midtrans.com/v2/qris/qr-konsep/qr-code".into(),
    }));
    let pay_res = app
        .send(
            "POST",
            &format!("/api/p/{}/milestones/{}/payments", p.token, p.concept_id),
            None,
            None,
        )
        .await;
    assert_eq!(pay_res.status, 201);
    let order_id = pay_res.body["milestones"][0]["payments"][0]["order_id"]
        .as_str()
        .unwrap()
        .to_owned();

    // 1. Invalid signature -> 401, invoice remains unpaid
    let bad_wh = app
        .send(
            "POST",
            "/api/payments/midtrans/webhook",
            Some(json!({
                "order_id": order_id,
                "status_code": "200",
                "gross_amount": "500000.00",
                "transaction_status": "settlement",
                "signature_key": "0000deadbeef"
            })),
            None,
        )
        .await;
    assert_eq!(bad_wh.status, 401, "{}", bad_wh.body);
    let after_bad = app.send("GET", &format!("/api/p/{}", p.token), None, None).await;
    assert_eq!(after_bad.body["milestones"][0]["invoices"][0]["status"], "unpaid");

    // 2. Valid signature -> 200, invoice paid, 1 evidence_log entry ("invoice_paid")
    let sig = midtrans_signature(
        &order_id,
        "200",
        "500000.00",
        &app.state.midtrans_server_key,
    );
    let ok_wh = app
        .send(
            "POST",
            "/api/payments/midtrans/webhook",
            Some(json!({
                "order_id": order_id,
                "status_code": "200",
                "gross_amount": "500000.00",
                "transaction_status": "settlement",
                "signature_key": sig
            })),
            None,
        )
        .await;
    assert_eq!(ok_wh.status, 200, "{}", ok_wh.body);

    let after_ok = app.send("GET", &format!("/api/p/{}", p.token), None, None).await;
    assert_eq!(after_ok.body["milestones"][0]["invoices"][0]["status"], "paid");
    assert_eq!(after_ok.body["milestones"][0]["payments"][0]["status"], "paid");
    assert!(after_ok.body["milestones"][0]["payments"][0]["paid_at"].is_string());

    let paid_logs: i64 = sqlx::query_scalar(
        "SELECT count(*) FROM evidence_logs WHERE project_id = $1 AND kind = 'invoice_paid'",
    )
    .bind(p.id)
    .fetch_one(&app.state.db)
    .await
    .unwrap();
    assert_eq!(paid_logs, 1);

    // 3. Duplicate webhook -> 200 idempotent, still only 1 evidence_log entry
    let dup_wh = app
        .send(
            "POST",
            "/api/payments/midtrans/webhook",
            Some(json!({
                "order_id": order_id,
                "status_code": "200",
                "gross_amount": "500000.00",
                "transaction_status": "settlement",
                "signature_key": sig
            })),
            None,
        )
        .await;
    assert_eq!(dup_wh.status, 200, "{}", dup_wh.body);
    let paid_logs_after: i64 = sqlx::query_scalar(
        "SELECT count(*) FROM evidence_logs WHERE project_id = $1 AND kind = 'invoice_paid'",
    )
    .bind(p.id)
    .fetch_one(&app.state.db)
    .await
    .unwrap();
    assert_eq!(paid_logs_after, 1);
}

#[tokio::test]
async fn simulate_pay_works_only_in_sandbox_and_shares_settlement_path() {
    // 1. Sandbox mode: Simulasikan bayar settles payment & records invoice_paid evidence
    let sandbox_app = common::app().await;
    let p = setup_approved_contract_project(&sandbox_app).await;
    assert_eq!(
        sandbox_app
            .send(
                "POST",
                &format!("/api/p/{}/milestones/{}/approve", p.token, p.concept_id),
                Some(json!({ "selected_file_id": p.concept_file_id })),
                None,
            )
            .await
            .status,
        200
    );
    sandbox_app.payment.set(Some(Qris {
        qr_url: "https://api.sandbox.midtrans.com/v2/qris/qr-sim/qr-code".into(),
    }));
    let pay_res = sandbox_app
        .send(
            "POST",
            &format!("/api/p/{}/milestones/{}/payments", p.token, p.concept_id),
            None,
            None,
        )
        .await;
    assert_eq!(pay_res.status, 201);
    let payment_id = pay_res.body["milestones"][0]["payments"][0]["id"]
        .as_i64()
        .unwrap();

    let sim_res = sandbox_app
        .send(
            "POST",
            &format!("/api/p/{}/payments/{payment_id}/simulate", p.token),
            None,
            None,
        )
        .await;
    assert_eq!(sim_res.status, 200, "{}", sim_res.body);
    assert_eq!(sim_res.body["milestones"][0]["invoices"][0]["status"], "paid");
    assert_eq!(sim_res.body["milestones"][0]["payments"][0]["status"], "paid");

    let paid_logs: i64 = sqlx::query_scalar(
        "SELECT count(*) FROM evidence_logs WHERE project_id = $1 AND kind = 'invoice_paid'",
    )
    .bind(p.id)
    .fetch_one(&sandbox_app.state.db)
    .await
    .unwrap();
    assert_eq!(paid_logs, 1);

    // 2. Production mode: payment_mode == "production" and simulate endpoint does not exist (404)
    let prod_app = common::app_with(|cfg| {
        cfg.payment_mode = sealed_api::payment::PaymentMode::Production;
    })
    .await;
    let p2 = setup_approved_contract_project(&prod_app).await;
    assert_eq!(
        prod_app
            .send(
                "POST",
                &format!("/api/p/{}/milestones/{}/approve", p2.token, p2.concept_id),
                Some(json!({ "selected_file_id": p2.concept_file_id })),
                None,
            )
            .await
            .status,
        200
    );
    prod_app.payment.set(Some(Qris {
        qr_url: "https://api.midtrans.com/v2/qris/qr-prod/qr-code".into(),
    }));
    let pay2 = prod_app
        .send(
            "POST",
            &format!("/api/p/{}/milestones/{}/payments", p2.token, p2.concept_id),
            None,
            None,
        )
        .await;
    assert_eq!(pay2.status, 201);
    assert_eq!(pay2.body["payment_mode"], "production");
    let prod_payment_id = pay2.body["milestones"][0]["payments"][0]["id"]
        .as_i64()
        .unwrap();

    let blocked = prod_app
        .send(
            "POST",
            &format!("/api/p/{}/payments/{prod_payment_id}/simulate", p2.token),
            None,
            None,
        )
        .await;
    assert_eq!(blocked.status, 404, "{}", blocked.body);

    let after_blocked = prod_app
        .send("GET", &format!("/api/p/{}", p2.token), None, None)
        .await;
    assert_eq!(after_blocked.body["milestones"][0]["invoices"][0]["status"], "unpaid");
}

#[tokio::test]
async fn midtrans_payment_sends_qris_charge_request_and_extracts_qr_url() {
    use std::sync::{Arc, Mutex};
    use axum::{http::HeaderMap, routing::post, Json, Router};
    use base64ct::{Base64, Encoding};

    let captured = Arc::new(Mutex::new(None::<(String, Value)>));
    let captured_srv = captured.clone();

    let mock_router = Router::new().route(
        "/v2/charge",
        post(move |headers: HeaderMap, Json(body): Json<Value>| {
            let captured_srv = captured_srv.clone();
            async move {
                let auth = headers
                    .get(header::AUTHORIZATION)
                    .and_then(|v| v.to_str().ok())
                    .unwrap_or("")
                    .to_owned();
                *captured_srv.lock().unwrap() = Some((auth, body));
                Json(json!({
                    "status_code": "201",
                    "status_message": "QRIS transaction is created",
                    "transaction_status": "pending",
                    "actions": [
                        {
                            "name": "generate-qr-code",
                            "method": "GET",
                            "url": "https://api.sandbox.midtrans.com/v2/qris/mock-123/qr-code"
                        }
                    ]
                }))
            }
        }),
    );

    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let srv = tokio::spawn(async move {
        axum::serve(listener, mock_router).await.unwrap();
    });

    let gw = MidtransPayment::new(format!("http://{addr}"), "SB-Mid-server-secret");
    let qris = gw.create_qris("sealed-1-abc", 650_000).await.unwrap();
    assert_eq!(
        qris.qr_url,
        "https://api.sandbox.midtrans.com/v2/qris/mock-123/qr-code"
    );

    let (auth, body) = captured.lock().unwrap().clone().unwrap();
    let expected_auth = format!(
        "Basic {}",
        Base64::encode_string(b"SB-Mid-server-secret:")
    );
    assert_eq!(auth, expected_auth);
    assert_eq!(body["payment_type"], "qris");
    assert_eq!(body["transaction_details"]["order_id"], "sealed-1-abc");
    assert_eq!(body["transaction_details"]["gross_amount"], 650_000);

    srv.abort();
}

#[tokio::test]
async fn client_qr_proxy_serves_png_and_returns_502_on_upstream_error() {
    use axum::{body::Body, routing::get, Router};
    use http_body_util::BodyExt;
    use tower::ServiceExt;

    let png_bytes = std::fs::read(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/fixtures/images/concept-1.png"
    ))
    .unwrap();
    let png_clone = png_bytes.clone();

    let mock_router = Router::new()
        .route(
            "/ok.png",
            get(move || {
                let bytes = png_clone.clone();
                async move { ([(header::CONTENT_TYPE, "image/png")], bytes) }
            }),
        )
        .route(
            "/missing.png",
            get(|| async { (axum::http::StatusCode::NOT_FOUND, "not found") }),
        );

    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let srv = tokio::spawn(async move {
        axum::serve(listener, mock_router).await.unwrap();
    });

    let app = common::app().await;
    let p = setup_approved_contract_project(&app).await;
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/p/{}/milestones/{}/approve", p.token, p.concept_id),
            Some(json!({ "selected_file_id": p.concept_file_id })),
            None,
        )
        .await
        .status,
        200
    );

    app.payment.set(Some(Qris {
        qr_url: format!("http://{addr}/ok.png"),
    }));
    let ok_pay = app
        .send(
            "POST",
            &format!("/api/p/{}/milestones/{}/payments", p.token, p.concept_id),
            None,
            None,
        )
        .await;
    assert_eq!(ok_pay.status, 201);
    let ok_pay_id = ok_pay.body["milestones"][0]["payments"][0]["id"]
        .as_i64()
        .unwrap();

    let req = axum::http::Request::builder()
        .method("GET")
        .uri(format!("/api/p/{}/payments/{ok_pay_id}/qr", p.token))
        .body(Body::empty())
        .unwrap();
    let qr_res = app.router().oneshot(req).await.unwrap();
    assert_eq!(qr_res.status(), 200);
    assert_eq!(qr_res.headers()[header::CONTENT_TYPE], "image/png");
    let got_bytes = qr_res.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(got_bytes.as_ref(), png_bytes.as_slice());

    // 404 untuk payment yang tidak ada.
    let missing_pay = app
        .send(
            "GET",
            &format!("/api/p/{}/payments/{}/qr", p.token, ok_pay_id + 999),
            None,
            None,
        )
        .await;
    assert_eq!(missing_pay.status, 404);

    // 502 bila upstream gagal (404/non-image).
    sqlx::query("UPDATE payments SET qr_url = $1 WHERE id = $2")
        .bind(format!("http://{addr}/missing.png"))
        .bind(ok_pay_id)
        .execute(&app.state.db)
        .await
        .unwrap();
    let bad_qr = app
        .send(
            "GET",
            &format!("/api/p/{}/payments/{ok_pay_id}/qr", p.token),
            None,
            None,
        )
        .await;
    assert_eq!(bad_qr.status, 502);

    srv.abort();
}
