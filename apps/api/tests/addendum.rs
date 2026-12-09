mod common;

use std::time::Duration;

use axum::{
    body::Body,
    http::{header, Request},
};
use common::TestApp;
use http_body_util::BodyExt;
use serde_json::{json, Value};
use tower::ServiceExt;

const IMAGES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/fixtures/images");
const SCOPE_FIXTURES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/fixtures/llm/scope-guard");

fn fixture_image(name: &str) -> Vec<u8> {
    std::fs::read(format!("{IMAGES}/{name}")).unwrap()
}

fn scope_fixture(name: &str) -> String {
    std::fs::read_to_string(format!("{SCOPE_FIXTURES}/{name}")).unwrap()
}

struct SubmittedProject {
    id: i64,
    token: String,
    cookie: String,
    concept_id: i64,
    final_id: i64,
    concept_files: Vec<i64>,
}

async fn setup_submitted_concept(app: &TestApp, quota: Option<i32>) -> SubmittedProject {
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
                "price": 1_500_000,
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

    if let Some(q) = quota {
        let mut c = res.body["contract"].clone();
        let edit = app
            .send(
                "PUT",
                &format!("/api/projects/{id}/contract"),
                Some(json!({
                    "price": c["price"],
                    "scope": c["scope"].take(),
                    "milestones": c["milestones"].take(),
                    "revision_quota": q,
                    "extra_revision_price": 50_000,
                })),
                Some(&cookie),
            )
            .await;
        assert_eq!(edit.status, 200, "{}", edit.body);
    }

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
            Some(json!({ "name": "Budi" })),
            None,
        )
        .await
        .status,
        200
    );

    let proj = app
        .send("GET", &format!("/api/projects/{id}"), None, Some(&cookie))
        .await;
    let concept_id = proj.body["milestones"][0]["id"].as_i64().unwrap();
    let final_id = proj.body["milestones"][1]["id"].as_i64().unwrap();

    let mut concept_files = Vec::new();
    for name in ["concept-1.png", "concept-2.png"] {
        let req = Request::builder()
            .method("POST")
            .uri(format!(
                "/api/projects/{id}/milestones/{concept_id}/files?name={name}"
            ))
            .header(header::COOKIE, &cookie)
            .header(header::CONTENT_TYPE, "application/octet-stream")
            .body(Body::from(fixture_image(name)))
            .unwrap();
        let resp = app.router().oneshot(req).await.unwrap();
        assert_eq!(resp.status().as_u16(), 201);
        let bytes = resp.into_body().collect().await.unwrap().to_bytes();
        let body: Value = serde_json::from_slice(&bytes).unwrap();
        concept_files.push(body["id"].as_i64().unwrap());
    }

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

    SubmittedProject {
        id,
        token,
        cookie,
        concept_id,
        final_id,
        concept_files,
    }
}

async fn submit_and_wait_round(
    app: &TestApp,
    p: &SubmittedProject,
    milestone_id: i64,
    body: Value,
) -> Value {
    let res = app
        .send(
            "POST",
            &format!("/api/p/{}/milestones/{milestone_id}/revision-rounds", p.token),
            Some(body),
            None,
        )
        .await;
    assert_eq!(res.status, 201, "{}", res.body);
    for _ in 0..50 {
        let proj = app
            .send("GET", &format!("/api/projects/{}", p.id), None, Some(&p.cookie))
            .await;
        assert_eq!(proj.status, 200);
        let m = proj.body["milestones"]
            .as_array()
            .unwrap()
            .iter()
            .find(|m| m["id"] == milestone_id)
            .unwrap();
        let round = m["revision_rounds"].as_array().unwrap().last().unwrap();
        if round["status"] != "awaiting_label" {
            return round.clone();
        }
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
    panic!("Penjaga Scope tidak selesai dalam 1 detik");
}

#[tokio::test]
async fn freelancer_confirms_all_in_scope_within_quota_jumps_to_done_and_returns_milestone() {
    let app = common::app().await;
    app.llm.set(Some(scope_fixture("response-sticker.json")));
    let p = setup_submitted_concept(&app, Some(3)).await;

    let round = submit_and_wait_round(
        &app,
        &p,
        p.concept_id,
        json!({
            "pins": [
                { "file_id": p.concept_files[0], "x": 0.2, "y": 0.3, "comment": "Warna gelap" },
                { "file_id": p.concept_files[1], "x": 0.6, "y": 0.4, "comment": "Tulisan besar" }
            ],
            "note": "Tambahkan variasi ikon"
        }),
    )
    .await;
    let round_id = round["id"].as_i64().unwrap();
    let item_ids: Vec<i64> = round["items"]
        .as_array()
        .unwrap()
        .iter()
        .map(|i| i["id"].as_i64().unwrap())
        .collect();

    // Freelancer mengubah saran AI (item ke-3 tadinya out_of_scope) menjadi semua in_scope.
    let res = app
        .send(
            "POST",
            &format!("/api/projects/{}/revision-rounds/{round_id}/confirm", p.id),
            Some(json!({
                "items": [
                    { "id": item_ids[0], "final_label": "in_scope", "final_reason": "Masih warna logo", "final_price": null },
                    { "id": item_ids[1], "final_label": "in_scope", "final_reason": null, "final_price": null },
                    { "id": item_ids[2], "final_label": "in_scope", "final_reason": "Variasi ikon termasuk konsep", "final_price": null }
                ]
            })),
            Some(&p.cookie),
        )
        .await;
    assert_eq!(res.status, 200, "{}", res.body);
    assert_eq!(res.body["remaining_revision_quota"], 2);
    let m = &res.body["milestones"][0];
    assert_eq!(m["status"], "in_progress");
    assert_eq!(m["addendums"], json!([]));
    let confirmed_round = &m["revision_rounds"][0];
    assert_eq!(confirmed_round["status"], "done");
    assert_eq!(confirmed_round["used_quota"], true);
    assert_eq!(confirmed_round["extra_round_price"], Value::Null);
    assert_eq!(confirmed_round["extra_round_status"], Value::Null);
    for item in confirmed_round["items"].as_array().unwrap() {
        assert_eq!(item["final_label"], "in_scope");
        assert_eq!(item["final_price"], Value::Null);
        assert_eq!(item["status"], "approved");
    }

    // Klien melihat label final dan alasan final, tanpa field AI dan tanpa Addendum.
    let (status, client_body) = app.get(&format!("/api/p/{}", p.token)).await;
    assert_eq!(status, 200);
    assert_eq!(client_body["remaining_revision_quota"], 2);
    assert_eq!(client_body["milestones"][0]["status"], "in_progress");
    let c_round = &client_body["milestones"][0]["revision_rounds"][0];
    assert_eq!(c_round["status"], "done");
    assert_eq!(
        c_round["items"][2]["final_reason"],
        "Variasi ikon termasuk konsep"
    );
    assert!(c_round["items"][2].get("ai_label").is_none());
    assert!(c_round["items"][2].get("ai_reason").is_none());

    // Peristiwa label final beserta label AI tertulis ke Paket Bukti.
    let ev = sqlx::query!(
        "SELECT kind, payload FROM evidence_logs WHERE project_id = $1 ORDER BY id DESC LIMIT 1",
        p.id,
    )
    .fetch_one(&app.state.db)
    .await
    .unwrap();
    assert_eq!(ev.kind, "revision_labels_confirmed");
    let payload: Value = serde_json::from_str(&ev.payload).unwrap();
    assert_eq!(payload["round_id"], round_id);
    assert_eq!(payload["used_quota"], true);
    assert_eq!(payload["items"][2]["ai_label"], "out_of_scope");
    assert_eq!(payload["items"][2]["final_label"], "in_scope");
}

#[tokio::test]
async fn freelancer_confirm_rejects_invalid_prices_missing_items_and_wrong_state() {
    let app = common::app().await;
    app.llm.set(Some(scope_fixture("response-sticker.json")));
    let p = setup_submitted_concept(&app, Some(3)).await;

    let round = submit_and_wait_round(
        &app,
        &p,
        p.concept_id,
        json!({
            "pins": [
                { "file_id": p.concept_files[0], "x": 0.2, "y": 0.3, "comment": "Warna" },
                { "file_id": p.concept_files[1], "x": 0.6, "y": 0.4, "comment": "Tulisan" }
            ],
            "note": "Stiker"
        }),
    )
    .await;
    let round_id = round["id"].as_i64().unwrap();
    let item_ids: Vec<i64> = round["items"]
        .as_array()
        .unwrap()
        .iter()
        .map(|i| i["id"].as_i64().unwrap())
        .collect();
    let url = format!("/api/projects/{}/revision-rounds/{round_id}/confirm", p.id);

    // out_of_scope tanpa harga final, harga 0, in_scope dengan harga, item hilang, item duplikat -> 400.
    let bad_cases = [
        json!({
            "items": [
                { "id": item_ids[0], "final_label": "in_scope", "final_price": null },
                { "id": item_ids[1], "final_label": "in_scope", "final_price": null },
                { "id": item_ids[2], "final_label": "out_of_scope", "final_price": null }
            ]
        }),
        json!({
            "items": [
                { "id": item_ids[0], "final_label": "in_scope", "final_price": null },
                { "id": item_ids[1], "final_label": "in_scope", "final_price": null },
                { "id": item_ids[2], "final_label": "out_of_scope", "final_price": 0 }
            ]
        }),
        json!({
            "items": [
                { "id": item_ids[0], "final_label": "in_scope", "final_price": 10_000 },
                { "id": item_ids[1], "final_label": "in_scope", "final_price": null },
                { "id": item_ids[2], "final_label": "out_of_scope", "final_price": 150_000 }
            ]
        }),
        json!({
            "items": [
                { "id": item_ids[0], "final_label": "in_scope", "final_price": null },
                { "id": item_ids[1], "final_label": "in_scope", "final_price": null }
            ]
        }),
        json!({
            "items": [
                { "id": item_ids[0], "final_label": "in_scope", "final_price": null },
                { "id": item_ids[0], "final_label": "in_scope", "final_price": null },
                { "id": item_ids[2], "final_label": "out_of_scope", "final_price": 150_000 }
            ]
        }),
    ];
    for body in bad_cases {
        let res = app.send("POST", &url, Some(body.clone()), Some(&p.cookie)).await;
        assert_eq!(res.status, 400, "{body}: {}", res.body);
    }

    // Freelancer lain -> 404.
    let other = app
        .send(
            "POST",
            "/api/auth/register",
            Some(json!({
                "full_name": "Freelancer Lain",
                "email": common::unique_email(),
                "phone": "081234567891",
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
            &url,
            Some(json!({
                "items": [
                    { "id": item_ids[0], "final_label": "in_scope", "final_price": null },
                    { "id": item_ids[1], "final_label": "in_scope", "final_price": null },
                    { "id": item_ids[2], "final_label": "out_of_scope", "final_price": 150_000 }
                ]
            })),
            Some(&other),
        )
        .await;
    assert_eq!(res.status, 404);
}

async fn upload_and_submit(app: &TestApp, p: &SubmittedProject, milestone_id: i64, name: &str) -> i64 {
    let req = Request::builder()
        .method("POST")
        .uri(format!(
            "/api/projects/{}/milestones/{milestone_id}/files?name={name}",
            p.id
        ))
        .header(header::COOKIE, &p.cookie)
        .header(header::CONTENT_TYPE, "application/octet-stream")
        .body(Body::from(fixture_image("concept-1.png")))
        .unwrap();
    let resp = app.router().oneshot(req).await.unwrap();
    assert_eq!(resp.status().as_u16(), 201);
    let bytes = resp.into_body().collect().await.unwrap().to_bytes();
    let body: Value = serde_json::from_slice(&bytes).unwrap();
    let file_id = body["id"].as_i64().unwrap();
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/projects/{}/milestones/{milestone_id}/submit", p.id),
            None,
            Some(&p.cookie),
        )
        .await
        .status,
        200
    );
    file_id
}

#[tokio::test]
async fn mixed_packet_uses_one_quota_out_of_scope_uses_none_and_addendum_attaches_to_milestone() {
    let app = common::app().await;
    app.llm.set(Some(scope_fixture("response-sticker.json")));
    let p = setup_submitted_concept(&app, Some(2)).await;

    let round = submit_and_wait_round(
        &app,
        &p,
        p.concept_id,
        json!({
            "pins": [
                { "file_id": p.concept_files[0], "x": 0.2, "y": 0.3, "comment": "Warna" },
                { "file_id": p.concept_files[1], "x": 0.6, "y": 0.4, "comment": "Tulisan" }
            ],
            "note": "Sekalian desain stiker."
        }),
    )
    .await;
    let round_id = round["id"].as_i64().unwrap();
    let ids: Vec<i64> = round["items"]
        .as_array()
        .unwrap()
        .iter()
        .map(|i| i["id"].as_i64().unwrap())
        .collect();

    // Sebelum konfirmasi Freelancer, tidak ada label final di sisi Klien dan AI tetap tersembunyi.
    let (_, pre_client) = app.get(&format!("/api/p/{}", p.token)).await;
    for item in pre_client["milestones"][0]["revision_rounds"][0]["items"]
        .as_array()
        .unwrap()
    {
        assert_eq!(item["final_label"], Value::Null);
        assert_eq!(item["final_reason"], Value::Null);
        assert_eq!(item["final_price"], Value::Null);
        assert!(item.get("ai_label").is_none());
    }
    // Klien belum bisa mengirim respon atau menyetujui Milestone saat masih awaiting_freelancer.
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/p/{}/revision-rounds/{round_id}/respond", p.token),
            Some(json!({ "items": [{ "id": ids[2], "decision": "approved" }] })),
            None,
        )
        .await
        .status,
        409
    );
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/p/{}/milestones/{}/approve", p.token, p.concept_id),
            Some(json!({ "selected_file_id": p.concept_files[0] })),
            None,
        )
        .await
        .status,
        409
    );

    // Freelancer mengonfirmasi paket campuran: 2 in_scope + 1 out_of_scope Rp150.000.
    let res = app
        .send(
            "POST",
            &format!("/api/projects/{}/revision-rounds/{round_id}/confirm", p.id),
            Some(json!({
                "items": [
                    { "id": ids[0], "final_label": "in_scope", "final_price": null },
                    { "id": ids[1], "final_label": "in_scope", "final_price": null },
                    { "id": ids[2], "final_label": "out_of_scope", "final_reason": "Stiker di luar kontrak", "final_price": 150_000 }
                ]
            })),
            Some(&p.cookie),
        )
        .await;
    assert_eq!(res.status, 200, "{}", res.body);
    assert_eq!(res.body["remaining_revision_quota"], 1);
    let r = &res.body["milestones"][0]["revision_rounds"][0];
    assert_eq!(r["status"], "awaiting_client");
    assert_eq!(r["used_quota"], true);
    assert_eq!(r["extra_round_price"], Value::Null);
    assert_eq!(res.body["milestones"][0]["status"], "submitted");

    // Konfirmasi kedua ditolak 409.
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/projects/{}/revision-rounds/{round_id}/confirm", p.id),
            Some(json!({
                "items": [
                    { "id": ids[0], "final_label": "in_scope", "final_price": null },
                    { "id": ids[1], "final_label": "in_scope", "final_price": null },
                    { "id": ids[2], "final_label": "out_of_scope", "final_price": 150_000 }
                ]
            })),
            Some(&p.cookie),
        )
        .await
        .status,
        409
    );

    // Klien masih belum bisa menyetujui Milestone saat awaiting_client.
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/p/{}/milestones/{}/approve", p.token, p.concept_id),
            Some(json!({ "selected_file_id": p.concept_files[0] })),
            None,
        )
        .await
        .status,
        409
    );

    // Klien menyetujui item out_of_scope.
    let resp = app
        .send(
            "POST",
            &format!("/api/p/{}/revision-rounds/{round_id}/respond", p.token),
            Some(json!({
                "items": [{ "id": ids[2], "decision": "approved" }]
            })),
            None,
        )
        .await;
    assert_eq!(resp.status, 200, "{}", resp.body);
    let m0 = &resp.body["milestones"][0];
    assert_eq!(m0["status"], "in_progress");
    assert_eq!(m0["revision_rounds"][0]["status"], "done");
    assert_eq!(m0["addendums"].as_array().unwrap().len(), 1);
    let addendum = &m0["addendums"][0];
    assert_eq!(addendum["round_id"], round_id);
    assert_eq!(addendum["total_amount"], 150_000);
    assert_eq!(addendum["items"].as_array().unwrap().len(), 1);
    assert_eq!(addendum["items"][0]["amount"], 150_000);
    assert_eq!(m0["invoices"].as_array().unwrap().len(), 1);
    assert_eq!(m0["invoices"][0]["id"], addendum["invoice_id"]);
    assert_eq!(m0["invoices"][0]["addendum_id"], addendum["id"]);
    assert_eq!(m0["invoices"][0]["amount"], 150_000);
    assert_eq!(m0["invoices"][0]["status"], "unpaid");

    // Klien tidak bisa menyetujui Milestone sebelum butir Addendum dikirim ulang oleh Freelancer.
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/p/{}/milestones/{}/approve", p.token, p.concept_id),
            Some(json!({ "selected_file_id": p.concept_files[0] })),
            None,
        )
        .await
        .status,
        409
    );
    // Freelancer belum bisa mengirim ulang Milestone sebelum mengunggah hasil Addendum baru.
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/projects/{}/milestones/{}/submit", p.id, p.concept_id),
            None,
            Some(&p.cookie),
        )
        .await
        .status,
        409
    );

    // Setelah Freelancer mengunggah dan mengirim ulang Milestone, Klien bisa menyetujui Milestone.
    let revised_file = upload_and_submit(&app, &p, p.concept_id, "revisi-stiker.png").await;
    let approved = app
        .send(
            "POST",
            &format!("/api/p/{}/milestones/{}/approve", p.token, p.concept_id),
            Some(json!({ "selected_file_id": revised_file })),
            None,
        )
        .await;
    assert_eq!(approved.status, 200, "{}", approved.body);
    assert_eq!(approved.body["milestones"][0]["status"], "approved");
    assert_eq!(
        approved.body["milestones"][0]["invoices"].as_array().unwrap().len(),
        2
    );

    // Paket di Milestone final yang hanya berisi out_of_scope TIDAK memakai kuota (tetap 1).
    upload_and_submit(&app, &p, p.final_id, "final-1.png").await;
    app.llm.set(Some(scope_fixture("response-all-in-scope.json")));
    let round2 = submit_and_wait_round(
        &app,
        &p,
        p.final_id,
        json!({ "pins": [], "note": "Sekalian bikin kartu nama" }),
    )
    .await;
    let round2_id = round2["id"].as_i64().unwrap();
    let item2_id = round2["items"][0]["id"].as_i64().unwrap();
    let res2 = app
        .send(
            "POST",
            &format!("/api/projects/{}/revision-rounds/{round2_id}/confirm", p.id),
            Some(json!({
                "items": [{ "id": item2_id, "final_label": "out_of_scope", "final_price": 100_000 }]
            })),
            Some(&p.cookie),
        )
        .await;
    assert_eq!(res2.status, 200, "{}", res2.body);
    assert_eq!(res2.body["remaining_revision_quota"], 1);
    assert_eq!(
        res2.body["milestones"][1]["revision_rounds"][0]["used_quota"],
        false
    );
}

#[tokio::test]
async fn quota_exhausted_adds_extra_round_fee_and_rejecting_it_rejects_in_scope_items() {
    let app = common::app().await;
    app.llm.set(Some(scope_fixture("response-sticker.json")));
    let p = setup_submitted_concept(&app, Some(0)).await;

    let round = submit_and_wait_round(
        &app,
        &p,
        p.concept_id,
        json!({
            "pins": [
                { "file_id": p.concept_files[0], "x": 0.2, "y": 0.3, "comment": "Warna" },
                { "file_id": p.concept_files[1], "x": 0.6, "y": 0.4, "comment": "Tulisan" }
            ],
            "note": "Stiker"
        }),
    )
    .await;
    let round_id = round["id"].as_i64().unwrap();
    let ids: Vec<i64> = round["items"]
        .as_array()
        .unwrap()
        .iter()
        .map(|i| i["id"].as_i64().unwrap())
        .collect();

    let res = app
        .send(
            "POST",
            &format!("/api/projects/{}/revision-rounds/{round_id}/confirm", p.id),
            Some(json!({
                "items": [
                    { "id": ids[0], "final_label": "in_scope", "final_price": null },
                    { "id": ids[1], "final_label": "in_scope", "final_price": null },
                    { "id": ids[2], "final_label": "out_of_scope", "final_price": 150_000 }
                ]
            })),
            Some(&p.cookie),
        )
        .await;
    assert_eq!(res.status, 200, "{}", res.body);
    let r = &res.body["milestones"][0]["revision_rounds"][0];
    assert_eq!(r["status"], "awaiting_client");
    assert_eq!(r["used_quota"], false);
    assert_eq!(r["extra_round_price"], 50_000);
    assert_eq!(r["extra_round_status"], "pending");

    // Klien menolak biaya Putaran tambahan, menyetujui item out_of_scope.
    let resp = app
        .send(
            "POST",
            &format!("/api/p/{}/revision-rounds/{round_id}/respond", p.token),
            Some(json!({
                "items": [{ "id": ids[2], "decision": "approved" }],
                "extra_round": "rejected"
            })),
            None,
        )
        .await;
    assert_eq!(resp.status, 200, "{}", resp.body);
    let m0 = &resp.body["milestones"][0];
    assert_eq!(m0["status"], "in_progress");
    let r = &m0["revision_rounds"][0];
    assert_eq!(r["status"], "done");
    assert_eq!(r["used_quota"], false);
    assert_eq!(r["extra_round_status"], "rejected");
    assert_eq!(r["items"][0]["status"], "rejected");
    assert_eq!(r["items"][1]["status"], "rejected");
    assert_eq!(r["items"][2]["status"], "approved");
    // Satu Addendum hanya untuk stiker Rp150.000.
    assert_eq!(m0["addendums"].as_array().unwrap().len(), 1);
    assert_eq!(m0["addendums"][0]["total_amount"], 150_000);

    // Paket Bukti mencatat keputusan out_of_scope dan in_scope yang ikut Ditolak.
    let ev = sqlx::query!(
        "SELECT kind, payload FROM evidence_logs WHERE project_id = $1 ORDER BY id DESC LIMIT 1",
        p.id,
    )
    .fetch_one(&app.state.db)
    .await
    .unwrap();
    assert_eq!(ev.kind, "addendum_responded");
    let ev_payload: Value = serde_json::from_str(&ev.payload).unwrap();
    assert_eq!(ev_payload["approved_by"], "pemegang link proyek");
    assert_eq!(ev_payload["client_name"], "Budi");
    assert_eq!(ev_payload["extra_round_decision"], "rejected");
    assert_eq!(ev_payload["items"].as_array().unwrap().len(), 3);
    assert_eq!(ev_payload["items"][1]["decision"], "rejected");
    assert_eq!(ev_payload["items"][2]["decision"], "rejected");

    // Paket berikutnya: Klien menyetujui biaya Putaran tambahan -> semua in_scope approved + Addendum Rp50.000.
    upload_and_submit(&app, &p, p.concept_id, "stiker.png").await;
    app.llm.set(Some(scope_fixture("response-all-in-scope.json")));
    let round2 = submit_and_wait_round(
        &app,
        &p,
        p.concept_id,
        json!({
            "pins": [{ "file_id": p.concept_files[0], "x": 0.1, "y": 0.1, "comment": "Geser ikon" }],
            "note": null
        }),
    )
    .await;
    let round2_id = round2["id"].as_i64().unwrap();
    let item2_id = round2["items"][0]["id"].as_i64().unwrap();
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/projects/{}/revision-rounds/{round2_id}/confirm", p.id),
            Some(json!({
                "items": [{ "id": item2_id, "final_label": "in_scope", "final_price": null }]
            })),
            Some(&p.cookie),
        )
        .await
        .status,
        200
    );
    let resp2 = app
        .send(
            "POST",
            &format!("/api/p/{}/revision-rounds/{round2_id}/respond", p.token),
            Some(json!({
                "items": [],
                "extra_round": "approved"
            })),
            None,
        )
        .await;
    assert_eq!(resp2.status, 200, "{}", resp2.body);
    let r2 = &resp2.body["milestones"][0]["revision_rounds"][1];
    assert_eq!(r2["status"], "done");
    assert_eq!(r2["used_quota"], false);
    assert_eq!(r2["extra_round_status"], "approved");
    assert_eq!(r2["items"][0]["status"], "approved");
    assert_eq!(resp2.body["milestones"][0]["addendums"].as_array().unwrap().len(), 2);
    assert_eq!(resp2.body["milestones"][0]["addendums"][1]["total_amount"], 50_000);
}

#[tokio::test]
async fn rejecting_all_items_creates_no_addendum_and_records_evidence() {
    let app = common::app().await;
    app.llm.set(Some(scope_fixture("response-all-in-scope.json")));
    let p = setup_submitted_concept(&app, Some(3)).await;

    let round = submit_and_wait_round(
        &app,
        &p,
        p.concept_id,
        json!({ "pins": [], "note": "Sekalian desain kemasan" }),
    )
    .await;
    let round_id = round["id"].as_i64().unwrap();
    let item_id = round["items"][0]["id"].as_i64().unwrap();

    assert_eq!(
        app.send(
            "POST",
            &format!("/api/projects/{}/revision-rounds/{round_id}/confirm", p.id),
            Some(json!({
                "items": [{ "id": item_id, "final_label": "out_of_scope", "final_price": 200_000 }]
            })),
            Some(&p.cookie),
        )
        .await
        .status,
        200
    );

    let url = format!("/api/p/{}/revision-rounds/{round_id}/respond", p.token);
    // Input tidak valid ditolak 400.
    for bad in [
        json!({ "items": [] }),
        json!({ "items": [{ "id": item_id, "decision": "maybe" }] }),
        json!({ "items": [{ "id": item_id, "decision": "rejected" }], "extra_round": "rejected" }),
    ] {
        assert_eq!(app.send("POST", &url, Some(bad.clone()), None).await.status, 400, "{bad}");
    }

    let resp = app
        .send(
            "POST",
            &url,
            Some(json!({
                "items": [{ "id": item_id, "decision": "rejected" }]
            })),
            None,
        )
        .await;
    assert_eq!(resp.status, 200, "{}", resp.body);
    let m0 = &resp.body["milestones"][0];
    assert_eq!(m0["status"], "in_progress");
    assert_eq!(m0["addendums"], json!([]));
    assert_eq!(m0["invoices"], json!([]));
    assert_eq!(m0["revision_rounds"][0]["status"], "done");
    assert_eq!(m0["revision_rounds"][0]["items"][0]["status"], "rejected");

    let ev = sqlx::query!(
        "SELECT kind, payload FROM evidence_logs WHERE project_id = $1 ORDER BY id DESC LIMIT 1",
        p.id,
    )
    .fetch_one(&app.state.db)
    .await
    .unwrap();
    assert_eq!(ev.kind, "addendum_responded");
    let payload: Value = serde_json::from_str(&ev.payload).unwrap();
    assert_eq!(payload["approved_by"], "pemegang link proyek");
    assert_eq!(payload["client_name"], "Budi");
    assert_eq!(payload["round_id"], round_id);
    assert_eq!(payload["addendum_id"], Value::Null);
    assert_eq!(payload["items"][0]["decision"], "rejected");

    // Tanpa Addendum yang disetujui, Freelancer dapat mengirim ulang Milestone tanpa unggahan baru.
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/projects/{}/milestones/{}/submit", p.id, p.concept_id),
            None,
            Some(&p.cookie),
        )
        .await
        .status,
        200
    );

    // Respon kedua ditolak 409.
    assert_eq!(
        app.send(
            "POST",
            &url,
            Some(json!({ "items": [{ "id": item_id, "decision": "approved" }] })),
            None,
        )
        .await
        .status,
        409
    );
}

#[tokio::test]
async fn scope_guard_receives_existing_addendums_in_prompt() {
    let app = common::app().await;
    app.llm.set(Some(scope_fixture("response-all-in-scope.json")));
    let p = setup_submitted_concept(&app, Some(3)).await;

    let round1 = submit_and_wait_round(
        &app,
        &p,
        p.concept_id,
        json!({ "pins": [], "note": "Sekalian desain stiker kemasan" }),
    )
    .await;
    let round1_id = round1["id"].as_i64().unwrap();
    let item1_id = round1["items"][0]["id"].as_i64().unwrap();
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/projects/{}/revision-rounds/{round1_id}/confirm", p.id),
            Some(json!({
                "items": [{ "id": item1_id, "final_label": "out_of_scope", "final_price": 150_000 }]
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
            &format!("/api/p/{}/revision-rounds/{round1_id}/respond", p.token),
            Some(json!({
                "items": [{ "id": item1_id, "decision": "approved" }]
            })),
            None,
        )
        .await
        .status,
        200
    );

    // Paket Revisi berikutnya di Milestone final harus menyertakan Addendum stiker di prompt AI.
    upload_and_submit(&app, &p, p.final_id, "final.png").await;
    submit_and_wait_round(
        &app,
        &p,
        p.final_id,
        json!({ "pins": [], "note": "Revisi ukuran stiker kemasan" }),
    )
    .await;

    let prompt = app.llm.last_prompt().expect("prompt harus tersimpan");
    assert!(prompt.contains("Sekalian desain stiker kemasan"), "{prompt}");
    assert!(prompt.contains("150000"), "{prompt}");
}


