use std::sync::Arc;

use sealed_api::{llm::FakeLlm, payment::FakePayment, AppState, Config};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    sealed_api::load_env();
    let cfg = Config::from_env()?;
    let state = AppState {
        db: sealed_api::connect_db(&cfg).await?,
        s3: sealed_api::s3_client(&cfg, &cfg.s3_endpoint),
        s3_public: sealed_api::s3_client(&cfg, &cfg.s3_public_endpoint),
        bucket: cfg.s3_bucket.clone(),
        link_token_key: cfg.link_token_key,
        // shortcut: fake yang selalu gagal (alur memakai jalur cadangan) dan tanpa QRIS,
        // ganti dengan client LLM dan Midtrans asli di tiket Penjaga Scope dan Tagihan.
        llm: Arc::new(FakeLlm::default()),
        payment: Arc::new(FakePayment::default()),
    };
    let addr = std::env::var("API_ADDR").unwrap_or_else(|_| "0.0.0.0:8080".into());
    let listener = tokio::net::TcpListener::bind(&addr).await?;
    println!("API mendengar di {addr}");
    axum::serve(listener, sealed_api::router(state)).await?;
    Ok(())
}
