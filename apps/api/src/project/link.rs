//! Token link `/p/{token}`: hash SHA-256 untuk mencari proyek, salinan terenkripsi
//! (ChaCha20-Poly1305) agar link bisa ditampilkan lagi ke Freelancer.

use argon2::password_hash::rand_core::{OsRng, RngCore};
use base64ct::{Base64UrlUnpadded, Encoding};
use ring::aead::{Aad, LessSafeKey, Nonce, UnboundKey, CHACHA20_POLY1305, NONCE_LEN};
use sha2::{Digest, Sha256};

/// Token acak 32 byte dalam base64url tanpa padding.
pub fn new_token() -> String {
    let mut bytes = [0u8; 32];
    OsRng.fill_bytes(&mut bytes);
    Base64UrlUnpadded::encode_string(&bytes)
}

pub fn hash(token: &str) -> Vec<u8> {
    Sha256::digest(token.as_bytes()).to_vec()
}

fn cipher(key: &[u8; 32]) -> LessSafeKey {
    LessSafeKey::new(UnboundKey::new(&CHACHA20_POLY1305, key).expect("kunci 32 byte"))
}

/// `nonce || ciphertext`. Hash token dipakai sebagai AAD, jadi salinan ini hanya sah untuk baris pemiliknya.
pub fn encrypt(key: &[u8; 32], token: &str) -> Vec<u8> {
    let mut nonce = [0u8; NONCE_LEN];
    OsRng.fill_bytes(&mut nonce);
    let mut sealed = token.as_bytes().to_vec();
    cipher(key)
        .seal_in_place_append_tag(
            Nonce::assume_unique_for_key(nonce),
            Aad::from(hash(token)),
            &mut sealed,
        )
        .expect("enkripsi token");
    [nonce.as_slice(), &sealed].concat()
}

/// `None` bila kunci salah atau data tidak cocok dengan hash token.
pub fn decrypt(key: &[u8; 32], blob: &[u8], token_hash: &[u8]) -> Option<String> {
    let (nonce, sealed) = blob.split_at_checked(NONCE_LEN)?;
    let mut sealed = sealed.to_vec();
    let plain = cipher(key)
        .open_in_place(
            Nonce::try_assume_unique_for_key(nonce).ok()?,
            Aad::from(token_hash),
            &mut sealed,
        )
        .ok()?;
    String::from_utf8(plain.to_vec()).ok()
}
