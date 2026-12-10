mod common;

use axum::{
    body::Body,
    http::{header, Request},
};
use common::TestApp;
use http_body_util::BodyExt;
use serde_json::{json, Value};
use tower::ServiceExt;

use std::time::Duration;
use tokio::sync::RwLock;

static RECOVERY_LOCK: RwLock<()> = RwLock::const_new(());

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

async fn setup_submitted_concept(app: &TestApp) -> SubmittedProject {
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

#[tokio::test]
async fn client_submits_revision_round_for_submitted_milestone_and_records_evidence() {
    let _g = RECOVERY_LOCK.read().await;
    let app = common::app().await;
    let p = setup_submitted_concept(&app).await;
    let url = format!(
        "/api/p/{}/milestones/{}/revision-rounds",
        p.token, p.concept_id
    );

    let res = app
        .send(
            "POST",
            &url,
            Some(json!({
                "pins": [
                    { "file_id": p.concept_files[0], "x": 0.25, "y": 0.5, "comment": "Warna cokelatnya kurang gelap, samakan dengan biji kopi." },
                    { "file_id": p.concept_files[1], "x": 0.75, "y": 0.2, "comment": "Tulisan Kopi Senja agak kecil, tolong diperbesar." }
                ],
                "note": "Sekalian desain stiker buat gelas takeaway ya, 2 ukuran."
            })),
            None,
        )
        .await;
    assert_eq!(res.status, 201, "{}", res.body);
    assert_eq!(res.body["remaining_revision_quota"], 3);
    let round = &res.body["milestones"][0]["revision_rounds"][0];
    assert_eq!(round["status"], "awaiting_label");
    let items = round["items"].as_array().unwrap();
    assert_eq!(items.len(), 3);
    assert_eq!(items[0]["kind"], "pin");
    assert_eq!(items[0]["file_id"], p.concept_files[0]);
    assert_eq!(items[0]["x"], 0.25);
    assert_eq!(items[0]["y"], 0.5);
    assert_eq!(items[1]["kind"], "pin");
    assert_eq!(items[1]["file_id"], p.concept_files[1]);
    assert_eq!(items[2]["kind"], "note");
    assert_eq!(
        items[2]["comment"],
        "Sekalian desain stiker buat gelas takeaway ya, 2 ukuran."
    );

    // Peristiwa "Paket Revisi dikirim" tertulis ke Paket Bukti.
    let row = sqlx::query!(
        "SELECT kind, payload FROM evidence_logs WHERE project_id = $1 ORDER BY id DESC LIMIT 1",
        p.id,
    )
    .fetch_one(&app.state.db)
    .await
    .unwrap();
    assert_eq!(row.kind, "revision_round_sent");
    let payload: Value = serde_json::from_str(&row.payload).unwrap();
    assert_eq!(payload["milestone_id"], p.concept_id);
    assert_eq!(payload["round_id"], round["id"]);

    // Paket kedua saat masih ada paket aktif di Milestone ini ditolak.
    let dup = app
        .send(
            "POST",
            &url,
            Some(json!({ "pins": [], "note": "Tambahan lagi" })),
            None,
        )
        .await;
    assert_eq!(dup.status, 409, "{}", dup.body);
}

#[tokio::test]
async fn revision_round_rejects_invalid_status_pins_or_empty_requests() {
    let app = common::app().await;
    let p = setup_submitted_concept(&app).await;
    let concept_url = format!(
        "/api/p/{}/milestones/{}/revision-rounds",
        p.token, p.concept_id
    );
    let final_url = format!(
        "/api/p/{}/milestones/{}/revision-rounds",
        p.token, p.final_id
    );

    // Milestone masih `in_progress`.
    let res = app
        .send(
            "POST",
            &final_url,
            Some(json!({ "pins": [], "note": "Ubah warna" })),
            None,
        )
        .await;
    assert_eq!(res.status, 409, "{}", res.body);

    // Input tidak valid (400).
    let bad_cases = [
        json!({ "pins": [], "note": "   " }),
        json!({ "pins": [{ "file_id": p.concept_files[0], "x": 1.2, "y": 0.5, "comment": "Salah x" }], "note": null }),
        json!({ "pins": [{ "file_id": p.concept_files[0], "x": 0.5, "y": -0.1, "comment": "Salah y" }] }),
        json!({ "pins": [{ "file_id": p.concept_files[0], "x": 0.5, "y": 0.5, "comment": "  " }] }),
        json!({ "pins": [{ "file_id": 999_999_999, "x": 0.5, "y": 0.5, "comment": "File lain" }] }),
    ];
    for body in bad_cases {
        let res = app.send("POST", &concept_url, Some(body.clone()), None).await;
        assert_eq!(res.status, 400, "{body}: {}", res.body);
    }

    // Token salah -> 404.
    let res = app
        .send(
            "POST",
            &format!("/api/p/salah/milestones/{}/revision-rounds", p.concept_id),
            Some(json!({ "pins": [], "note": "Halo" })),
            None,
        )
        .await;
    assert_eq!(res.status, 404);

    // Setelah disetujui, Milestone terkunci dan Paket Revisi ditolak (409).
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/p/{}/milestones/{}/approve", p.token, p.concept_id),
            Some(json!({ "selected_file_id": p.concept_files[0] })),
            None,
        )
        .await
        .status,
        200
    );
    let res = app
        .send(
            "POST",
            &concept_url,
            Some(json!({ "pins": [], "note": "Sudah disetujui" })),
            None,
        )
        .await;
    assert_eq!(res.status, 409, "{}", res.body);
}

async fn poll_round_done_labeling(app: &TestApp, p: &SubmittedProject) -> Value {
    for _ in 0..50 {
        let res = app
            .send(
                "GET",
                &format!("/api/projects/{}", p.id),
                None,
                Some(&p.cookie),
            )
            .await;
        assert_eq!(res.status, 200);
        let round = &res.body["milestones"][0]["revision_rounds"][0];
        if round["status"] != "awaiting_label" {
            return round.clone();
        }
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
    panic!("Penjaga Scope tidak selesai dalam 1 detik");
}

#[tokio::test]
async fn scope_guard_runs_async_labels_sticker_and_hides_ai_from_client() {
    let _g = RECOVERY_LOCK.read().await;
    let app = common::app().await;
    app.llm.set(Some(scope_fixture("response-sticker.json")));
    app.llm.set_delay(Duration::from_millis(150));

    let p = setup_submitted_concept(&app).await;
    let start = std::time::Instant::now();
    let res = app
        .send(
            "POST",
            &format!(
                "/api/p/{}/milestones/{}/revision-rounds",
                p.token, p.concept_id
            ),
            Some(json!({
                "pins": [
                    { "file_id": p.concept_files[0], "x": 0.2, "y": 0.3, "comment": "Warna cokelatnya kurang gelap, samakan dengan biji kopi." },
                    { "file_id": p.concept_files[1], "x": 0.6, "y": 0.4, "comment": "Tulisan Kopi Senja agak kecil, tolong diperbesar." }
                ],
                "note": "Sekalian desain stiker buat gelas takeaway ya, 2 ukuran."
            })),
            None,
        )
        .await;
    // Respons kembali sebelum AI selesai (delay 150ms).
    assert!(start.elapsed() < Duration::from_millis(130));
    assert_eq!(res.status, 201, "{}", res.body);
    assert_eq!(
        res.body["milestones"][0]["revision_rounds"][0]["status"],
        "awaiting_label"
    );

    let round = poll_round_done_labeling(&app, &p).await;
    assert_eq!(round["status"], "awaiting_freelancer");
    assert!(round.get("ai_note").is_none() || round["ai_note"].is_null());
    let items = round["items"].as_array().unwrap();
    assert_eq!(items[0]["ai_label"], "in_scope");
    assert_eq!(items[0]["ai_suggested_price"], Value::Null);
    assert_eq!(items[1]["ai_label"], "in_scope");
    assert_eq!(items[1]["ai_suggested_price"], Value::Null);
    assert_eq!(items[2]["ai_label"], "out_of_scope");
    assert_eq!(items[2]["ai_suggested_price"], 150_000);
    assert!(items[2]["ai_reason"].as_str().unwrap().contains("Tidak termasuk"));

    // Rute Klien tidak pernah mengembalikan label, alasan, atau harga saran AI.
    let (status, client_body) = app.get(&format!("/api/p/{}", p.token)).await;
    assert_eq!(status, 200);
    let client_round = &client_body["milestones"][0]["revision_rounds"][0];
    assert!(client_round.get("ai_note").is_none());
    for item in client_round["items"].as_array().unwrap() {
        let obj = item.as_object().unwrap();
        assert!(!obj.contains_key("ai_label"), "{item}");
        assert!(!obj.contains_key("ai_reason"), "{item}");
        assert!(!obj.contains_key("ai_suggested_price"), "{item}");
    }
}

async fn assert_fallback_round(app: &TestApp, p: &SubmittedProject) {
    let round = poll_round_done_labeling(app, p).await;
    assert_eq!(round["status"], "awaiting_freelancer");
    assert_eq!(
        round["ai_note"],
        "AI tidak tersedia, silakan beri label manual"
    );
    for item in round["items"].as_array().unwrap() {
        assert_eq!(item["ai_label"], "in_scope");
        assert_eq!(item["ai_reason"], Value::Null);
        assert_eq!(item["ai_suggested_price"], Value::Null);
    }
}

#[tokio::test]
async fn scope_guard_falls_back_on_bad_json_error_and_timeout() {
    let _g = RECOVERY_LOCK.read().await;
    for (label, resp, delay_ms, timeout_ms) in [
        (
            "wrong-schema",
            Some(scope_fixture("response-wrong-schema.json")),
            0,
            15_000,
        ),
        (
            "not-json",
            Some(scope_fixture("response-not-json.txt")),
            0,
            15_000,
        ),
        ("error", None, 0, 15_000),
        (
            "timeout",
            Some(scope_fixture("response-sticker.json")),
            200,
            40,
        ),
    ] {
        let mut app = common::app().await;
        app.state.llm_timeout = Duration::from_millis(timeout_ms);
        app.llm.set(resp);
        app.llm.set_delay(Duration::from_millis(delay_ms));

        let p = setup_submitted_concept(&app).await;
        let res = app
            .send(
                "POST",
                &format!(
                    "/api/p/{}/milestones/{}/revision-rounds",
                    p.token, p.concept_id
                ),
                Some(json!({
                    "pins": [
                        { "file_id": p.concept_files[0], "x": 0.2, "y": 0.3, "comment": "Warna" },
                        { "file_id": p.concept_files[1], "x": 0.6, "y": 0.4, "comment": "Ukuran" }
                    ],
                    "note": "Stiker"
                })),
                None,
            )
            .await;
        assert_eq!(res.status, 201, "{label}: {}", res.body);
        assert_fallback_round(&app, &p).await;
    }
}

#[tokio::test]
async fn startup_recovery_labels_pending_rounds_with_fallback() {
    let _g = RECOVERY_LOCK.write().await;
    let app = common::app().await;
    let p = setup_submitted_concept(&app).await;
    // Simulasikan paket yang tertinggal dalam `awaiting_label` sebelum server mati.
    let round_id: i64 = sqlx::query_scalar!(
        "INSERT INTO revision_rounds (project_id, milestone_id, status)
         VALUES ($1, $2, 'awaiting_label') RETURNING id",
        p.id,
        p.concept_id,
    )
    .fetch_one(&app.state.db)
    .await
    .unwrap();
    sqlx::query!(
        "INSERT INTO scope_items (round_id, kind, comment) VALUES ($1, 'note', 'Ubah warna')",
        round_id,
    )
    .execute(&app.state.db)
    .await
    .unwrap();

    sealed_api::recover_awaiting_revision_rounds(&app.state.db)
        .await
        .unwrap();

    let res = app
        .send(
            "GET",
            &format!("/api/projects/{}", p.id),
            None,
            Some(&p.cookie),
        )
        .await;
    assert_eq!(res.status, 200);
    let round = &res.body["milestones"][0]["revision_rounds"][0];
    assert_eq!(round["status"], "awaiting_freelancer");
    assert_eq!(
        round["ai_note"],
        "AI tidak tersedia, silakan beri label manual"
    );
    assert_eq!(round["items"][0]["ai_label"], "in_scope");
    assert_eq!(round["items"][0]["ai_suggested_price"], Value::Null);
}

#[tokio::test]
async fn scope_guard_enforces_per_project_ai_call_limit_and_sends_indonesian_prompt() {
    let _g = RECOVERY_LOCK.read().await;

    // 1. Batas 20 panggilan tercapai -> tidak memanggil LLM dan langsung jatuh ke cadangan.
    let app = common::app().await;
    app.llm.set(Some(scope_fixture("response-sticker.json")));
    let p = setup_submitted_concept(&app).await;
    sqlx::query!("UPDATE projects SET ai_calls_used = 20 WHERE id = $1", p.id)
        .execute(&app.state.db)
        .await
        .unwrap();

    let res = app
        .send(
            "POST",
            &format!(
                "/api/p/{}/milestones/{}/revision-rounds",
                p.token, p.concept_id
            ),
            Some(json!({
                "pins": [
                    { "file_id": p.concept_files[0], "x": 0.2, "y": 0.3, "comment": "Warna" },
                    { "file_id": p.concept_files[1], "x": 0.6, "y": 0.4, "comment": "Ukuran" }
                ],
                "note": "Stiker"
            })),
            None,
        )
        .await;
    assert_eq!(res.status, 201, "{}", res.body);
    assert_fallback_round(&app, &p).await;
    assert_eq!(app.llm.calls(), 0);

    // 2. Masih di bawah batas -> memanggil LLM, menambah ai_calls_used, prompt berbahasa Indonesia.
    let app2 = common::app().await;
    app2.llm.set(Some(scope_fixture("response-all-in-scope.json")));
    let p2 = setup_submitted_concept(&app2).await;
    sqlx::query!("UPDATE projects SET ai_calls_used = 19 WHERE id = $1", p2.id)
        .execute(&app2.state.db)
        .await
        .unwrap();

    let res2 = app2
        .send(
            "POST",
            &format!(
                "/api/p/{}/milestones/{}/revision-rounds",
                p2.token, p2.concept_id
            ),
            Some(json!({
                "pins": [
                    { "file_id": p2.concept_files[0], "x": 0.1, "y": 0.2, "comment": "Rapikan tepi" },
                    { "file_id": p2.concept_files[1], "x": 0.3, "y": 0.4, "comment": "Terangkan warna" }
                ],
                "note": "Sedikit penyesuaian kontras"
            })),
            None,
        )
        .await;
    assert_eq!(res2.status, 201, "{}", res2.body);
    let round2 = poll_round_done_labeling(&app2, &p2).await;
    assert_eq!(round2["status"], "awaiting_freelancer");
    assert_eq!(app2.llm.calls(), 1);

    let used: i32 = sqlx::query_scalar!(
        "SELECT ai_calls_used FROM projects WHERE id = $1",
        p2.id,
    )
    .fetch_one(&app2.state.db)
    .await
    .unwrap();
    assert_eq!(used, 20);

    let prompt = app2.llm.last_prompt().expect("prompt harus tersimpan");
    assert!(prompt.contains("Penjaga Scope"), "{prompt}");
    assert!(prompt.contains("Rapikan tepi"), "{prompt}");
    assert!(prompt.contains("Sedikit penyesuaian kontras"), "{prompt}");
}
