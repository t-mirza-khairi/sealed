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

    let city = format!("Batu-{}", common::unique_email());
    let mut brief_id = None;
    for i in 1..=6 {
        let mut payload = coffee_brief();
        payload["city"] = json!(city);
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
    assert!(!list_before.body["items"]
        .as_array()
        .unwrap()
        .iter()
        .any(|b| b["id"] == id));

    // Konfirmasi posting -> status jadi open dan muncul di GET /api/briefs untuk Klien maupun Freelancer
    let mut final_payload = coffee_brief();
    final_payload["city"] = json!(city);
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
        let list_after = app
            .send(
                "GET",
                &format!("/api/briefs?city={city}"),
                None,
                Some(cookie),
            )
            .await;
        assert_eq!(list_after.status, 200, "{}", list_after.body);
        assert!(list_after.body["items"]
            .as_array()
            .unwrap()
            .iter()
            .any(|b| b["id"] == id && b["status"] == "open"));
    }
}

#[tokio::test]
async fn board_lists_only_open_briefs_and_filters_by_category_and_city() {
    let app = common::app().await;
    let client = register(&app, "client").await;
    let freelancer = register(&app, "freelancer").await;

    let tag = common::unique_email();

    // 1) Draft (belum confirm) tidak boleh muncul di Papan Freelancer
    app.llm.set(Some(
        include_str!("../fixtures/llm/brief-check/response-missing-items.json").to_owned(),
    ));
    let mut draft_payload = coffee_brief();
    draft_payload["city"] = json!(format!("Malang-{tag}"));
    let draft = app
        .send("POST", "/api/briefs", Some(draft_payload), Some(&client))
        .await;
    assert_eq!(draft.status, 200);
    let draft_id = draft.body["id"].as_i64().unwrap();

    // 2) Tiga Brief open pada kategori & kota berbeda (tag unik agar terisolasi dari test lain)
    let malang_city = format!("Malang-{tag}");
    let surabaya_city = format!("Surabaya-{tag}");
    app.llm.set(Some(
        json!({
            "is_ghostwriting": false,
            "ghostwriting_reason": null,
            "missing_items": []
        })
        .to_string(),
    ));

    let b_logo_malang = app
        .send(
            "POST",
            "/api/briefs",
            Some(json!({
                "category": "graphic_design",
                "title": format!("Logo Kopi {tag}"),
                "description": "Butuh logo kedai kopi lengkap.",
                "budget": 1_500_000,
                "deadline": "2026-12-20",
                "city": malang_city,
            })),
            Some(&client),
        )
        .await;
    assert_eq!(b_logo_malang.status, 201);
    let id_logo_malang = b_logo_malang.body["id"].as_i64().unwrap();

    let b_illus_surabaya = app
        .send(
            "POST",
            "/api/briefs",
            Some(json!({
                "category": "illustration",
                "title": format!("Ilustrasi Kemasan {tag}"),
                "description": "Butuh ilustrasi karakter kemasan kopi.",
                "budget": 2_000_000,
                "deadline": "2026-12-22",
                "city": surabaya_city,
            })),
            Some(&client),
        )
        .await;
    assert_eq!(b_illus_surabaya.status, 201);
    let id_illus_surabaya = b_illus_surabaya.body["id"].as_i64().unwrap();

    // Tanpa filter: Freelancer melihat semua open dan tidak melihat draft
    // Disaring ke tag agar pemeriksaan tidak bergantung pada isi halaman 1 global
    let all = app
        .send("GET", &format!("/api/briefs?city={tag}"), None, Some(&freelancer))
        .await;
    assert_eq!(all.status, 200, "{}", all.body);
    let all_arr = all.body["items"].as_array().unwrap();
    assert!(!all_arr.iter().any(|b| b["id"] == draft_id));
    assert!(all_arr.iter().all(|b| b["status"] == "open"));
    let found_malang = all_arr.iter().find(|b| b["id"] == id_logo_malang).unwrap();
    assert_eq!(found_malang["offer_count"], 0);

    // Filter kategori + kota
    let filtered_gd = app
        .send(
            "GET",
            &format!("/api/briefs?category=graphic_design&city=malang-{tag}"),
            None,
            Some(&freelancer),
        )
        .await;
    assert_eq!(filtered_gd.status, 200);
    let gd_ids: Vec<i64> = filtered_gd.body["items"]
        .as_array()
        .unwrap()
        .iter()
        .map(|b| b["id"].as_i64().unwrap())
        .collect();
    assert_eq!(gd_ids, vec![id_logo_malang]);

    let filtered_illus = app
        .send(
            "GET",
            &format!("/api/briefs?category=illustration&city=surabaya-{tag}"),
            None,
            Some(&freelancer),
        )
        .await;
    assert_eq!(filtered_illus.status, 200);
    let illus_ids: Vec<i64> = filtered_illus.body["items"]
        .as_array()
        .unwrap()
        .iter()
        .map(|b| b["id"].as_i64().unwrap())
        .collect();
    assert_eq!(illus_ids, vec![id_illus_surabaya]);

    let mismatch = app
        .send(
            "GET",
            &format!("/api/briefs?category=illustration&city=malang-{tag}"),
            None,
            Some(&freelancer),
        )
        .await;
    assert_eq!(mismatch.status, 200);
    assert!(mismatch.body["items"].as_array().unwrap().is_empty());
}

#[tokio::test]
async fn freelancer_submits_offer_client_cannot_offer_and_only_owner_sees_offers() {
    let app = common::app().await;
    let client_owner = register(&app, "client").await;
    let client_other = register(&app, "client").await;
    let freelancer_a = register(&app, "freelancer").await;
    let freelancer_b = register(&app, "freelancer").await;
    let freelancer_c = register(&app, "freelancer").await;

    // Draft tidak bisa diakses lewat detail maupun ditawar
    app.llm.set(Some(
        include_str!("../fixtures/llm/brief-check/response-missing-items.json").to_owned(),
    ));
    let draft = app
        .send("POST", "/api/briefs", Some(coffee_brief()), Some(&client_owner))
        .await;
    assert_eq!(draft.status, 200);
    let draft_id = draft.body["id"].as_i64().unwrap();

    assert_eq!(
        app.send("GET", &format!("/api/briefs/{draft_id}"), None, Some(&freelancer_a))
            .await
            .status,
        404
    );

    // Brief open
    app.llm.set(Some(
        json!({
            "is_ghostwriting": false,
            "ghostwriting_reason": null,
            "missing_items": []
        })
        .to_string(),
    ));
    let open = app
        .send("POST", "/api/briefs", Some(coffee_brief()), Some(&client_owner))
        .await;
    assert_eq!(open.status, 201);
    let brief_id = open.body["id"].as_i64().unwrap();

    let valid_offer_a = json!({
        "price": 1_250_000,
        "duration_days": 5,
        "revision_quota": 3,
        "extra_revision_price": 75_000,
        "note": "Siap kerjakan 3 konsep awal logo bergaya hangat.",
        "portfolio_url": "https://portofolio.contoh.id/kopi-senja"
    });

    // Tanpa login -> 401
    assert_eq!(
        app.send("GET", &format!("/api/briefs/{brief_id}"), None, None)
            .await
            .status,
        401
    );
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/briefs/{brief_id}/offers"),
            Some(valid_offer_a.clone()),
            None,
        )
        .await
        .status,
        401
    );

    // Klien tidak bisa menawar Brief
    let client_bid = app
        .send(
            "POST",
            &format!("/api/briefs/{brief_id}/offers"),
            Some(valid_offer_a.clone()),
            Some(&client_owner),
        )
        .await;
    assert_eq!(client_bid.status, 403, "{}", client_bid.body);

    // Draft ditolak 404 saat Freelancer menawar
    let draft_bid = app
        .send(
            "POST",
            &format!("/api/briefs/{draft_id}/offers"),
            Some(valid_offer_a.clone()),
            Some(&freelancer_a),
        )
        .await;
    assert_eq!(draft_bid.status, 404, "{}", draft_bid.body);

    // Input tidak valid ditolak 400
    for bad in [
        json!({
            "price": 0,
            "duration_days": 5,
            "revision_quota": 3,
            "extra_revision_price": 50_000,
            "note": "Catatan",
            "portfolio_url": "https://contoh.id"
        }),
        json!({
            "price": 1_000_000,
            "duration_days": 0,
            "revision_quota": 3,
            "extra_revision_price": 50_000,
            "note": "Catatan",
            "portfolio_url": "https://contoh.id"
        }),
        json!({
            "price": 1_000_000,
            "duration_days": 5,
            "revision_quota": 3,
            "extra_revision_price": 50_000,
            "note": "   ",
            "portfolio_url": "https://contoh.id"
        }),
        json!({
            "price": 1_000_000,
            "duration_days": 5,
            "revision_quota": 3,
            "extra_revision_price": 50_000,
            "note": "Catatan",
            "portfolio_url": "javascript:alert(1)"
        }),
    ] {
        let res = app
            .send(
                "POST",
                &format!("/api/briefs/{brief_id}/offers"),
                Some(bad.clone()),
                Some(&freelancer_a),
            )
            .await;
        assert_eq!(res.status, 400, "seharusnya 400 untuk {bad}: {}", res.body);
    }

    // Freelancer A & B mengajukan Penawaran
    let offer_a = app
        .send(
            "POST",
            &format!("/api/briefs/{brief_id}/offers"),
            Some(valid_offer_a.clone()),
            Some(&freelancer_a),
        )
        .await;
    assert_eq!(offer_a.status, 201, "{}", offer_a.body);
    assert_eq!(offer_a.body["price"], 1_250_000);
    assert_eq!(offer_a.body["duration_days"], 5);
    assert_eq!(offer_a.body["revision_quota"], 3);
    assert_eq!(offer_a.body["extra_revision_price"], 75_000);
    assert_eq!(offer_a.body["portfolio_url"], "https://portofolio.contoh.id/kopi-senja");
    let offer_a_id = offer_a.body["id"].as_i64().unwrap();

    // Duplikat Penawaran oleh Freelancer yang sama -> 409
    let dup = app
        .send(
            "POST",
            &format!("/api/briefs/{brief_id}/offers"),
            Some(valid_offer_a),
            Some(&freelancer_a),
        )
        .await;
    assert_eq!(dup.status, 409, "{}", dup.body);

    let offer_b = app
        .send(
            "POST",
            &format!("/api/briefs/{brief_id}/offers"),
            Some(json!({
                "price": 1_450_000,
                "duration_days": 4,
                "revision_quota": 2,
                "extra_revision_price": 100_000,
                "note": "Termasuk panduan warna singkat.",
                "portfolio_url": "https://portofolio.contoh.id/karya-b.png"
            })),
            Some(&freelancer_b),
        )
        .await;
    assert_eq!(offer_b.status, 201, "{}", offer_b.body);

    // Pemilik Brief melihat semua Penawaran (2 item)
    let owner_detail = app
        .send("GET", &format!("/api/briefs/{brief_id}"), None, Some(&client_owner))
        .await;
    assert_eq!(owner_detail.status, 200, "{}", owner_detail.body);
    assert_eq!(owner_detail.body["is_owner"], true);
    assert_eq!(owner_detail.body["offer_count"], 2);
    assert_eq!(owner_detail.body["offers"].as_array().unwrap().len(), 2);
    assert!(owner_detail.body["my_offer"].is_null());

    // Klien lain tidak melihat Penawaran
    let other_client_detail = app
        .send("GET", &format!("/api/briefs/{brief_id}"), None, Some(&client_other))
        .await;
    assert_eq!(other_client_detail.status, 200, "{}", other_client_detail.body);
    assert_eq!(other_client_detail.body["is_owner"], false);
    assert_eq!(other_client_detail.body["offers"].as_array().unwrap().len(), 0);
    assert!(other_client_detail.body["my_offer"].is_null());

    // Freelancer A hanya melihat Penawarannya sendiri di my_offer, offers kosong
    let fl_a_detail = app
        .send("GET", &format!("/api/briefs/{brief_id}"), None, Some(&freelancer_a))
        .await;
    assert_eq!(fl_a_detail.status, 200, "{}", fl_a_detail.body);
    assert_eq!(fl_a_detail.body["is_owner"], false);
    assert_eq!(fl_a_detail.body["offers"].as_array().unwrap().len(), 0);
    assert_eq!(fl_a_detail.body["my_offer"]["id"], offer_a_id);

    // Freelancer C belum menawar -> offers kosong dan my_offer null
    let fl_c_detail = app
        .send("GET", &format!("/api/briefs/{brief_id}"), None, Some(&freelancer_c))
        .await;
    assert_eq!(fl_c_detail.status, 200);
    assert_eq!(fl_c_detail.body["offers"].as_array().unwrap().len(), 0);
    assert!(fl_c_detail.body["my_offer"].is_null());
}

#[tokio::test]
async fn owner_selects_offer_closes_brief_creates_project_with_filled_contract_and_rejects_new_offers()
{
    let app = common::app().await;
    let client_owner = register(&app, "client").await;
    let client_other = register(&app, "client").await;
    let freelancer_1 = register(&app, "freelancer").await;
    let freelancer_2 = register(&app, "freelancer").await;
    let freelancer_3 = register(&app, "freelancer").await;

    app.llm.set(Some(
        json!({
            "is_ghostwriting": false,
            "ghostwriting_reason": null,
            "missing_items": []
        })
        .to_string(),
    ));

    let brief_res = app
        .send("POST", "/api/briefs", Some(coffee_brief()), Some(&client_owner))
        .await;
    assert_eq!(brief_res.status, 201);
    let brief_id = brief_res.body["id"].as_i64().unwrap();

    // Brief kedua untuk uji offer_id lintas Brief
    let brief2_res = app
        .send("POST", "/api/briefs", Some(coffee_brief()), Some(&client_owner))
        .await;
    assert_eq!(brief2_res.status, 201);
    let brief2_id = brief2_res.body["id"].as_i64().unwrap();

    let offer1 = app
        .send(
            "POST",
            &format!("/api/briefs/{brief_id}/offers"),
            Some(json!({
                "price": 1_350_000,
                "duration_days": 6,
                "revision_quota": 4,
                "extra_revision_price": 75_000,
                "note": "Termasuk 3 sketsa awal dan file vektor siap cetak.",
                "portfolio_url": "https://portofolio.contoh.id/kopi-senja"
            })),
            Some(&freelancer_1),
        )
        .await;
    assert_eq!(offer1.status, 201);
    let offer1_id = offer1.body["id"].as_i64().unwrap();

    let offer2 = app
        .send(
            "POST",
            &format!("/api/briefs/{brief_id}/offers"),
            Some(json!({
                "price": 1_500_000,
                "duration_days": 5,
                "revision_quota": 3,
                "extra_revision_price": 60_000,
                "note": "Eksekusi cepat 5 hari.",
                "portfolio_url": "https://portofolio.contoh.id/cepat"
            })),
            Some(&freelancer_2),
        )
        .await;
    assert_eq!(offer2.status, 201);
    let offer2_id = offer2.body["id"].as_i64().unwrap();

    let offer_other_brief = app
        .send(
            "POST",
            &format!("/api/briefs/{brief2_id}/offers"),
            Some(json!({
                "price": 1_200_000,
                "duration_days": 7,
                "revision_quota": 2,
                "extra_revision_price": 50_000,
                "note": "Penawaran brief lain.",
                "portfolio_url": "https://portofolio.contoh.id/lain"
            })),
            Some(&freelancer_1),
        )
        .await;
    assert_eq!(offer_other_brief.status, 201);
    let offer_other_id = offer_other_brief.body["id"].as_i64().unwrap();

    // Freelancer tidak bisa memilih Penawaran -> 403
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/briefs/{brief_id}/offers/{offer1_id}/select"),
            None,
            Some(&freelancer_1),
        )
        .await
        .status,
        403
    );

    // Klien lain yang bukan pemilik Brief tidak bisa memilih -> 404
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/briefs/{brief_id}/offers/{offer1_id}/select"),
            None,
            Some(&client_other),
        )
        .await
        .status,
        404
    );

    // Offer dari Brief lain ditolak 404
    assert_eq!(
        app.send(
            "POST",
            &format!("/api/briefs/{brief_id}/offers/{offer_other_id}/select"),
            None,
            Some(&client_owner),
        )
        .await
        .status,
        404
    );

    // Pemilik Brief memilih offer1
    let selected = app
        .send(
            "POST",
            &format!("/api/briefs/{brief_id}/offers/{offer1_id}/select"),
            None,
            Some(&client_owner),
        )
        .await;
    assert_eq!(selected.status, 201, "{}", selected.body);
    let project_id = selected.body["project_id"].as_i64().unwrap();
    let client_link = selected.body["client_link"].as_str().unwrap().to_owned();
    assert!(client_link.starts_with("/p/"), "{client_link}");
    assert_eq!(selected.body["brief_id"], brief_id);
    assert_eq!(selected.body["selected_offer_id"], offer1_id);

    let contract = &selected.body["project"]["contract"];
    assert_eq!(contract["status"], "draft");
    assert_eq!(contract["price"], 1_350_000);
    assert_eq!(contract["revision_quota"], 4);
    assert_eq!(contract["extra_revision_price"], 75_000);
    assert_eq!(
        contract["milestones"],
        json!([{ "title": "Konsep", "percent": 50 }, { "title": "Final", "percent": 50 }])
    );
    let deliverable = contract["scope"]["deliverable"].as_str().unwrap();
    assert!(deliverable.contains("Logo untuk kedai Kopi Senja"), "{deliverable}");
    assert!(deliverable.contains("Termasuk 3 sketsa awal"), "{deliverable}");
    assert!(contract["scope"]["deadline"].as_str().unwrap().contains("6 hari"));
    assert!(contract["scope"]["revision_quota"].as_str().unwrap().contains("4 Putaran"));

    // Brief tertutup: hilang dari Papan Freelancer, tampil closed di daftar Klien pemilik
    let fl_board = app.send("GET", "/api/briefs", None, Some(&freelancer_3)).await;
    assert_eq!(fl_board.status, 200);
    assert!(!fl_board.body["items"]
        .as_array()
        .unwrap()
        .iter()
        .any(|b| b["id"] == brief_id));

    let owner_list = app.send("GET", "/api/briefs", None, Some(&client_owner)).await;
    let closed_row = owner_list.body["items"]
        .as_array()
        .unwrap()
        .iter()
        .find(|b| b["id"] == brief_id)
        .unwrap();
    assert_eq!(closed_row["status"], "closed");
    assert_eq!(closed_row["selected_offer_id"], offer1_id);
    assert_eq!(closed_row["project_id"], project_id);

    // Detail Brief untuk pemilik memuat client_link, sedangkan untuk Freelancer tidak memuat client_link
    let owner_detail = app
        .send("GET", &format!("/api/briefs/{brief_id}"), None, Some(&client_owner))
        .await;
    assert_eq!(owner_detail.status, 200);
    assert_eq!(owner_detail.body["status"], "closed");
    assert_eq!(owner_detail.body["client_link"], client_link);

    let fl_detail = app
        .send("GET", &format!("/api/briefs/{brief_id}"), None, Some(&freelancer_3))
        .await;
    assert_eq!(fl_detail.status, 200);
    assert!(fl_detail.body["client_link"].is_null());

    // Brief tertutup menolak Penawaran baru dan pemilihan ulang -> 409
    let closed_bid = app
        .send(
            "POST",
            &format!("/api/briefs/{brief_id}/offers"),
            Some(json!({
                "price": 1_000_000,
                "duration_days": 5,
                "revision_quota": 3,
                "extra_revision_price": 50_000,
                "note": "Terlambat menawar.",
                "portfolio_url": "https://portofolio.contoh.id/telat"
            })),
            Some(&freelancer_3),
        )
        .await;
    assert_eq!(closed_bid.status, 409, "{}", closed_bid.body);

    let reselect = app
        .send(
            "POST",
            &format!("/api/briefs/{brief_id}/offers/{offer2_id}/select"),
            None,
            Some(&client_owner),
        )
        .await;
    assert_eq!(reselect.status, 409, "{}", reselect.body);

    // Proyek mengikuti alur Kontrak yang sudah ada: draft -> sent -> approved via /p/{token}
    let token = client_link.strip_prefix("/p/").unwrap();
    assert_eq!(
        app.send("GET", &format!("/api/p/{token}"), None, None).await.status,
        409
    );

    let fl_project = app
        .send(
            "GET",
            &format!("/api/projects/{project_id}"),
            None,
            Some(&freelancer_1),
        )
        .await;
    assert_eq!(fl_project.status, 200, "{}", fl_project.body);

    let sent = app
        .send(
            "POST",
            &format!("/api/projects/{project_id}/contract/send"),
            None,
            Some(&freelancer_1),
        )
        .await;
    assert_eq!(sent.status, 200, "{}", sent.body);
    assert_eq!(sent.body["contract"]["status"], "sent");

    let client_view = app.send("GET", &format!("/api/p/{token}"), None, None).await;
    assert_eq!(client_view.status, 200, "{}", client_view.body);

    let approved = app
        .send(
            "POST",
            &format!("/api/p/{token}/contract/approve"),
            Some(json!({ "name": "Rina Kopi Senja" })),
            None,
        )
        .await;
    assert_eq!(approved.status, 200, "{}", approved.body);
    assert_eq!(approved.body["contract"]["status"], "approved");
}

#[tokio::test]
async fn board_is_paginated_twelve_per_page_with_total_after_filters() {
    let app = common::app().await;
    let client = register(&app, "client").await;
    let other_client = register(&app, "client").await;
    let freelancer = register(&app, "freelancer").await;
    app.llm.set(Some(
        json!({ "is_ghostwriting": false, "ghostwriting_reason": null, "missing_items": [] })
            .to_string(),
    ));

    // Kota unik agar total terisolasi dari Brief tes lain
    let city = format!("Kediri-{}", common::unique_email());
    let mut ids = Vec::new();
    for i in 1..=13 {
        let mut payload = coffee_brief();
        payload["city"] = json!(city);
        payload["title"] = json!(format!("Logo kedai nomor {i}"));
        if i == 13 {
            payload["category"] = json!("illustration");
        }
        let res = app
            .send("POST", "/api/briefs", Some(payload), Some(&client))
            .await;
        assert_eq!(res.status, 201, "{}", res.body);
        ids.push(res.body["id"].as_i64().unwrap());
    }
    // Brief milik Klien lain pada kota yang sama
    let mut other = coffee_brief();
    other["city"] = json!(city);
    let other_res = app
        .send("POST", "/api/briefs", Some(other), Some(&other_client))
        .await;
    assert_eq!(other_res.status, 201);
    let other_id = other_res.body["id"].as_i64().unwrap();

    let page_ids = |body: &serde_json::Value| -> Vec<i64> {
        body["items"]
            .as_array()
            .unwrap()
            .iter()
            .map(|b| b["id"].as_i64().unwrap())
            .collect()
    };

    // Klien: hanya Brief miliknya, terbaru dulu, 12 per halaman
    let p1 = app
        .send(
            "GET",
            &format!("/api/briefs?city={city}"),
            None,
            Some(&client),
        )
        .await;
    assert_eq!(p1.status, 200, "{}", p1.body);
    assert_eq!(p1.body["total"], 13);
    assert_eq!(p1.body["page"], 1);
    assert_eq!(p1.body["per_page"], 12);
    let newest_first: Vec<i64> = ids.iter().rev().copied().collect();
    assert_eq!(page_ids(&p1.body), newest_first[..12].to_vec());

    let p2 = app
        .send(
            "GET",
            &format!("/api/briefs?city={city}&page=2"),
            None,
            Some(&client),
        )
        .await;
    assert_eq!(p2.status, 200);
    assert_eq!(p2.body["page"], 2);
    assert_eq!(p2.body["total"], 13);
    assert_eq!(page_ids(&p2.body), vec![ids[0]]);

    // Halaman di luar jangkauan: kosong, total tetap
    let p9 = app
        .send(
            "GET",
            &format!("/api/briefs?city={city}&page=9"),
            None,
            Some(&client),
        )
        .await;
    assert_eq!(p9.status, 200);
    assert_eq!(p9.body["total"], 13);
    assert!(page_ids(&p9.body).is_empty());

    // Freelancer: semua Brief open di kota itu, termasuk milik Klien lain
    let fl = app
        .send(
            "GET",
            &format!("/api/briefs?city={city}&page=2"),
            None,
            Some(&freelancer),
        )
        .await;
    assert_eq!(fl.status, 200);
    assert_eq!(fl.body["total"], 14);
    assert_eq!(page_ids(&fl.body), vec![ids[1], ids[0]]);
    let fl1 = app
        .send(
            "GET",
            &format!("/api/briefs?city={city}"),
            None,
            Some(&freelancer),
        )
        .await;
    assert_eq!(page_ids(&fl1.body)[0], other_id);

    // Filter kategori digabung page: total mengikuti filter
    let illus = app
        .send(
            "GET",
            &format!("/api/briefs?city={city}&category=illustration&page=1"),
            None,
            Some(&freelancer),
        )
        .await;
    assert_eq!(illus.body["total"], 1);
    assert_eq!(page_ids(&illus.body), vec![ids[12]]);

    // page tidak valid -> 400 dengan format error biasa
    for bad in ["0", "abc", "-1", "1.5"] {
        let res = app
            .send(
                "GET",
                &format!("/api/briefs?page={bad}"),
                None,
                Some(&freelancer),
            )
            .await;
        assert_eq!(res.status, 400, "page={bad}: {}", res.body);
        assert!(res.body["message"].is_string(), "page={bad}: {}", res.body);
    }
}

fn no_missing_items() -> String {
    json!({ "is_ghostwriting": false, "ghostwriting_reason": null, "missing_items": [] }).to_string()
}

async fn open_brief(app: &TestApp, client: &str) -> i64 {
    app.llm.set(Some(no_missing_items()));
    let res = app
        .send("POST", "/api/briefs", Some(coffee_brief()), Some(client))
        .await;
    assert_eq!(res.status, 201, "{}", res.body);
    res.body["id"].as_i64().unwrap()
}

async fn offer(app: &TestApp, brief_id: i64, freelancer: &str) -> common::TestResponse {
    app.send(
        "POST",
        &format!("/api/briefs/{brief_id}/offers"),
        Some(json!({
            "price": 1_250_000,
            "duration_days": 5,
            "revision_quota": 3,
            "extra_revision_price": 75_000,
            "note": "Siap kerjakan 3 konsep awal.",
            "portfolio_url": "https://portofolio.contoh.id/kopi-senja"
        })),
        Some(freelancer),
    )
    .await
}

#[tokio::test]
async fn owner_soft_deletes_open_brief_which_then_disappears_everywhere() {
    let app = common::app().await;
    let owner = register(&app, "client").await;
    let other = register(&app, "client").await;
    let freelancer = register(&app, "freelancer").await;
    let brief_id = open_brief(&app, &owner).await;
    let offer_id = offer(&app, brief_id, &freelancer).await.body["id"]
        .as_i64()
        .unwrap();
    let uri = format!("/api/briefs/{brief_id}");

    assert_eq!(app.send("DELETE", &uri, None, Some(&freelancer)).await.status, 403);
    assert_eq!(app.send("DELETE", &uri, None, Some(&other)).await.status, 404);
    let deleted = app.send("DELETE", &uri, None, Some(&owner)).await;
    assert_eq!(deleted.status, 204, "{}", deleted.body);

    assert_eq!(app.send("GET", &uri, None, Some(&owner)).await.status, 404);
    assert_eq!(app.send("GET", &uri, None, Some(&freelancer)).await.status, 404);
    for who in [&owner, &freelancer] {
        let list = app.send("GET", "/api/briefs", None, Some(who)).await;
        assert!(
            list.body["items"]
                .as_array()
                .unwrap()
                .iter()
                .all(|b| b["id"] != brief_id),
            "Brief terhapus masih muncul di daftar"
        );
    }
    let late_freelancer = register(&app, "freelancer").await;
    assert_eq!(offer(&app, brief_id, &late_freelancer).await.status, 404);
    let select = app
        .send(
            "POST",
            &format!("{uri}/offers/{offer_id}/select"),
            None,
            Some(&owner),
        )
        .await;
    assert_eq!(select.status, 404);
    assert_eq!(app.send("DELETE", &uri, None, Some(&owner)).await.status, 404);

    // Soft delete: baris Brief dan Penawarannya tetap tersimpan.
    let kept: (bool, i64) = sqlx::query_as(
        "SELECT deleted_at IS NOT NULL, (SELECT count(*) FROM offers WHERE brief_id = $1)
         FROM briefs WHERE id = $1",
    )
    .bind(brief_id)
    .fetch_one(&app.state.db)
    .await
    .unwrap();
    assert_eq!(kept, (true, 1));
}

#[tokio::test]
async fn draft_and_closed_briefs_cannot_be_edited_or_deleted() {
    let app = common::app().await;
    let owner = register(&app, "client").await;
    let freelancer = register(&app, "freelancer").await;

    app.llm.set(Some(
        include_str!("../fixtures/llm/brief-check/response-missing-items.json").to_owned(),
    ));
    let draft = app
        .send("POST", "/api/briefs", Some(coffee_brief()), Some(&owner))
        .await;
    assert_eq!(draft.status, 200);
    let draft_id = draft.body["id"].as_i64().unwrap();
    for method in ["DELETE", "PATCH"] {
        let res = app
            .send(method, &format!("/api/briefs/{draft_id}"), Some(coffee_brief()), Some(&owner))
            .await;
        assert_eq!(res.status, 409, "{method} draft: {}", res.body);
    }

    let brief_id = open_brief(&app, &owner).await;
    let offer_id = offer(&app, brief_id, &freelancer).await.body["id"]
        .as_i64()
        .unwrap();
    let select = app
        .send(
            "POST",
            &format!("/api/briefs/{brief_id}/offers/{offer_id}/select"),
            None,
            Some(&owner),
        )
        .await;
    assert_eq!(select.status, 201, "{}", select.body);
    for method in ["DELETE", "PATCH"] {
        let res = app
            .send(method, &format!("/api/briefs/{brief_id}"), Some(coffee_brief()), Some(&owner))
            .await;
        assert_eq!(res.status, 409, "{method} closed: {}", res.body);
    }
}

fn edited(title: &str, description: &str) -> serde_json::Value {
    let mut body = coffee_brief();
    body["title"] = json!(title);
    body["description"] = json!(description);
    body
}

#[tokio::test]
async fn owner_edits_open_brief_which_stays_open_and_keeps_offers() {
    let app = common::app().await;
    let owner = register(&app, "client").await;
    let other = register(&app, "client").await;
    let freelancer = register(&app, "freelancer").await;
    let brief_id = open_brief(&app, &owner).await;
    assert_eq!(offer(&app, brief_id, &freelancer).await.status, 201);
    let uri = format!("/api/briefs/{brief_id}");
    let body = edited("Logo baru Kopi Senja", "Logo kedai kopi dengan unsur biji kopi, format PNG dan SVG.");

    assert_eq!(app.send("PATCH", &uri, Some(body.clone()), Some(&freelancer)).await.status, 403);
    assert_eq!(app.send("PATCH", &uri, Some(body.clone()), Some(&other)).await.status, 404);
    let joki = edited("Proyek cepat", "Tolong buatkan makalah ekonomi");
    assert_eq!(app.send("PATCH", &uri, Some(joki), Some(&other)).await.status, 404);

    app.llm.set(Some(
        json!({ "is_ghostwriting": false, "ghostwriting_reason": null, "missing_items": ["usage_rights"] })
            .to_string(),
    ));
    let res = app.send("PATCH", &uri, Some(body), Some(&owner)).await;
    assert_eq!(res.status, 200, "{}", res.body);
    assert_eq!(res.body["status"], "open");
    assert_eq!(res.body["title"], "Logo baru Kopi Senja");
    assert_eq!(res.body["missing_items"], json!(["usage_rights"]));

    let detail = app.send("GET", &uri, None, Some(&owner)).await;
    assert_eq!(detail.body["title"], "Logo baru Kopi Senja");
    assert_eq!(detail.body["status"], "open");
    assert_eq!(detail.body["offer_count"], 1);

    app.send("DELETE", &uri, None, Some(&owner)).await;
    let gone = app.send("PATCH", &uri, Some(coffee_brief()), Some(&owner)).await;
    assert_eq!(gone.status, 404);
}

#[tokio::test]
async fn edited_brief_is_checked_again_and_rejected_edits_change_nothing() {
    let app = common::app().await;
    let owner = register(&app, "client").await;
    let brief_id = open_brief(&app, &owner).await;
    let uri = format!("/api/briefs/{brief_id}");
    let title_now = || async {
        app.send("GET", &uri, None, Some(&owner)).await.body["title"].clone()
    };

    // Kata joki ditolak tanpa AI.
    let calls = app.llm.calls();
    let res = app
        .send("PATCH", &uri, Some(edited("Proyek cepat", "Tolong buatkan makalah ekonomi")), Some(&owner))
        .await;
    assert_eq!(res.status, 400, "{}", res.body);
    assert_eq!(app.llm.calls(), calls);
    assert_eq!(title_now().await, "Logo untuk kedai Kopi Senja");

    // Joki menurut AI ditolak dengan alasan dari AI.
    app.llm.set(Some(
        include_str!("../fixtures/llm/brief-check/response-ghostwriting.json").to_owned(),
    ));
    let res = app
        .send("PATCH", &uri, Some(edited("Desain slide", "Slide presentasi kelompok")), Some(&owner))
        .await;
    assert_eq!(res.status, 400, "{}", res.body);
    assert!(!res.body["message"].as_str().unwrap_or_default().is_empty());
    assert_eq!(title_now().await, "Logo untuk kedai Kopi Senja");

    // AI gagal: jalur cadangan, ubah tetap tersimpan.
    app.llm.set(None);
    let res = app
        .send("PATCH", &uri, Some(edited("Logo versi 2", "Logo kopi hangat")), Some(&owner))
        .await;
    assert_eq!(res.status, 200, "{}", res.body);
    assert_eq!(res.body["fallback"], true);

    // Batas 5 panggilan AI dihitung bersama posting: posting (1) + 2 ubah di atas = 3.
    app.llm.set(Some(no_missing_items()));
    for n in 3..5 {
        let res = app
            .send("PATCH", &uri, Some(edited(&format!("Logo versi {n}"), "Logo kopi hangat")), Some(&owner))
            .await;
        assert_eq!(res.body["fallback"], false, "{}", res.body);
    }
    let calls = app.llm.calls();
    let res = app
        .send("PATCH", &uri, Some(edited("Logo versi 5", "Logo kopi hangat")), Some(&owner))
        .await;
    assert_eq!(res.status, 200, "{}", res.body);
    assert_eq!(res.body["fallback"], true);
    assert_eq!(app.llm.calls(), calls);
    assert_eq!(title_now().await, "Logo versi 5");
}
