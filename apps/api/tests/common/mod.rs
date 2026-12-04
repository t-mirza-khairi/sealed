#![allow(dead_code)] // tiap file tes memakai sebagian helper saja

//! Seam tes utama: request HTTP ke router Axum terhadap Postgres dan Garage
//! dari docker compose, dengan `LlmClient` dan `PaymentGateway` berupa fake.
//! Jalankan `docker compose up -d postgres garage garage-init` sebelum `cargo test`.

use std::sync::Arc;

use axum::{body::Body, http::Request, Router};
use http_body_util::BodyExt;
use sealed_api::{llm::FakeLlm, payment::FakePayment, AppState, Config};
use serde_json::Value;
use tower::ServiceExt;

pub struct TestApp {
    pub state: AppState,
    pub llm: Arc<FakeLlm>,
    pub payment: Arc<FakePayment>,
}

pub async fn app() -> TestApp {
    app_with(|_| {}).await
}

/// Seperti `app()`, tetapi `Config` bisa diubah dulu (misalnya bucket lain).
pub async fn app_with(ubah: impl FnOnce(&mut Config)) -> TestApp {
    sealed_api::load_env();
    let mut cfg = Config::from_env().expect("env tidak lengkap; salin .env.example ke .env");
    ubah(&mut cfg);
    let llm = Arc::new(FakeLlm::default());
    let payment = Arc::new(FakePayment::default());
    let state = AppState {
        db: sealed_api::connect_db(&cfg)
            .await
            .expect("Postgres tidak terjangkau"),
        s3: sealed_api::s3_client(&cfg),
        bucket: cfg.s3_bucket.clone(),
        llm: llm.clone(),
        payment: payment.clone(),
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
        let res = self
            .router()
            .oneshot(Request::get(uri).body(Body::empty()).unwrap())
            .await
            .unwrap();
        let status = res.status().as_u16();
        let bytes = res.into_body().collect().await.unwrap().to_bytes();
        (
            status,
            serde_json::from_slice(&bytes).unwrap_or(Value::Null),
        )
    }
}
