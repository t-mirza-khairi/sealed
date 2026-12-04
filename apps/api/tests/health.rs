mod common;

use serde_json::json;

#[tokio::test]
async fn health_melaporkan_postgres_dan_garage_ok() {
    let app = common::app().await;
    let (status, body) = app.get("/api/health").await;
    assert_eq!(status, 200);
    assert_eq!(body, json!({ "postgres": "ok", "garage": "ok" }));
}

#[tokio::test]
async fn health_melaporkan_garage_gagal_bila_bucket_tidak_ada() {
    let app = common::app_with(|cfg| cfg.s3_bucket = "bucket-tidak-ada".into()).await;
    let (status, body) = app.get("/api/health").await;
    assert_eq!(status, 503);
    assert_eq!(body, json!({ "postgres": "ok", "garage": "gagal" }));
}
