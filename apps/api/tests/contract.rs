mod common;

use common::TestApp;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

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

/// Buat proyek jalur pintas; kembalikan (id proyek, token dari link).
async fn create_project(app: &TestApp, cookie: &str, name: &str, category: &str) -> (i64, String) {
    let res = app
        .send(
            "POST",
            "/api/projects",
            Some(json!({
                "name": name,
                "category": category,
                "client_name": "Kopi Senja",
                "client_whatsapp": "081234567890",
                "price": 1_000_000,
            })),
            Some(cookie),
        )
        .await;
    assert_eq!(res.status, 201, "{}", res.body);
    let link = res.body["client_link"].as_str().unwrap();
    let token = link.strip_prefix("/p/").unwrap().to_owned();
    (res.body["id"].as_i64().unwrap(), token)
}

#[tokio::test]
async fn freelancer_creates_project_with_category_default_contract() {
    let app = common::app().await;
    let cookie = account(&app, "freelancer").await;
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
    let c = &res.body["contract"];
    assert_eq!(c["status"], "draft");
    assert_eq!(c["price"], 1_500_000);
    assert_eq!(c["revision_quota"], 3);
    assert_eq!(c["extra_revision_price"], 50_000);
    assert_eq!(
        c["milestones"],
        json!([{ "title": "Konsep", "percent": 50 }, { "title": "Final", "percent": 50 }])
    );
    for key in [
        "deliverable",
        "initial_concepts",
        "format",
        "revision_quota",
        "milestones_payment",
        "deadline",
        "exclusions",
        "usage_rights",
    ] {
        assert!(
            !c["scope"][key].as_str().unwrap().is_empty(),
            "butir {key} kosong"
        );
    }
    assert!(res.body["client_whatsapp"].is_null());

    let illus = app
        .send(
            "POST",
            "/api/projects",
            Some(json!({ "name": "Maskot", "category": "illustration", "client_name": "A", "price": 1 })),
            Some(&cookie),
        )
        .await;
    assert_ne!(
        illus.body["contract"]["scope"]["deliverable"],
        c["scope"]["deliverable"]
    );
}

#[tokio::test]
async fn link_token_is_32_random_bytes_stored_only_as_hash() {
    let app = common::app().await;
    let cookie = account(&app, "freelancer").await;
    let (id, token) = create_project(&app, &cookie, "Logo", "graphic_design").await;
    let (_, other) = create_project(&app, &cookie, "Logo", "graphic_design").await;
    // 32 byte base64url tanpa padding = 43 karakter.
    assert_eq!(token.len(), 43, "{token}");
    assert!(token
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_'));
    assert_ne!(token, other);
    // Hash tidak terlihat dari API, jadi diperiksa langsung di tabel.
    let row: Value = sqlx::query_scalar!(
        r#"SELECT to_jsonb(p) AS "row!" FROM projects p WHERE id = $1"#,
        id,
    )
    .fetch_one(&app.state.db)
    .await
    .unwrap();
    assert!(!row.to_string().contains(&token));
    let stored: Vec<u8> = sqlx::query_scalar!(
        "SELECT client_token_hash FROM projects WHERE id = $1",
        id,
    )
    .fetch_one(&app.state.db)
    .await
    .unwrap();
    assert_eq!(stored, Sha256::digest(token.as_bytes()).to_vec());
}

#[tokio::test]
async fn only_freelancer_can_create_project() {
    let app = common::app().await;
    let client = account(&app, "client").await;
    let body = json!({ "name": "X", "category": "illustration", "client_name": "A", "price": 1 });
    let res = app
        .send("POST", "/api/projects", Some(body.clone()), Some(&client))
        .await;
    assert_eq!(res.status, 403);
    let res = app.send("POST", "/api/projects", Some(body), None).await;
    assert_eq!(res.status, 401);
}

#[tokio::test]
async fn create_project_rejects_invalid_input() {
    let app = common::app().await;
    let cookie = account(&app, "freelancer").await;
    for body in [
        json!({ "name": " ", "category": "illustration", "client_name": "A", "price": 1 }),
        json!({ "name": "X", "category": "video", "client_name": "A", "price": 1 }),
        json!({ "name": "X", "category": "illustration", "client_name": "", "price": 1 }),
        json!({ "name": "X", "category": "illustration", "client_name": "A", "price": 0 }),
    ] {
        let res = app
            .send("POST", "/api/projects", Some(body.clone()), Some(&cookie))
            .await;
        assert_eq!(res.status, 400, "{body}");
    }
}

#[tokio::test]
async fn unparseable_body_is_400_with_message() {
    let app = common::app().await;
    let cookie = account(&app, "freelancer").await;
    for body in [
        json!({ "name": "X", "category": "illustration", "client_name": "A", "price": "abc" }),
        json!({ "name": "X", "category": "illustration" }),
    ] {
        let res = app
            .send("POST", "/api/projects", Some(body.clone()), Some(&cookie))
            .await;
        assert_eq!(res.status, 400, "{body}");
        assert_eq!(res.body["message"], "Data yang dikirim tidak valid.", "{body}");
    }
}

fn edited_contract() -> Value {
    json!({
        "price": 2_000_000,
        "scope": {
            "deliverable": "1 logo final",
            "initial_concepts": "2 konsep",
            "format": "PNG, SVG",
            "revision_quota": "2 Putaran",
            "milestones_payment": "30% konsep, 30% sketsa, 40% final",
            "deadline": "10 hari kerja",
            "exclusions": "Stiker, kemasan",
            "usage_rights": "Hak pakai penuh setelah lunas",
        },
        "milestones": [
            { "title": "Konsep", "percent": 30 },
            { "title": "Sketsa", "percent": 30 },
            { "title": "Final", "percent": 40 },
        ],
        "revision_quota": 2,
        "extra_revision_price": 75_000,
    })
}

#[tokio::test]
async fn freelancer_edits_draft_contract() {
    let app = common::app().await;
    let cookie = account(&app, "freelancer").await;
    let (id, _) = create_project(&app, &cookie, "Logo", "graphic_design").await;
    let uri = format!("/api/projects/{id}/contract");
    let res = app
        .send("PUT", &uri, Some(edited_contract()), Some(&cookie))
        .await;
    assert_eq!(res.status, 200, "{}", res.body);

    let res = app
        .send("GET", &format!("/api/projects/{id}"), None, Some(&cookie))
        .await;
    assert_eq!(res.status, 200);
    let c = &res.body["contract"];
    assert_eq!(c["status"], "draft");
    assert_eq!(c["price"], 2_000_000);
    assert_eq!(c["scope"]["exclusions"], "Stiker, kemasan");
    assert_eq!(
        c["milestones"][1],
        json!({ "title": "Sketsa", "percent": 30 })
    );
    assert_eq!(c["milestones"].as_array().unwrap().len(), 3);
    assert_eq!(c["revision_quota"], 2);
    assert_eq!(c["extra_revision_price"], 75_000);
}

#[tokio::test]
async fn contract_edit_rejects_invalid_contract() {
    let app = common::app().await;
    let cookie = account(&app, "freelancer").await;
    let (id, _) = create_project(&app, &cookie, "Logo", "graphic_design").await;
    let uri = format!("/api/projects/{id}/contract");
    let mut bad_sum = edited_contract();
    bad_sum["milestones"][0]["percent"] = 50.into();
    let mut no_milestone = edited_contract();
    no_milestone["milestones"] = json!([]);
    let mut negative_quota = edited_contract();
    negative_quota["revision_quota"] = (-1).into();
    let mut zero_extra_price = edited_contract();
    zero_extra_price["extra_revision_price"] = 0.into();
    let mut negative_extra_price = edited_contract();
    negative_extra_price["extra_revision_price"] = (-1).into();
    let mut empty_title = edited_contract();
    empty_title["milestones"][0]["title"] = " ".into();
    for body in [
        bad_sum,
        no_milestone,
        negative_quota,
        zero_extra_price,
        negative_extra_price,
        empty_title,
    ] {
        let res = app
            .send("PUT", &uri, Some(body.clone()), Some(&cookie))
            .await;
        assert_eq!(res.status, 400, "{body}");
    }
}

#[tokio::test]
async fn freelancer_cannot_read_or_change_another_freelancers_project() {
    let app = common::app().await;
    let owner = account(&app, "freelancer").await;
    let other = account(&app, "freelancer").await;
    let (id, _) = create_project(&app, &owner, "Logo", "graphic_design").await;
    let res = app
        .send("GET", &format!("/api/projects/{id}"), None, Some(&other))
        .await;
    assert_eq!(res.status, 404);
    for (method, path, body) in [
        ("PUT", "contract", Some(edited_contract())),
        ("POST", "contract/send", None),
        ("POST", "contract/withdraw", None),
    ] {
        let res = app
            .send(
                method,
                &format!("/api/projects/{id}/{path}"),
                body,
                Some(&other),
            )
            .await;
        assert_eq!(res.status, 404, "{path}");
    }
}

async fn post(app: &TestApp, uri: &str, body: Option<Value>, cookie: Option<&str>) -> u16 {
    app.send("POST", uri, body, cookie).await.status
}

fn approve_uri(token: &str) -> String {
    format!("/api/p/{token}/contract/approve")
}

#[tokio::test]
async fn send_locks_contract_and_withdraw_unlocks_it() {
    let app = common::app().await;
    let cookie = account(&app, "freelancer").await;
    let (id, _) = create_project(&app, &cookie, "Logo", "graphic_design").await;
    let base = format!("/api/projects/{id}/contract");
    let edit = |c: &str| {
        let (app, base, c) = (&app, base.clone(), c.to_owned());
        async move {
            app.send("PUT", &base, Some(edited_contract()), Some(&c))
                .await
                .status
        }
    };

    assert_eq!(
        post(&app, &format!("{base}/withdraw"), None, Some(&cookie)).await,
        409
    );
    assert_eq!(
        post(&app, &format!("{base}/send"), None, Some(&cookie)).await,
        200
    );
    assert_eq!(edit(&cookie).await, 409);
    assert_eq!(
        post(&app, &format!("{base}/send"), None, Some(&cookie)).await,
        409
    );
    assert_eq!(
        post(&app, &format!("{base}/withdraw"), None, Some(&cookie)).await,
        200
    );
    assert_eq!(edit(&cookie).await, 200);
}

#[tokio::test]
async fn client_reads_and_approves_contract_through_link() {
    let app = common::app().await;
    let cookie = account(&app, "freelancer").await;
    let (id, token) = create_project(&app, &cookie, "Logo", "graphic_design").await;

    // Draft belum dikirim belum bisa dibaca atau disetujui Klien.
    let (status, _) = app.get(&format!("/api/p/{token}")).await;
    assert_eq!(status, 409);
    let name = json!({ "name": "Budi Kopi Senja" });
    assert_eq!(
        post(&app, &approve_uri(&token), Some(name.clone()), None).await,
        409
    );

    post(
        &app,
        &format!("/api/projects/{id}/contract/send"),
        None,
        Some(&cookie),
    )
    .await;
    assert_eq!(
        post(
            &app,
            &approve_uri(&token),
            Some(json!({ "name": "  " })),
            None
        )
        .await,
        400
    );
    let (status, body) = app.get(&format!("/api/p/{token}")).await;
    assert_eq!(status, 200);
    assert_eq!(body["name"], "Logo");
    assert_eq!(body["contract"]["status"], "sent");
    let res = app
        .send("POST", &approve_uri(&token), Some(name.clone()), None)
        .await;
    assert_eq!(res.status, 200, "{}", res.body);
    let c = &res.body["contract"];
    assert_eq!(c["status"], "approved");
    assert_eq!(c["approved_name"], "Budi Kopi Senja");
    assert!(c["approved_at"].is_string());

    let res = app
        .send("GET", &format!("/api/projects/{id}"), None, Some(&cookie))
        .await;
    assert_eq!(res.body["contract"]["status"], "approved");
}

#[tokio::test]
async fn approved_contract_rejects_every_change() {
    let app = common::app().await;
    let cookie = account(&app, "freelancer").await;
    let (id, token) = create_project(&app, &cookie, "Logo", "graphic_design").await;
    let base = format!("/api/projects/{id}/contract");
    post(&app, &format!("{base}/send"), None, Some(&cookie)).await;
    let name = json!({ "name": "Budi" });
    assert_eq!(
        post(&app, &approve_uri(&token), Some(name.clone()), None).await,
        200
    );

    let res = app
        .send("PUT", &base, Some(edited_contract()), Some(&cookie))
        .await;
    assert_eq!(res.status, 409);
    assert_eq!(
        post(&app, &format!("{base}/withdraw"), None, Some(&cookie)).await,
        409
    );
    assert_eq!(
        post(&app, &format!("{base}/send"), None, Some(&cookie)).await,
        409
    );
    assert_eq!(
        post(
            &app,
            &approve_uri(&token),
            Some(json!({ "name": "Lain" })),
            None
        )
        .await,
        409
    );
    let (_, body) = app.get(&format!("/api/p/{token}")).await;
    assert_eq!(body["contract"]["approved_name"], "Budi");
}

#[tokio::test]
async fn wrong_token_is_404_and_token_only_reaches_its_own_project() {
    let app = common::app().await;
    let cookie = account(&app, "freelancer").await;
    let (id_a, token_a) = create_project(&app, &cookie, "Proyek A", "graphic_design").await;
    let (id_b, token_b) = create_project(&app, &cookie, "Proyek B", "illustration").await;
    for id in [id_a, id_b] {
        post(
            &app,
            &format!("/api/projects/{id}/contract/send"),
            None,
            Some(&cookie),
        )
        .await;
    }

    let forged = "A".repeat(43);
    for token in [forged.as_str(), "short", ""] {
        let (status, _) = app.get(&format!("/api/p/{token}")).await;
        assert_eq!(status, 404, "{token}");
        let status = post(
            &app,
            &approve_uri(token),
            Some(json!({ "name": "X" })),
            None,
        )
        .await;
        assert_eq!(status, 404, "{token}");
    }

    let (_, a) = app.get(&format!("/api/p/{token_a}")).await;
    assert_eq!(a["id"], id_a);
    assert_eq!(a["name"], "Proyek A");
    assert_eq!(
        post(
            &app,
            &approve_uri(&token_a),
            Some(json!({ "name": "X" })),
            None
        )
        .await,
        200
    );
    let (_, b) = app.get(&format!("/api/p/{token_b}")).await;
    assert_eq!(b["id"], id_b);
    assert_eq!(b["contract"]["status"], "sent");
}

#[tokio::test]
async fn contract_approval_starts_project_evidence_chain() {
    let app = common::app().await;
    let cookie = account(&app, "freelancer").await;
    let (id, token) = create_project(&app, &cookie, "Logo", "graphic_design").await;
    post(
        &app,
        &format!("/api/projects/{id}/contract/send"),
        None,
        Some(&cookie),
    )
    .await;
    post(
        &app,
        &approve_uri(&token),
        Some(json!({ "name": "Budi" })),
        None,
    )
    .await;

    // Belum ada API pembaca Paket Bukti, jadi rantai diperiksa langsung di tabel.
    let rows = sqlx::query!(
        r#"SELECT kind, payload,
                  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "created_at!",
                  prev_hash, hash
           FROM evidence_logs WHERE project_id = $1 ORDER BY id"#,
        id,
    )
    .fetch_all(&app.state.db)
    .await
    .unwrap();
    assert_eq!(rows.len(), 1);
    let r = &rows[0];
    assert_eq!(r.kind, "contract_approved");
    assert!(r.prev_hash.is_none());
    let expected =
        Sha256::digest(format!("{}{}{}", r.kind, r.payload, r.created_at).as_bytes()).to_vec();
    assert_eq!(r.hash, expected);
    let p: Value = serde_json::from_str(&r.payload).unwrap();
    assert_eq!(p["approved_by"], "pemegang link proyek");
    assert_eq!(p["client_name"], "Budi");
    assert_eq!(p["contract"]["milestones"][0]["title"], "Konsep");

    // Peristiwa berikutnya menyambung ke hash sebelumnya.
    let mut tx = app.state.db.begin().await.unwrap();
    sealed_api::evidence::append(&mut tx, id, "test_event", &json!({ "n": 2 }))
        .await
        .unwrap();
    tx.commit().await.unwrap();
    let last = sqlx::query!(
        r#"SELECT prev_hash, payload,
                  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "created_at!",
                  hash
           FROM evidence_logs WHERE project_id = $1 ORDER BY id DESC LIMIT 1"#,
        id,
    )
    .fetch_one(&app.state.db)
    .await
    .unwrap();
    let prev = last.prev_hash.unwrap();
    assert_eq!(prev, r.hash);
    let mut h = Sha256::new();
    h.update(&prev);
    h.update(format!("test_event{}{}", last.payload, last.created_at));
    assert_eq!(last.hash, h.finalize().to_vec());
}

#[tokio::test]
async fn freelancer_sees_same_link_again_and_db_keeps_it_encrypted() {
    let app = common::app().await;
    let cookie = account(&app, "freelancer").await;
    let (id, token) = create_project(&app, &cookie, "Logo", "graphic_design").await;
    let res = app
        .send("GET", &format!("/api/projects/{id}"), None, Some(&cookie))
        .await;
    assert_eq!(res.body["client_link"], format!("/p/{token}"));
    // Klien sudah memegang link; respons untuknya tidak perlu memuatnya.
    post(
        &app,
        &format!("/api/projects/{id}/contract/send"),
        None,
        Some(&cookie),
    )
    .await;
    let (_, body) = app.get(&format!("/api/p/{token}")).await;
    assert!(body.get("client_link").is_none());

    let encrypted: Vec<u8> = sqlx::query_scalar!(
        "SELECT client_token_encrypted FROM projects WHERE id = $1",
        id,
    )
    .fetch_one(&app.state.db)
    .await
    .unwrap();
    assert!(!encrypted
        .windows(token.len())
        .any(|w| w == token.as_bytes()));
}
