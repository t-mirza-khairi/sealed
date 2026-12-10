mod common;

use common::TestApp;
use serde_json::json;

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

fn coffee_brief() -> serde_json::Value {
    json!({
        "category": "graphic_design",
        "title": "Logo untuk kedai Kopi Senja",
        "description": "Butuh logo baru untuk kedai kopi kecil di Malang. Nuansa hangat, ada unsur biji kopi. Mau lihat beberapa pilihan dulu sebelum final.",
        "budget": 1_500_000,
        "deadline": "2026-12-20",
        "city": "Malang",
    })
}

#[tokio::test]
async fn only_client_can_post_valid_brief_with_no_missing_items() {
    let app = common::app().await;
    let freelancer = register(&app, "freelancer").await;
    let client = register(&app, "client").await;

    let unauth = app.send("POST", "/api/briefs", Some(coffee_brief()), None).await;
    assert_eq!(unauth.status, 401);

    let forbidden = app
        .send("POST", "/api/briefs", Some(coffee_brief()), Some(&freelancer))
        .await;
    assert_eq!(forbidden.status, 403);

    let bad_category = app
        .send(
            "POST",
            "/api/briefs",
            Some(json!({
                "category": "video_editing",
                "title": "Edit video",
                "description": "Butuh edit video",
                "budget": 500_000,
                "deadline": "2026-12-20",
                "city": "Malang",
            })),
            Some(&client),
        )
        .await;
    assert_eq!(bad_category.status, 400);

    app.llm.set(Some(
        json!({
            "is_ghostwriting": false,
            "ghostwriting_reason": null,
            "missing_items": []
        })
        .to_string(),
    ));

    let ok = app
        .send("POST", "/api/briefs", Some(coffee_brief()), Some(&client))
        .await;
    assert_eq!(ok.status, 201, "{}", ok.body);
    assert_eq!(ok.body["status"], "open");
    assert_eq!(ok.body["category"], "graphic_design");
    assert_eq!(ok.body["title"], "Logo untuk kedai Kopi Senja");
    assert_eq!(ok.body["budget"], 1_500_000);
    assert_eq!(ok.body["deadline"], "2026-12-20");
    assert_eq!(ok.body["city"], "Malang");
    assert_eq!(ok.body["missing_items"], json!([]));
    assert_eq!(ok.body["fallback"], false);
    assert_eq!(app.llm.calls(), 1);
}

#[tokio::test]
async fn brief_with_ghostwriting_words_is_rejected_without_calling_ai() {
    let app = common::app().await;
    let client = register(&app, "client").await;

    for bad_text in [
        "Butuh bantuan pengerjaan skripsi bab 1 sampai 5",
        "Desain presentasi tugas kuliah mata kuliah manajemen",
        "Tolong buatkan makalah ekonomi makro",
        "Jasa push rank game online sampai mythic",
        "Cari joki tugas desain cepat",
        "Tambah 5000 followers Instagram toko",
    ] {
        let res = app
            .send(
                "POST",
                "/api/briefs",
                Some(json!({
                    "category": "graphic_design",
                    "title": "Proyek cepat",
                    "description": bad_text,
                    "budget": 500_000,
                    "deadline": "2026-12-20",
                    "city": "Malang",
                    "confirm": true,
                })),
                Some(&client),
            )
            .await;
        assert_eq!(res.status, 400, "seharusnya ditolak untuk: {bad_text}");
        let msg = res.body["message"].as_str().unwrap_or_default();
        assert!(
            msg.to_lowercase().contains("joki"),
            "alasan harus menyebut joki: {msg}"
        );
        assert_eq!(
            app.llm.calls(),
            0,
            "AI tidak boleh dipanggil untuk: {bad_text}"
        );
    }

    app.llm.set(Some(
        json!({
            "is_ghostwriting": false,
            "ghostwriting_reason": null,
            "missing_items": []
        })
        .to_string(),
    ));
    let false_positive_check = app
        .send(
            "POST",
            "/api/briefs",
            Some(json!({
                "category": "product_photo_editing",
                "title": "Foto produk minuman berkualitas",
                "description": "Butuh edit foto produk untuk meningkatkan kualitas tampilan katalog.",
                "budget": 750_000,
                "deadline": "2026-12-20",
                "city": "Malang",
            })),
            Some(&client),
        )
        .await;
    assert_eq!(
        false_positive_check.status, 201,
        "{}",
        false_positive_check.body
    );
    assert_eq!(app.llm.calls(), 1);
}

#[tokio::test]
async fn ai_ghostwriting_response_rejects_brief_with_reason_and_no_override() {
    let app = common::app().await;
    let client = register(&app, "client").await;
    let fixture = include_str!("../fixtures/llm/brief-check/response-ghostwriting.json");
    app.llm.set(Some(fixture.to_owned()));

    let res = app
        .send(
            "POST",
            "/api/briefs",
            Some(json!({
                "category": "graphic_design",
                "title": "Poster mata kuliah desain",
                "description": "Tolong kerjakan poster untuk pengumpulan kuliah atas nama saya.",
                "budget": 300_000,
                "deadline": "2026-12-20",
                "city": "Malang",
                "confirm": true,
            })),
            Some(&client),
        )
        .await;

    assert_eq!(res.status, 400, "{}", res.body);
    assert_eq!(
        res.body["message"],
        "Brief meminta pengerjaan tugas desain mata kuliah atas nama orang lain."
    );
    assert_eq!(app.llm.calls(), 1);
}

#[tokio::test]
async fn missing_items_returns_checklist_then_client_can_complete_or_confirm() {
    let app = common::app().await;
    let client = register(&app, "client").await;
    let other_client = register(&app, "client").await;

    let missing_fixture = include_str!("../fixtures/llm/brief-check/response-missing-items.json");
    app.llm.set(Some(missing_fixture.to_owned()));

    let first = app
        .send("POST", "/api/briefs", Some(coffee_brief()), Some(&client))
        .await;
    assert_eq!(first.status, 200, "{}", first.body);
    assert_eq!(first.body["status"], "draft");
    assert_eq!(
        first.body["missing_items"],
        json!([
            "format_and_size",
            "revision_quota",
            "exclusions",
            "usage_rights"
        ])
    );
    assert_eq!(first.body["fallback"], false);
    let brief_id = first.body["id"].as_i64().unwrap();
    assert_eq!(app.llm.calls(), 1);

    // Klien lain tidak boleh menyentuh draft ini.
    let hijack = app
        .send(
            "POST",
            "/api/briefs",
            Some(json!({
                "brief_id": brief_id,
                "category": "graphic_design",
                "title": "Logo untuk kedai Kopi Senja",
                "description": "Diambil alih",
                "budget": 1_500_000,
                "deadline": "2026-12-20",
                "city": "Malang",
                "confirm": true,
            })),
            Some(&other_client),
        )
        .await;
    assert_eq!(hijack.status, 404);

    // Klien memilih "Tetap posting" tanpa mengubah teks -> langsung open tanpa panggilan AI tambahan.
    let confirmed = app
        .send(
            "POST",
            "/api/briefs",
            Some(json!({
                "brief_id": brief_id,
                "category": "graphic_design",
                "title": "Logo untuk kedai Kopi Senja",
                "description": "Butuh logo baru untuk kedai kopi kecil di Malang. Nuansa hangat, ada unsur biji kopi. Mau lihat beberapa pilihan dulu sebelum final.",
                "budget": 1_500_000,
                "deadline": "2026-12-20",
                "city": "Malang",
                "confirm": true,
            })),
            Some(&client),
        )
        .await;
    assert_eq!(confirmed.status, 201, "{}", confirmed.body);
    assert_eq!(confirmed.body["id"], brief_id);
    assert_eq!(confirmed.body["status"], "open");
    assert_eq!(app.llm.calls(), 1);

    // Brief yang sudah open tidak bisa di-recheck lewat POST /api/briefs.
    let already_open = app
        .send(
            "POST",
            "/api/briefs",
            Some(json!({
                "brief_id": brief_id,
                "category": "graphic_design",
                "title": "Logo untuk kedai Kopi Senja",
                "description": "Diubah lagi",
                "budget": 1_500_000,
                "deadline": "2026-12-20",
                "city": "Malang",
            })),
            Some(&client),
        )
        .await;
    assert_eq!(already_open.status, 409);

    // Jalur melengkapi dari checklist pada draft baru:
    let draft2 = app
        .send("POST", "/api/briefs", Some(coffee_brief()), Some(&client))
        .await;
    assert_eq!(draft2.status, 200);
    let draft2_id = draft2.body["id"].as_i64().unwrap();
    assert_eq!(app.llm.calls(), 2);

    app.llm.set(Some(
        json!({
            "is_ghostwriting": false,
            "ghostwriting_reason": null,
            "missing_items": []
        })
        .to_string(),
    ));
    let completed = app
        .send(
            "POST",
            "/api/briefs",
            Some(json!({
                "brief_id": draft2_id,
                "category": "graphic_design",
                "title": "Logo untuk kedai Kopi Senja",
                "description": "Butuh logo baru untuk kedai kopi kecil di Malang. Format PNG transparan dan SVG, revisi maksimal 3 putaran, tidak termasuk kartu nama, hak pakai penuh setelah lunas.",
                "budget": 1_500_000,
                "deadline": "2026-12-20",
                "city": "Malang",
            })),
            Some(&client),
        )
        .await;
    assert_eq!(completed.status, 201, "{}", completed.body);
    assert_eq!(completed.body["id"], draft2_id);
    assert_eq!(completed.body["status"], "open");
    assert_eq!(completed.body["missing_items"], json!([]));
    assert_eq!(app.llm.calls(), 3);
}

#[tokio::test]
async fn fallback_on_invalid_json_error_and_timeout_allows_posting() {
    let mut app = common::app().await;
    app.state.llm_timeout = std::time::Duration::from_millis(20);
    let client = register(&app, "client").await;

    // 1) response-not-json.txt
    let not_json = include_str!("../fixtures/llm/brief-check/response-not-json.txt");
    app.llm.set(Some(not_json.to_owned()));
    let r1 = app
        .send("POST", "/api/briefs", Some(coffee_brief()), Some(&client))
        .await;
    assert_eq!(r1.status, 200, "{}", r1.body);
    assert_eq!(r1.body["fallback"], true);
    assert_eq!(r1.body["status"], "draft");
    assert!(!r1.body["missing_items"].as_array().unwrap().is_empty());
    let id1 = r1.body["id"].as_i64().unwrap();

    let p1 = app
        .send(
            "POST",
            "/api/briefs",
            Some(json!({
                "brief_id": id1,
                "category": "graphic_design",
                "title": "Logo untuk kedai Kopi Senja",
                "description": "Butuh logo baru untuk kedai kopi kecil di Malang. Nuansa hangat, ada unsur biji kopi. Mau lihat beberapa pilihan dulu sebelum final.",
                "budget": 1_500_000,
                "deadline": "2026-12-20",
                "city": "Malang",
                "confirm": true,
            })),
            Some(&client),
        )
        .await;
    assert_eq!(p1.status, 201, "{}", p1.body);
    assert_eq!(p1.body["status"], "open");
    assert_eq!(p1.body["fallback"], true);

    // 2) Error (None) dengan confirm: true langsung posting lewat cadangan
    app.llm.set(None);
    let mut direct_coffee = coffee_brief();
    direct_coffee["confirm"] = json!(true);
    let r2 = app
        .send("POST", "/api/briefs", Some(direct_coffee), Some(&client))
        .await;
    assert_eq!(r2.status, 201, "{}", r2.body);
    assert_eq!(r2.body["status"], "open");
    assert_eq!(r2.body["fallback"], true);

    // 3) Timeout -> jatuh ke cadangan; tetap bisa diposting
    app.llm.set(Some(
        json!({
            "is_ghostwriting": false,
            "ghostwriting_reason": null,
            "missing_items": []
        })
        .to_string(),
    ));
    app.llm.set_delay(std::time::Duration::from_millis(80));
    let mut timeout_coffee = coffee_brief();
    timeout_coffee["confirm"] = json!(true);
    let r3 = app
        .send("POST", "/api/briefs", Some(timeout_coffee), Some(&client))
        .await;
    assert_eq!(r3.status, 201, "{}", r3.body);
    assert_eq!(r3.body["status"], "open");
    assert_eq!(r3.body["fallback"], true);
}

#[tokio::test]
async fn ai_calls_are_capped_per_brief_and_list_excludes_drafts() {
    let app = common::app().await;
    let client = register(&app, "client").await;
    let freelancer = register(&app, "freelancer").await;

    let missing_fixture = include_str!("../fixtures/llm/brief-check/response-missing-items.json");
    app.llm.set(Some(missing_fixture.to_owned()));

    let mut brief_id = None;
    for i in 1..=6 {
        let mut payload = coffee_brief();
        payload["description"] = json!(format!(
            "Butuh logo kedai kopi Malang versi {i}. Mau lihat beberapa konsep dulu."
        ));
        if let Some(id) = brief_id {
            payload["brief_id"] = json!(id);
        }
        let res = app
            .send("POST", "/api/briefs", Some(payload), Some(&client))
            .await;
        assert_eq!(res.status, 200, "iterasi {i}: {}", res.body);
        brief_id = Some(res.body["id"].as_i64().unwrap());
        if i <= 5 {
            assert_eq!(res.body["fallback"], false, "iterasi {i}");
        } else {
            assert_eq!(res.body["fallback"], true, "iterasi {i} harus fallback");
        }
    }
    assert_eq!(app.llm.calls(), 5);

    // Draft tidak tampil di GET /api/briefs
    let list_before = app.send("GET", "/api/briefs", None, Some(&client)).await;
    assert_eq!(list_before.status, 200, "{}", list_before.body);
    let id = brief_id.unwrap();
    assert!(!list_before
        .body
        .as_array()
        .unwrap()
        .iter()
        .any(|b| b["id"] == id));

    // Konfirmasi posting -> status jadi open dan muncul di GET /api/briefs untuk Klien maupun Freelancer
    let mut final_payload = coffee_brief();
    final_payload["brief_id"] = json!(id);
    final_payload["description"] =
        json!("Butuh logo kedai kopi Malang versi 6. Mau lihat beberapa konsep dulu.");
    final_payload["confirm"] = json!(true);
    let published = app
        .send("POST", "/api/briefs", Some(final_payload), Some(&client))
        .await;
    assert_eq!(published.status, 201, "{}", published.body);
    assert_eq!(app.llm.calls(), 5);

    for cookie in [&client, &freelancer] {
        let list_after = app.send("GET", "/api/briefs", None, Some(cookie)).await;
        assert_eq!(list_after.status, 200, "{}", list_after.body);
        assert!(list_after
            .body
            .as_array()
            .unwrap()
            .iter()
            .any(|b| b["id"] == id && b["status"] == "open"));
    }
}
