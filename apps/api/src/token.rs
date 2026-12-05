//! Token acak untuk sesi dan link proyek, disimpan sebagai hash SHA-256.

use argon2::password_hash::rand_core::{OsRng, RngCore};
use base64ct::{Base64UrlUnpadded, Encoding};
use sha2::{Digest, Sha256};

/// Token acak 32 byte dalam base64url tanpa padding.
pub fn new() -> String {
    let mut bytes = [0u8; 32];
    OsRng.fill_bytes(&mut bytes);
    Base64UrlUnpadded::encode_string(&bytes)
}

/// SHA-256 dari teks token; yang disimpan di DB, bukan tokennya.
pub fn hash(token: &str) -> Vec<u8> {
    Sha256::digest(token.as_bytes()).to_vec()
}

#[cfg(test)]
mod tests {
    #[test]
    fn hash_is_sha256_of_token_text() {
        let hex: String = super::hash("abc")
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect();
        assert_eq!(
            hex,
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[test]
    fn new_tokens_are_random_32_bytes() {
        let (a, b) = (super::new(), super::new());
        assert_eq!(a.len(), 43);
        assert_ne!(a, b);
    }
}
