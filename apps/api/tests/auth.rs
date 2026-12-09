mod common;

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
async fn register_defaults_role_to_freelancer_when_omitted() {
    let app = common::app().await;
    let email = common::unique_email();
    let res = app
        .send(
            "POST",
            "/api/auth/register",
            Some(json!({
                "full_name": "Raka Pratama",
                "email": email,
                "phone": "081234567890",
                "password": "secret-123",
                "password_confirmation": "secret-123"
            })),
            None,
        )
        .await;
    assert_eq!(res.status, 201, "{}", res.body);
    assert_eq!(res.body["role"], "freelancer");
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
