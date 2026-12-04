# Semua aksi Klien di proyek lewat link token, tanpa login

Klien bertindak di proyek hanya lewat `/p/{token}`: token acak 32 byte yang disimpan sebagai hash. Klien yang punya akun pun diarahkan ke link yang sama dari dashboard, supaya hanya ada satu jalur aksi Klien. Alasannya: Klien jalur pintas datang dari WhatsApp dan tidak mau mendaftar, dan juri harus bisa mencoba alur tanpa akun.

## Consequences

- Siapa pun yang memegang link bisa bertindak sebagai Klien. Risiko ini diterima untuk lomba; fitur ganti token dicatat di README sebagai pekerjaan produksi.
- Persetujuan Klien dicatat atas nama "pemegang link proyek" ditambah nama yang diketik saat menyetujui Kontrak pertama kali.
- Selain hash (untuk mencari proyek), token disimpan terenkripsi ChaCha20-Poly1305 dengan `LINK_TOKEN_KEY` dari `.env`, agar Freelancer, dashboard Klien, dan mode coba bisa menampilkan link yang sama lagi. Bocornya DB saja tidak membuka link; bocornya DB dan kunci sekaligus membukanya. Mengganti kunci membuat link lama tidak bisa ditampilkan lagi, tetapi link itu tetap berlaku.
