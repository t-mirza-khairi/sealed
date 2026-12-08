#![allow(dead_code)] // tiap file tes memakai sebagian helper saja

//! Seam tes utama: request HTTP ke router Axum terhadap Postgres dan Garage
//! dari docker compose, dengan `LlmClient` dan `PaymentGateway` berupa fake.
//! Jalankan `docker compose up -d postgres garage garage-init` sebelum `cargo test`.

use std::{sync::Arc, time::Duration};

use axum::{
    body::Body,
    http::{header, Request},
    Router,
};
use http_body_util::BodyExt;
use sealed_api::{
    llm::FakeLlm,
    payment::{FakePayment, PaymentMode},
    AppState, Config,
};
use serde_json::Value;
use std::sync::atomic::{AtomicU32, Ordering};
use tower::ServiceExt;

#[derive(Clone)]
pub struct TestApp {
    pub state: AppState,
    pub llm: Arc<FakeLlm>,
    pub payment: Arc<FakePayment>,
}

pub async fn app() -> TestApp {
    app_with(|_| {}).await
}

/// Seperti `app()`, tetapi `Config` bisa diubah dulu (misalnya bucket lain).
pub async fn app_with(modify: impl FnOnce(&mut Config)) -> TestApp {
    sealed_api::load_env();
    let mut cfg = Config::from_env().expect("env tidak lengkap; salin .env.example ke .env");
    cfg.payment_mode = PaymentMode::Sandbox;
    cfg.midtrans_server_key = "SB-Mid-server-test-key".into();
    modify(&mut cfg);
    let llm = Arc::new(FakeLlm::default());
    let payment = Arc::new(FakePayment::default());
    let state = AppState {
        db: sealed_api::connect_db(&cfg)
            .await
            .expect("Postgres tidak terjangkau"),
        s3: sealed_api::s3_client(&cfg, &cfg.s3_endpoint),
        s3_public: sealed_api::s3_client(&cfg, &cfg.s3_public_endpoint),
        bucket: cfg.s3_bucket.clone(),
        link_token_key: cfg.link_token_key,
        llm: llm.clone(),
        llm_timeout: Duration::from_secs(15),
        payment: payment.clone(),
        payment_mode: cfg.payment_mode,
        midtrans_server_key: cfg.midtrans_server_key.clone(),
    };
    TestApp {
        state,
        llm,
        payment,
    }
}

impl TestApp {
    pub fn router(&self) -> Router {
        sealed_api::router(self.state.clone())
    }

    pub async fn get(&self, uri: &str) -> (u16, Value) {
        let res = self.send("GET", uri, None, None).await;
        (res.status, res.body)
    }

    /// Kirim request JSON (opsional dengan cookie); kembalikan status, `Set-Cookie`, dan body.
    pub async fn send(
        &self,
        method: &str,
        uri: &str,
        body: Option<Value>,
        cookie: Option<&str>,
    ) -> TestResponse {
        let mut req = Request::builder().method(method).uri(uri);
        if let Some(c) = cookie {
            req = req.header(header::COOKIE, c);
        }
        let body = match body {
            Some(v) => {
                req = req.header(header::CONTENT_TYPE, "application/json");
                Body::from(v.to_string())
            }
            None => Body::empty(),
        };
        let res = self
            .router()
            .oneshot(req.body(body).unwrap())
            .await
            .unwrap();
        let status = res.status().as_u16();
        let set_cookie = res
            .headers()
            .get(header::SET_COOKIE)
            .map(|v| v.to_str().unwrap().to_owned());
        let bytes = res.into_body().collect().await.unwrap().to_bytes();
        TestResponse {
            status,
            set_cookie,
            body: serde_json::from_slice(&bytes).unwrap_or(Value::Null),
        }
    }
}

pub struct TestResponse {
    pub status: u16,
    pub set_cookie: Option<String>,
    pub body: Value,
}

impl TestResponse {
    /// Pasangan `nama=nilai` dari `Set-Cookie`, siap dikirim balik di header `Cookie`.
    pub fn cookie(&self) -> String {
        let sc = self.set_cookie.as_deref().expect("tidak ada Set-Cookie");
        sc.split(';').next().unwrap().to_owned()
    }
}

/// Email unik per tes karena semua tes berbagi satu Postgres.
pub fn unique_email() -> String {
    static N: AtomicU32 = AtomicU32::new(0);
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    format!(
        "u{nanos}-{}@example.test",
        N.fetch_add(1, Ordering::Relaxed)
    )
}
