mod common;

use serde_json::json;

#[tokio::test]
async fn daftar_memberi_cookie_sesi_yang_membuka_akun_saya() {
    let app = common::app().await;
    let email = common::email_unik();
    let res = app
        .kirim(
            "POST",
            "/api/akun/daftar",
            Some(json!({ "email": email, "password": "rahasia-123", "peran": "freelancer" })),
            None,
        )
        .await;
    assert_eq!(res.status, 201);
    let sc = res.set_cookie.clone().unwrap();
    assert!(sc.starts_with("sesi="), "{sc}");
    for attr in ["HttpOnly", "Secure", "SameSite=Lax", "Path=/"] {
        assert!(sc.contains(attr), "{attr} tidak ada di {sc}");
    }

    let saya = app
        .kirim("GET", "/api/akun/saya", None, Some(&res.cookie()))
        .await;
    assert_eq!(saya.status, 200);
    assert_eq!(saya.body["email"], email);
    assert_eq!(saya.body["peran"], "freelancer");
}

async fn daftar(app: &common::TestApp, email: &str) -> common::Respons {
    app.kirim(
        "POST",
        "/api/akun/daftar",
        Some(json!({ "email": email, "password": "rahasia-123", "peran": "klien" })),
        None,
    )
    .await
}

#[tokio::test]
async fn email_ganda_ditolak_tanpa_peduli_huruf_besar() {
    let app = common::app().await;
    let email = common::email_unik();
    assert_eq!(daftar(&app, &email).await.status, 201);
    let res = daftar(&app, &email.to_uppercase()).await;
    assert_eq!(res.status, 409);
    assert!(res.set_cookie.is_none());
}

#[tokio::test]
async fn password_tersimpan_sebagai_hash_argon2() {
    let app = common::app().await;
    let email = common::email_unik();
    daftar(&app, &email).await;
    // Hash tidak terlihat dari API, jadi diperiksa langsung di tabel.
    let hash: String = sqlx::query_scalar("SELECT password_hash FROM users WHERE email = $1")
        .bind(&email)
        .fetch_one(&app.state.db)
        .await
        .unwrap();
    assert!(hash.starts_with("$argon2id$"), "{hash}");
    assert!(!hash.contains("rahasia-123"));
}

#[tokio::test]
async fn masuk_dengan_password_benar_memberi_sesi_baru() {
    let app = common::app().await;
    let email = common::email_unik();
    daftar(&app, &email).await;
    let res = app
        .kirim(
            "POST",
            "/api/akun/masuk",
            Some(json!({ "email": email, "password": "rahasia-123" })),
            None,
        )
        .await;
    assert_eq!(res.status, 200);
    assert_eq!(res.body["peran"], "klien");
    let saya = app.kirim("GET", "/api/akun/saya", None, Some(&res.cookie())).await;
    assert_eq!(saya.body["email"], email);
}

#[tokio::test]
async fn masuk_dengan_password_salah_atau_email_asing_ditolak() {
    let app = common::app().await;
    let email = common::email_unik();
    daftar(&app, &email).await;
    for (e, p) in [(email.as_str(), "salah-sekali"), ("asing@contoh.test", "rahasia-123")] {
        let res = app
            .kirim("POST", "/api/akun/masuk", Some(json!({ "email": e, "password": p })), None)
            .await;
        assert_eq!(res.status, 401, "{e}");
        assert!(res.set_cookie.is_none());
    }
}

#[tokio::test]
async fn setelah_keluar_sesi_tidak_berlaku() {
    let app = common::app().await;
    let cookie = daftar(&app, &common::email_unik()).await.cookie();
    let res = app.kirim("POST", "/api/akun/keluar", None, Some(&cookie)).await;
    assert_eq!(res.status, 204);
    assert!(res.set_cookie.unwrap().contains("Max-Age=0"));
    let saya = app.kirim("GET", "/api/akun/saya", None, Some(&cookie)).await;
    assert_eq!(saya.status, 401);
}

#[tokio::test]
async fn rute_butuh_login_menolak_tanpa_sesi_atau_sesi_palsu() {
    let app = common::app().await;
    for cookie in [None, Some("sesi=palsu"), Some("lain=1")] {
        let res = app.kirim("GET", "/api/akun/saya", None, cookie).await;
        assert_eq!(res.status, 401, "{cookie:?}");
    }
}

#[tokio::test]
async fn daftar_menolak_input_tidak_sah() {
    let app = common::app().await;
    for body in [
        json!({ "email": "bukan-email", "password": "rahasia-123", "peran": "klien" }),
        json!({ "email": common::email_unik(), "password": "pendek", "peran": "klien" }),
        json!({ "email": common::email_unik(), "password": "rahasia-123", "peran": "admin" }),
    ] {
        let res = app.kirim("POST", "/api/akun/daftar", Some(body.clone()), None).await;
        assert_eq!(res.status, 400, "{body}");
    }
}
