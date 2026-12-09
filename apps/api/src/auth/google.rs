//! Klien Google OAuth2 (Authorization Code + PKCE) dan fake untuk pengujian.

use std::{sync::Mutex, time::Duration};

use async_trait::async_trait;
use base64ct::{Base64UrlUnpadded, Encoding};
use serde::Deserialize;
use sha2::{Digest, Sha256};

#[derive(Clone, Debug)]
pub struct GoogleUserInfo {
    pub sub: String,
    pub email: String,
    pub email_verified: bool,
    pub name: String,
}

#[async_trait]
pub trait GoogleOAuthClient: Send + Sync {
    /// Bangun URL halaman otorisasi Google untuk redirect pengguna.
    fn authorization_url(&self, redirect_uri: &str, state: &str, code_challenge: &str) -> String;

    /// Tukar `code` + PKCE `code_verifier` dengan profil pengguna terverifikasi dari Google.
    async fn exchange_code(
        &self,
        code: &str,
        code_verifier: &str,
        redirect_uri: &str,
    ) -> anyhow::Result<GoogleUserInfo>;
}

/// Hitung `code_challenge` PKCE metode `S256` dari `code_verifier`.
pub fn pkce_challenge(code_verifier: &str) -> String {
    let digest = Sha256::digest(code_verifier.as_bytes());
    Base64UrlUnpadded::encode_string(&digest)
}

/// Implementasi `GoogleOAuthClient` nyata memakai endpoint OAuth2 & OIDC Google.
pub struct GoogleOAuth {
    client: reqwest::Client,
    client_id: String,
    client_secret: String,
}

impl GoogleOAuth {
    pub fn from_env() -> Option<Self> {
        let env_non_empty = |k: &str| {
            std::env::var(k)
                .ok()
                .map(|s| s.trim().to_owned())
                .filter(|s| !s.is_empty())
        };
        let client_id = env_non_empty("GOOGLE_CLIENT_ID")?;
        let client_secret = env_non_empty("GOOGLE_CLIENT_SECRET")?;
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(10))
            .build()
            .ok()?;
        Some(Self {
            client,
            client_id,
            client_secret,
        })
    }
}

#[derive(Deserialize)]
struct TokenResponse {
    access_token: String,
}

#[derive(Deserialize)]
struct UserInfoResponse {
    sub: String,
    email: String,
    #[serde(default)]
    email_verified: bool,
    #[serde(default)]
    name: String,
}

/// Bangun URL otorisasi OAuth2 Google dengan PKCE `S256`.
fn build_authorization_url(
    client_id: &str,
    redirect_uri: &str,
    state: &str,
    code_challenge: &str,
) -> String {
    let mut url = reqwest::Url::parse("https://accounts.google.com/o/oauth2/v2/auth")
        .expect("URL otorisasi Google valid");
    url.query_pairs_mut()
        .append_pair("client_id", client_id)
        .append_pair("redirect_uri", redirect_uri)
        .append_pair("response_type", "code")
        .append_pair("scope", "openid email profile")
        .append_pair("state", state)
        .append_pair("code_challenge", code_challenge)
        .append_pair("code_challenge_method", "S256")
        .append_pair("access_type", "online")
        .append_pair("prompt", "select_account");
    url.into()
}

#[async_trait]
impl GoogleOAuthClient for GoogleOAuth {
    fn authorization_url(&self, redirect_uri: &str, state: &str, code_challenge: &str) -> String {
        build_authorization_url(&self.client_id, redirect_uri, state, code_challenge)
    }

    async fn exchange_code(
        &self,
        code: &str,
        code_verifier: &str,
        redirect_uri: &str,
    ) -> anyhow::Result<GoogleUserInfo> {
        let mut form = reqwest::Url::parse("https://form.invalid").expect("URL valid");
        form.query_pairs_mut()
            .append_pair("code", code)
            .append_pair("client_id", &self.client_id)
            .append_pair("client_secret", &self.client_secret)
            .append_pair("redirect_uri", redirect_uri)
            .append_pair("grant_type", "authorization_code")
            .append_pair("code_verifier", code_verifier);
        let body = form.query().unwrap_or_default().to_owned();

        let token_res = self
            .client
            .post("https://oauth2.googleapis.com/token")
            .header(
                reqwest::header::CONTENT_TYPE,
                "application/x-www-form-urlencoded",
            )
            .body(body)
            .send()
            .await?;
        if !token_res.status().is_success() {
            anyhow::bail!("token Google ditolak: {}", token_res.status());
        }
        let token: TokenResponse = token_res.json().await?;

        let user_res = self
            .client
            .get("https://openidconnect.googleapis.com/v1/userinfo")
            .bearer_auth(&token.access_token)
            .send()
            .await?;
        if !user_res.status().is_success() {
            anyhow::bail!("userinfo Google gagal: {}", user_res.status());
        }
        let info: UserInfoResponse = user_res.json().await?;
        Ok(GoogleUserInfo {
            sub: info.sub,
            email: info.email,
            email_verified: info.email_verified,
            name: info.name,
        })
    }
}

/// Fake untuk tes: mengembalikan profil yang diatur, atau gagal bila `None`.
#[derive(Default)]
pub struct FakeGoogleOAuth {
    user: Mutex<Option<GoogleUserInfo>>,
    last_exchange: Mutex<Option<(String, String, String)>>,
    calls: Mutex<usize>,
}

impl FakeGoogleOAuth {
    pub fn set_user(&self, user: Option<GoogleUserInfo>) {
        *self.user.lock().unwrap() = user;
    }

    pub fn last_exchange(&self) -> Option<(String, String, String)> {
        self.last_exchange.lock().unwrap().clone()
    }

    pub fn calls(&self) -> usize {
        *self.calls.lock().unwrap()
    }
}

#[async_trait]
impl GoogleOAuthClient for FakeGoogleOAuth {
    fn authorization_url(&self, redirect_uri: &str, state: &str, code_challenge: &str) -> String {
        build_authorization_url("test-client-id", redirect_uri, state, code_challenge)
    }

    async fn exchange_code(
        &self,
        code: &str,
        code_verifier: &str,
        redirect_uri: &str,
    ) -> anyhow::Result<GoogleUserInfo> {
        *self.calls.lock().unwrap() += 1;
        *self.last_exchange.lock().unwrap() = Some((
            code.to_owned(),
            code_verifier.to_owned(),
            redirect_uri.to_owned(),
        ));
        self.user
            .lock()
            .unwrap()
            .clone()
            .ok_or_else(|| anyhow::anyhow!("penukaran kode Google gagal"))
    }
}
