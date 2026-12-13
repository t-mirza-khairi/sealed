use std::{sync::Arc, time::Duration};

use sealed_api::{
    auth::google::{GoogleOAuth, GoogleOAuthClient},
    llm::{FakeLlm, GeminiLlm, LlmClient},
    payment::{FakePayment, MidtransPayment, PaymentGateway, Qris},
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
    let payment: Arc<dyn PaymentGateway> = match MidtransPayment::from_config(&cfg) {
        Some(m) => Arc::new(m),
        None => {
            let fake = FakePayment::default();
            if cfg.payment_mode.is_sandbox() {
                // shortcut: bila MIDTRANS_SERVER_KEY kosong di mode sandbox lokal, pakai URL QRIS tiruan agar alur tetap jalan.
                fake.set(Some(Qris {
                    qr_url: "https://api.sandbox.midtrans.com/v2/qris/sandbox-demo/qr-code".into(),
                }));
            }
            Arc::new(fake)
        }
    };
    let google_oauth: Option<Arc<dyn GoogleOAuthClient>> =
        GoogleOAuth::from_env().map(|g| Arc::new(g) as Arc<dyn GoogleOAuthClient>);
    let state = AppState {
        db,
        s3: sealed_api::s3_client(&cfg, &cfg.s3_endpoint),
        s3_public: sealed_api::s3_client(&cfg, &cfg.s3_public_endpoint),
        bucket: cfg.s3_bucket.clone(),
        link_token_key: cfg.link_token_key,
        llm,
        llm_timeout: Duration::from_secs(15),
        payment,
        payment_mode: cfg.payment_mode,
        midtrans_server_key: cfg.midtrans_server_key.clone(),
        google_oauth,
        google_redirect_uri: cfg.google_redirect_uri.clone(),
    };
    // Tiap jam hapus Salinan Demo kedaluwarsa; akun seed direset saat start lalu tiap 24 jam.
    let demo_state = state.clone();
    tokio::spawn(async move {
        let mut tick = tokio::time::interval(Duration::from_secs(3600));
        let mut hour = 0u64;
        loop {
            tick.tick().await;
            if hour.is_multiple_of(24) {
                if let Err(e) = sealed_api::demo::reset_seed(&demo_state).await {
                    eprintln!("reset akun seed gagal: {}", e.1);
                }
            }
            if let Err(e) = sealed_api::demo::purge_expired(&demo_state).await {
                eprintln!("hapus Salinan Demo kedaluwarsa gagal: {}", e.1);
            }
            hour += 1;
        }
    });
    let addr = std::env::var("API_ADDR").unwrap_or_else(|_| "0.0.0.0:8080".into());
    let listener = tokio::net::TcpListener::bind(&addr).await?;
    println!("API mendengar di {addr}");
    axum::serve(listener, sealed_api::router(state)).await?;
    Ok(())
}
