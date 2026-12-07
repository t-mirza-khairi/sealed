use std::{sync::Arc, time::Duration};

use sealed_api::{
    llm::{FakeLlm, GeminiLlm, LlmClient},
    payment::FakePayment,
    AppState, Config,
};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    sealed_api::load_env();
    let cfg = Config::from_env()?;
    let db = sealed_api::connect_db(&cfg).await?;
    sealed_api::recover_awaiting_revision_rounds(&db).await?;
    let llm: Arc<dyn LlmClient> = match GeminiLlm::from_env() {
        Some(g) => Arc::new(g),
        None => Arc::new(FakeLlm::default()),
    };
    let state = AppState {
        db,
        s3: sealed_api::s3_client(&cfg, &cfg.s3_endpoint),
        s3_public: sealed_api::s3_client(&cfg, &cfg.s3_public_endpoint),
        bucket: cfg.s3_bucket.clone(),
        link_token_key: cfg.link_token_key,
        llm,
        llm_timeout: Duration::from_secs(15),
        // shortcut: tanpa QRIS sampai tiket Tagihan; client LLM memakai jalur cadangan bila GEMINI_API_KEY kosong.
        payment: Arc::new(FakePayment::default()),
    };
    let addr = std::env::var("API_ADDR").unwrap_or_else(|_| "0.0.0.0:8080".into());
    let listener = tokio::net::TcpListener::bind(&addr).await?;
    println!("API mendengar di {addr}");
    axum::serve(listener, sealed_api::router(state)).await?;
    Ok(())
}
