//! Hash dan verifikasi password argon2id. Argon2 berat di CPU, jadi dijalankan di `spawn_blocking`.

use std::sync::{Arc, LazyLock};

use argon2::{
    password_hash::{rand_core::OsRng, PasswordHash, SaltString},
    Argon2, PasswordHasher, PasswordVerifier,
};
use tokio::sync::Semaphore;

use crate::error::ApiError;

/// Satu hash argon2 memakan ~19 MB RAM; batasi sebanyak jumlah CPU agar banjir request mengantre, bukan menghabiskan memori.
static PERMITS: LazyLock<Arc<Semaphore>> = LazyLock::new(|| {
    let cpus = std::thread::available_parallelism().map_or(1, |n| n.get());
    Arc::new(Semaphore::new(cpus))
});

pub async fn hash(password: String) -> Result<String, ApiError> {
    let permit = PERMITS
        .clone()
        .acquire_owned()
        .await
        .expect("semaphore closed");
    tokio::task::spawn_blocking(move || {
        // Permit ikut ke thread blocking: request yang dibatalkan tetap terhitung sampai hash selesai.
        let _permit = permit;
        Argon2::default()
            .hash_password(password.as_bytes(), &SaltString::generate(&mut OsRng))
            .map(|h| h.to_string())
    })
    .await
    .expect("hash task panicked")
    .map_err(|_| ApiError::internal())
}

pub async fn verify(password: String, hash: String) -> bool {
    let permit = PERMITS
        .clone()
        .acquire_owned()
        .await
        .expect("semaphore closed");
    tokio::task::spawn_blocking(move || {
        let _permit = permit;
        PasswordHash::new(&hash).is_ok_and(|h| {
            Argon2::default()
                .verify_password(password.as_bytes(), &h)
                .is_ok()
        })
    })
    .await
    .expect("verify task panicked")
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use super::*;

    #[tokio::test]
    async fn hash_and_verify_wait_in_queue_while_all_cpu_slots_are_taken() {
        let stored = hash("rahasia123".into()).await.ok().unwrap();
        let cpus = std::thread::available_parallelism().unwrap().get();
        assert_eq!(PERMITS.available_permits(), cpus);

        let all = PERMITS
            .clone()
            .acquire_many_owned(cpus as u32)
            .await
            .unwrap();
        let hashing = tokio::spawn(hash("rahasia123".into()));
        let verifying = tokio::spawn(verify("rahasia123".into(), stored));

        tokio::time::sleep(Duration::from_millis(500)).await;
        assert!(
            !hashing.is_finished(),
            "hash jalan padahal semua slot terpakai"
        );
        assert!(
            !verifying.is_finished(),
            "verify jalan padahal semua slot terpakai"
        );

        drop(all);
        let wait = Duration::from_secs(10);
        assert!(tokio::time::timeout(wait, hashing)
            .await
            .unwrap()
            .unwrap()
            .is_ok());
        assert!(tokio::time::timeout(wait, verifying)
            .await
            .unwrap()
            .unwrap());
    }
}
