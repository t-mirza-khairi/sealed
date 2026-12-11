mod common;

use sealed_api::auth::google::GoogleUserInfo;
use serde_json::json;

#[tokio::test]
async fn register_sets_session_cookie_that_opens_me() {
    let app = common::app().await;
    let email = common::unique_email();
    let res = app
        .send(
            "POST",
            "/api/auth/register",
            Some(json!({
                "full_name": "  Raka Pratama  ",
                "email": email,
                "phone": "  0812 3456 7890  ",
                "password": "secret-123",
                "password_confirmation": "secret-123",
                "role": "freelancer"
            })),
            None,
        )
        .await;
    assert_eq!(res.status, 201);
    assert_eq!(res.body["full_name"], "Raka Pratama");
    assert_eq!(res.body["phone"], "0812 3456 7890");
    assert_eq!(res.body["email"], email);
    assert_eq!(res.body["role"], "freelancer");
    let sc = res.set_cookie.clone().unwrap();
    assert!(sc.starts_with("session="), "{sc}");
    for attr in ["HttpOnly", "Secure", "SameSite=Lax", "Path=/"] {
        assert!(sc.contains(attr), "{attr} tidak ada di {sc}");
    }

    let me = app
        .send("GET", "/api/auth/me", None, Some(&res.cookie()))
        .await;
    assert_eq!(me.status, 200);
    assert_eq!(me.body["full_name"], "Raka Pratama");
    assert_eq!(me.body["phone"], "0812 3456 7890");
    assert_eq!(me.body["email"], email);
    assert_eq!(me.body["role"], "freelancer");
}

#[tokio::test]
async fn register_without_role_creates_account_without_role() {
    let app = common::app().await;
    let res = register_without_role(&app).await;
    assert_eq!(res.status, 201, "{}", res.body);
    assert!(res.body["role"].is_null(), "{}", res.body);
    let me = app
        .send("GET", "/api/auth/me", None, Some(&res.cookie()))
        .await;
    assert_eq!(me.status, 200);
    assert!(me.body["role"].is_null(), "{}", me.body);
}

#[tokio::test]
async fn role_can_be_chosen_once() {
    let app = common::app().await;
    let no_session = app
        .send(
            "POST",
            "/api/auth/role",
            Some(json!({ "role": "client" })),
            None,
        )
        .await;
    assert_eq!(no_session.status, 401);

    let cookie = register_without_role(&app).await.cookie();
    for bad in [json!({ "role": "admin" }), json!({ "role": "" }), json!({})] {
        let res = app
            .send("POST", "/api/auth/role", Some(bad.clone()), Some(&cookie))
            .await;
        assert_eq!(res.status, 400, "{bad}");
    }

    let chosen = app
        .send(
            "POST",
            "/api/auth/role",
            Some(json!({ "role": "client" })),
            Some(&cookie),
        )
        .await;
    assert_eq!(chosen.status, 200, "{}", chosen.body);
    assert_eq!(chosen.body["role"], "client");
    assert_eq!(chosen.body["full_name"], "Raka Pratama");

    let again = app
        .send(
            "POST",
            "/api/auth/role",
            Some(json!({ "role": "freelancer" })),
            Some(&cookie),
        )
        .await;
    assert_eq!(again.status, 409);
    assert_eq!(again.body["message"], "Peran sudah dipilih.");

    let me = app.send("GET", "/api/auth/me", None, Some(&cookie)).await;
    assert_eq!(me.body["role"], "client");
}

#[tokio::test]
async fn account_without_role_cannot_post_brief_or_offer() {
    let app = common::app().await;
    let brief = json!({
        "category": "graphic_design",
        "title": "Logo untuk kedai Kopi Senja",
        "description": "Butuh logo baru untuk kedai kopi kecil di Malang. Nuansa hangat, ada unsur biji kopi.",
        "budget": 1_500_000,
        "deadline": "2026-12-20",
        "city": "Malang",
    });
    app.llm.set(Some(
        json!({ "is_ghostwriting": false, "ghostwriting_reason": null, "missing_items": [] })
            .to_string(),
    ));
    let client = register(&app, &common::unique_email()).await.cookie();
    let open = app
        .send("POST", "/api/briefs", Some(brief.clone()), Some(&client))
        .await;
    assert_eq!(open.status, 201, "{}", open.body);
    let brief_id = open.body["id"].as_i64().unwrap();

    let no_role = register_without_role(&app).await.cookie();
    let post = app
        .send("POST", "/api/briefs", Some(brief), Some(&no_role))
        .await;
    assert_eq!(post.status, 403, "{}", post.body);
    let offer = app
        .send(
            "POST",
            &format!("/api/briefs/{brief_id}/offers"),
            Some(json!({
                "price": 1_250_000,
                "duration_days": 5,
                "revision_quota": 3,
                "extra_revision_price": 75_000,
                "note": "Siap kerjakan 3 konsep awal logo.",
                "portfolio_url": "https://portofolio.contoh.id/kopi-senja"
            })),
            Some(&no_role),
        )
        .await;
    assert_eq!(offer.status, 403, "{}", offer.body);
}

async fn register_without_role(app: &common::TestApp) -> common::TestResponse {
    app.send(
        "POST",
        "/api/auth/register",
        Some(json!({
            "full_name": "Raka Pratama",
            "email": common::unique_email(),
            "phone": "081234567890",
            "password": "secret-123",
            "password_confirmation": "secret-123"
        })),
        None,
    )
    .await
}

async fn register(app: &common::TestApp, email: &str) -> common::TestResponse {
    app.send(
        "POST",
        "/api/auth/register",
        Some(json!({
            "full_name": "Klien Contoh",
            "email": email,
            "phone": "081234567890",
            "password": "secret-123",
            "password_confirmation": "secret-123",
            "role": "client"
        })),
        None,
    )
    .await
}

#[tokio::test]
async fn duplicate_email_rejected_case_insensitively() {
    let app = common::app().await;
    let email = common::unique_email();
    assert_eq!(register(&app, &email).await.status, 201);
    let res = register(&app, &email.to_uppercase()).await;
    assert_eq!(res.status, 409);
    assert!(res.set_cookie.is_none());
}

#[tokio::test]
async fn password_stored_as_argon2_hash() {
    let app = common::app().await;
    let email = common::unique_email();
    register(&app, &email).await;
    // Hash tidak terlihat dari API, jadi diperiksa langsung di tabel.
    let hash: String = sqlx::query_scalar!(
        "SELECT password_hash FROM users WHERE email = $1",
        &email,
    )
    .fetch_one(&app.state.db)
    .await
    .unwrap();
    assert!(hash.starts_with("$argon2id$"), "{hash}");
    assert!(!hash.contains("secret-123"));
}

#[tokio::test]
async fn login_with_correct_password_creates_new_session() {
    let app = common::app().await;
    let email = common::unique_email();
    register(&app, &email).await;
    let res = app
        .send(
            "POST",
            "/api/auth/login",
            Some(json!({ "email": email, "password": "secret-123" })),
            None,
        )
        .await;
    assert_eq!(res.status, 200);
    assert_eq!(res.body["full_name"], "Klien Contoh");
    assert_eq!(res.body["phone"], "081234567890");
    assert_eq!(res.body["role"], "client");
    let me = app
        .send("GET", "/api/auth/me", None, Some(&res.cookie()))
        .await;
    assert_eq!(me.body["full_name"], "Klien Contoh");
    assert_eq!(me.body["phone"], "081234567890");
    assert_eq!(me.body["email"], email);
}

#[tokio::test]
async fn login_with_wrong_password_or_unknown_email_rejected() {
    let app = common::app().await;
    let email = common::unique_email();
    register(&app, &email).await;
    for (email, password) in [
        (email.as_str(), "wrong-password"),
        ("unknown@example.test", "secret-123"),
    ] {
        let res = app
            .send(
                "POST",
                "/api/auth/login",
                Some(json!({ "email": email, "password": password })),
                None,
            )
            .await;
        assert_eq!(res.status, 401, "{email}");
        assert!(res.set_cookie.is_none());
    }
}

#[tokio::test]
async fn session_invalid_after_logout() {
    let app = common::app().await;
    let cookie = register(&app, &common::unique_email()).await.cookie();
    let res = app
        .send("POST", "/api/auth/logout", None, Some(&cookie))
        .await;
    assert_eq!(res.status, 204);
    assert!(res.set_cookie.unwrap().contains("Max-Age=0"));
    let me = app.send("GET", "/api/auth/me", None, Some(&cookie)).await;
    assert_eq!(me.status, 401);
}

#[tokio::test]
async fn expired_session_rejected() {
    let app = common::app().await;
    let email = common::unique_email();
    let cookie = register(&app, &email).await.cookie();
    let me = app.send("GET", "/api/auth/me", None, Some(&cookie)).await;
    assert_eq!(me.status, 200);
    // Waktu tidak bisa dimajukan lewat API, jadi kedaluwarsa dimundurkan langsung di tabel.
    sqlx::query!(
        "UPDATE sessions SET expires_at = now() - interval '1 second'
         WHERE user_id = (SELECT id FROM users WHERE email = $1)",
        &email,
    )
    .execute(&app.state.db)
    .await
    .unwrap();
    let me = app.send("GET", "/api/auth/me", None, Some(&cookie)).await;
    assert_eq!(me.status, 401);
    assert!(me.body["message"].is_string(), "{}", me.body);
}

#[tokio::test]
async fn protected_route_rejects_missing_or_forged_session() {
    let app = common::app().await;
    for cookie in [None, Some("session=forged"), Some("other=1")] {
        let res = app.send("GET", "/api/auth/me", None, cookie).await;
        assert_eq!(res.status, 401, "{cookie:?}");
    }
}

#[tokio::test]
async fn register_rejects_invalid_input() {
    let app = common::app().await;
    let long_name = "a".repeat(121);
    let long_phone = "1".repeat(31);
    for body in [
        json!({ "full_name": "A", "email": common::unique_email(), "phone": "081234567890", "password": "secret-123", "password_confirmation": "secret-123", "role": "client" }),
        json!({ "full_name": "   ", "email": common::unique_email(), "phone": "081234567890", "password": "secret-123", "password_confirmation": "secret-123", "role": "client" }),
        json!({ "full_name": long_name, "email": common::unique_email(), "phone": "081234567890", "password": "secret-123", "password_confirmation": "secret-123", "role": "client" }),
        json!({ "full_name": "Raka Pratama", "email": "not-an-email", "phone": "081234567890", "password": "secret-123", "password_confirmation": "secret-123", "role": "client" }),
        json!({ "full_name": "Raka Pratama", "email": common::unique_email(), "phone": "12345", "password": "secret-123", "password_confirmation": "secret-123", "role": "client" }),
        json!({ "full_name": "Raka Pratama", "email": common::unique_email(), "phone": "abc-def-ghi", "password": "secret-123", "password_confirmation": "secret-123", "role": "client" }),
        json!({ "full_name": "Raka Pratama", "email": common::unique_email(), "phone": long_phone, "password": "secret-123", "password_confirmation": "secret-123", "role": "client" }),
        json!({ "full_name": "Raka Pratama", "email": common::unique_email(), "phone": "081234567890", "password": "short", "password_confirmation": "short", "role": "client" }),
        json!({ "full_name": "Raka Pratama", "email": common::unique_email(), "phone": "081234567890", "password": "secret-123", "password_confirmation": "different-123", "role": "client" }),
        json!({ "full_name": "Raka Pratama", "email": common::unique_email(), "phone": "081234567890", "password": "secret-123", "password_confirmation": "", "role": "client" }),
        json!({ "full_name": "Raka Pratama", "email": common::unique_email(), "phone": "081234567890", "password": "secret-123", "password_confirmation": "secret-123", "role": "admin" }),
    ] {
        let res = app
            .send("POST", "/api/auth/register", Some(body.clone()), None)
            .await;
        assert_eq!(res.status, 400, "{body}");
    }
}

#[tokio::test]
async fn google_start_redirects_with_error_when_not_configured() {
    let mut app = common::app().await;
    app.state.google_oauth = None;

    for (uri, expected_location) in [
        ("/api/auth/google", "/login?error=google_not_configured"),
        (
            "/api/auth/google?mode=register",
            "/register?error=google_not_configured",
        ),
        (
            "/api/auth/google?mode=invalid",
            "/login?error=google_not_configured",
        ),
    ] {
        let res = app.send("GET", uri, None, None).await;
        assert_eq!(res.status, 303, "{uri}");
        assert_eq!(res.location.as_deref(), Some(expected_location), "{uri}");
    }
}

#[tokio::test]
async fn google_start_redirects_to_google_with_pkce_and_state_cookie() {
    let app = common::app().await;
    let res = app
        .send_with_headers(
            "GET",
            "/api/auth/google?mode=register",
            None,
            None,
            &[
                ("x-forwarded-proto", "https"),
                ("x-forwarded-host", "sealed.my.id"),
            ],
        )
        .await;
    assert_eq!(res.status, 303);

    let location = res.location.as_deref().expect("header Location harus ada");
    let url = reqwest::Url::parse(location).expect("Location harus URL valid");
    assert_eq!(url.origin().ascii_serialization(), "https://accounts.google.com");
    assert_eq!(url.path(), "/o/oauth2/v2/auth");

    let params: std::collections::HashMap<String, String> = url.query_pairs().into_owned().collect();
    assert_eq!(params.get("response_type").map(String::as_str), Some("code"));
    assert_eq!(
        params.get("code_challenge_method").map(String::as_str),
        Some("S256")
    );
    assert_eq!(
        params.get("redirect_uri").map(String::as_str),
        Some("https://sealed.my.id/auth/callback/google")
    );
    let state = params.get("state").expect("state wajib ada");
    let challenge = params
        .get("code_challenge")
        .expect("code_challenge wajib ada");
    assert_eq!(state.len(), 43);
    assert_eq!(challenge.len(), 43);

    let sc = res.set_cookie.as_deref().expect("cookie oauth_state harus dipasang");
    assert!(sc.starts_with(&format!("oauth_state={state};")), "{sc}");
    for attr in ["Path=/", "HttpOnly", "Secure", "SameSite=Lax"] {
        assert!(sc.contains(attr), "{attr} tidak ada di {sc}");
    }
}

async fn start_google(app: &common::TestApp, mode: &str) -> (String, String) {
    let res = app
        .send(
            "GET",
            &format!("/api/auth/google?mode={mode}"),
            None,
            None,
        )
        .await;
    assert_eq!(res.status, 303);
    let url = reqwest::Url::parse(res.location.as_deref().unwrap()).unwrap();
    let state = url
        .query_pairs()
        .find(|(k, _)| k == "state")
        .map(|(_, v)| v.into_owned())
        .unwrap();
    (state, res.cookie())
}

#[tokio::test]
async fn google_callback_cancellation_redirects_to_origin_mode_and_clears_state_cookie() {
    let app = common::app().await;
    let (state, oauth_cookie) = start_google(&app, "register").await;

    let res = app
        .send(
            "GET",
            &format!("/api/auth/google/callback?error=access_denied&state={state}"),
            None,
            Some(&oauth_cookie),
        )
        .await;
    assert_eq!(res.status, 303);
    assert_eq!(
        res.location.as_deref(),
        Some("/register?error=google_cancelled")
    );
    assert!(res.cookie_named("session").is_none());
    let cleared = res
        .set_cookies
        .iter()
        .find(|sc| sc.starts_with("oauth_state="))
        .expect("oauth_state harus dihapus");
    assert!(cleared.contains("Max-Age=0"), "{cleared}");
    assert_eq!(app.google_oauth.calls(), 0);
}

#[tokio::test]
async fn google_callback_creates_new_user_sets_session_and_rejects_password_login() {
    let app = common::app().await;
    let email = common::unique_email();
    let sub = format!("google-sub-{email}");
    app.google_oauth.set_user(Some(GoogleUserInfo {
        sub: sub.clone(),
        email: email.to_uppercase(),
        email_verified: true,
        name: "Sari Wijaya".into(),
    }));

    let start_res = app
        .send_with_headers(
            "GET",
            "/api/auth/google",
            None,
            None,
            &[("host", "localhost:3000")],
        )
        .await;
    let start_url = reqwest::Url::parse(start_res.location.as_deref().unwrap()).unwrap();
    let state = start_url
        .query_pairs()
        .find(|(k, _)| k == "state")
        .map(|(_, v)| v.into_owned())
        .unwrap();
    let challenge = start_url
        .query_pairs()
        .find(|(k, _)| k == "code_challenge")
        .map(|(_, v)| v.into_owned())
        .unwrap();
    let oauth_cookie = start_res.cookie();

    let cb = app
        .send(
            "GET",
            &format!("/api/auth/google/callback?code=auth-code-1&state={state}"),
            None,
            Some(&oauth_cookie),
        )
        .await;
    assert_eq!(cb.status, 303);
    assert_eq!(cb.location.as_deref(), Some("/dashboard"));

    let (got_code, got_verifier, got_redirect) = app.google_oauth.last_exchange().unwrap();
    assert_eq!(got_code, "auth-code-1");
    assert_eq!(got_redirect, "http://localhost:3000/auth/callback/google");
    assert_eq!(sealed_api::auth::google::pkce_challenge(&got_verifier), challenge);

    let session_cookie = cb.cookie_named("session").expect("cookie session harus ada");
    let me = app
        .send("GET", "/api/auth/me", None, Some(&session_cookie))
        .await;
    assert_eq!(me.status, 200);
    assert_eq!(me.body["full_name"], "Sari Wijaya");
    assert_eq!(me.body["email"], email);
    assert_eq!(me.body["phone"], "");
    assert!(me.body["role"].is_null(), "{}", me.body);

    // Akun Google tanpa password tidak boleh bisa masuk via email+password (termasuk string kosong).
    for pw in ["", "anything-123"] {
        let login = app
            .send(
                "POST",
                "/api/auth/login",
                Some(json!({ "email": email, "password": pw })),
                None,
            )
            .await;
        assert_eq!(login.status, 401);
    }
}

#[tokio::test]
async fn google_callback_links_existing_verified_email_user_and_reuses_google_sub() {
    let app = common::app().await;
    let email = common::unique_email();
    assert_eq!(register(&app, &email).await.status, 201);

    let sub = format!("sub-{email}");
    app.google_oauth.set_user(Some(GoogleUserInfo {
        sub: sub.clone(),
        email: email.clone(),
        email_verified: true,
        name: "Nama Google".into(),
    }));

    let (state, oauth_cookie) = start_google(&app, "login").await;
    let cb = app
        .send(
            "GET",
            &format!("/api/auth/google/callback?code=c1&state={state}"),
            None,
            Some(&oauth_cookie),
        )
        .await;
    assert_eq!(cb.status, 303);
    assert_eq!(cb.location.as_deref(), Some("/dashboard"));

    let me = app
        .send(
            "GET",
            "/api/auth/me",
            None,
            Some(&cb.cookie_named("session").unwrap()),
        )
        .await;
    assert_eq!(me.status, 200);
    assert_eq!(me.body["full_name"], "Klien Contoh");
    assert_eq!(me.body["phone"], "081234567890");
    assert_eq!(me.body["role"], "client");

    // Login dengan password tetap berfungsi setelah ditautkan ke Google.
    let pw_login = app
        .send(
            "POST",
            "/api/auth/login",
            Some(json!({ "email": email, "password": "secret-123" })),
            None,
        )
        .await;
    assert_eq!(pw_login.status, 200);

    // Login ulang lewat Google dengan `sub` yang sama tetap menemukan akun yang sama walau email Google berubah.
    app.google_oauth.set_user(Some(GoogleUserInfo {
        sub,
        email: common::unique_email(),
        email_verified: true,
        name: "Nama Google".into(),
    }));
    let (state2, oauth_cookie2) = start_google(&app, "login").await;
    let cb2 = app
        .send(
            "GET",
            &format!("/api/auth/google/callback?code=c2&state={state2}"),
            None,
            Some(&oauth_cookie2),
        )
        .await;
    assert_eq!(cb2.status, 303);
    let me2 = app
        .send(
            "GET",
            "/api/auth/me",
            None,
            Some(&cb2.cookie_named("session").unwrap()),
        )
        .await;
    assert_eq!(me2.body["email"], email);
}

#[tokio::test]
async fn google_callback_rejects_invalid_state_unverified_email_and_exchange_failure() {
    let app = common::app().await;
    let email = common::unique_email();
    app.google_oauth.set_user(Some(GoogleUserInfo {
        sub: format!("sub-{email}"),
        email: email.clone(),
        email_verified: true,
        name: "Sari".into(),
    }));

    // 1. Cookie oauth_state hilang atau tidak cocok -> ditolak tanpa memanggil exchange_code.
    let (state1, cookie1) = start_google(&app, "login").await;
    for bad_cookie in [None, Some("oauth_state=different")] {
        let res = app
            .send(
                "GET",
                &format!("/api/auth/google/callback?code=c&state={state1}"),
                None,
                bad_cookie,
            )
            .await;
        assert_eq!(res.status, 303);
        assert_eq!(res.location.as_deref(), Some("/login?error=google_failed"));
        assert!(res.cookie_named("session").is_none());
    }
    assert_eq!(app.google_oauth.calls(), 0);

    // 2. State hanya sekali pakai: callback pertama berhasil, replay kedua gagal.
    let ok = app
        .send(
            "GET",
            &format!("/api/auth/google/callback?code=c&state={state1}"),
            None,
            Some(&cookie1),
        )
        .await;
    assert_eq!(ok.location.as_deref(), Some("/dashboard"));
    let replay = app
        .send(
            "GET",
            &format!("/api/auth/google/callback?code=c&state={state1}"),
            None,
            Some(&cookie1),
        )
        .await;
    assert_eq!(replay.status, 303);
    assert_eq!(
        replay.location.as_deref(),
        Some("/login?error=google_failed")
    );
    assert!(replay.cookie_named("session").is_none());

    // 3. State kedaluwarsa ditolak.
    let (state_exp, cookie_exp) = start_google(&app, "login").await;
    sqlx::query!(
        "UPDATE oauth_states SET expires_at = now() - interval '1 second' WHERE state_hash = $1",
        &sealed_api::token::hash(&state_exp),
    )
    .execute(&app.state.db)
    .await
    .unwrap();
    let exp = app
        .send(
            "GET",
            &format!("/api/auth/google/callback?code=c&state={state_exp}"),
            None,
            Some(&cookie_exp),
        )
        .await;
    assert_eq!(exp.location.as_deref(), Some("/login?error=google_failed"));
    assert!(exp.cookie_named("session").is_none());

    // 4. Email belum terverifikasi ditolak dan diarahkan kembali ke mode asal (register).
    let (state_unv, cookie_unv) = start_google(&app, "register").await;
    app.google_oauth.set_user(Some(GoogleUserInfo {
        sub: "sub-unverified".into(),
        email: common::unique_email(),
        email_verified: false,
        name: "Unverified".into(),
    }));
    let unv = app
        .send(
            "GET",
            &format!("/api/auth/google/callback?code=c&state={state_unv}"),
            None,
            Some(&cookie_unv),
        )
        .await;
    assert_eq!(
        unv.location.as_deref(),
        Some("/register?error=google_failed")
    );
    assert!(unv.cookie_named("session").is_none());

    // 5. Gagal tukar kode dari Google ditolak.
    let (state_fail, cookie_fail) = start_google(&app, "login").await;
    app.google_oauth.set_user(None);
    let fail = app
        .send(
            "GET",
            &format!("/api/auth/google/callback?code=c&state={state_fail}"),
            None,
            Some(&cookie_fail),
        )
        .await;
    assert_eq!(fail.location.as_deref(), Some("/login?error=google_failed"));
    assert!(fail.cookie_named("session").is_none());
}
