use std::sync::Mutex;

use async_trait::async_trait;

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
}

impl FakeLlm {
    /// `Some(teks)` dikembalikan apa adanya; `None` membuat panggilan gagal.
    pub fn set(&self, response: Option<String>) {
        *self.response.lock().unwrap() = response;
    }
}

#[async_trait]
impl LlmClient for FakeLlm {
    async fn complete(&self, _prompt: &str) -> anyhow::Result<String> {
        self.response
            .lock()
            .unwrap()
            .clone()
            .ok_or_else(|| anyhow::anyhow!("AI tidak tersedia"))
    }
}
