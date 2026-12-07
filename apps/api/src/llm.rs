use std::{sync::Mutex, time::Duration};

use async_trait::async_trait;
use serde::Deserialize;
use serde_json::json;

/// Panggilan ke LLM. Pemanggil wajib punya jalur cadangan bila hasilnya `Err`
/// atau teksnya tidak lolos validasi (lihat `fixtures/README.md`).
#[async_trait]
pub trait LlmClient: Send + Sync {
    async fn complete(&self, prompt: &str) -> anyhow::Result<String>;
}

/// Fake untuk tes: mengembalikan teks mentah yang diatur, atau gagal bila belum diatur.
#[derive(Default)]
pub struct FakeLlm {
    response: Mutex<Option<String>>,
    delay: Mutex<Duration>,
    calls: Mutex<usize>,
    last_prompt: Mutex<Option<String>>,
}

impl FakeLlm {
    /// `Some(teks)` dikembalikan apa adanya; `None` membuat panggilan gagal.
    pub fn set(&self, response: Option<String>) {
        *self.response.lock().unwrap() = response;
    }

    pub fn set_delay(&self, delay: Duration) {
        *self.delay.lock().unwrap() = delay;
    }

    pub fn calls(&self) -> usize {
        *self.calls.lock().unwrap()
    }

    pub fn last_prompt(&self) -> Option<String> {
        self.last_prompt.lock().unwrap().clone()
    }
}

#[async_trait]
impl LlmClient for FakeLlm {
    async fn complete(&self, prompt: &str) -> anyhow::Result<String> {
        *self.calls.lock().unwrap() += 1;
        *self.last_prompt.lock().unwrap() = Some(prompt.to_owned());
        let delay = *self.delay.lock().unwrap();
        if !delay.is_zero() {
            tokio::time::sleep(delay).await;
        }
        self.response
            .lock()
            .unwrap()
            .clone()
            .ok_or_else(|| anyhow::anyhow!("AI tidak tersedia"))
    }
}

/// Implementasi `LlmClient` nyata menggunakan Gemini Developer API (output JSON terstruktur).
pub struct GeminiLlm {
    client: reqwest::Client,
    api_key: String,
    model: String,
}

impl GeminiLlm {
    pub fn from_env() -> Option<Self> {
        let api_key = std::env::var("GEMINI_API_KEY")
            .ok()
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty())?;
        let model = std::env::var("GEMINI_MODEL")
            .ok()
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "gemini-2.5-flash".into());
        Some(Self {
            client: reqwest::Client::new(),
            api_key,
            model,
        })
    }
}

#[derive(Deserialize)]
struct GeminiResponse {
    candidates: Vec<GeminiCandidate>,
}

#[derive(Deserialize)]
struct GeminiCandidate {
    content: GeminiContent,
}

#[derive(Deserialize)]
struct GeminiContent {
    parts: Vec<GeminiPart>,
}

#[derive(Deserialize)]
struct GeminiPart {
    text: String,
}

#[async_trait]
impl LlmClient for GeminiLlm {
    async fn complete(&self, prompt: &str) -> anyhow::Result<String> {
        let url = format!(
            "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent",
            self.model
        );
        let res = self
            .client
            .post(url)
            .header("x-goog-api-key", &self.api_key)
            .json(&json!({
                "contents": [{ "parts": [{ "text": prompt }] }],
                "generationConfig": {
                    "responseMimeType": "application/json",
                    "temperature": 0.1
                }
            }))
            .send()
            .await?;
        if !res.status().is_success() {
            let status = res.status();
            let body = res.text().await.unwrap_or_default();
            anyhow::bail!("Gemini API mengembalikan {status}: {body}");
        }
        let body: GeminiResponse = res.json().await?;
        let text = body
            .candidates
            .into_iter()
            .next()
            .and_then(|c| c.content.parts.into_iter().next())
            .map(|p| p.text)
            .ok_or_else(|| anyhow::anyhow!("Respons Gemini kosong"))?;
        Ok(text)
    }
}
