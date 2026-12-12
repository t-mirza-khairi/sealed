# Kategori disimpan di tabel dan dibuat Klien tanpa moderator

Kategori semula daftar tetap tiga nilai (Desain grafis, Ilustrasi, Edit foto produk) yang dikunci `CHECK` di `briefs`, `projects`, dan `freelancer_profiles`, dengan label dan isi default butir scope di-hardcode di API dan web. Menambah Kategori seperti "Desain web" berarti migrasi, perubahan kode, dan deploy. Kini Kategori disimpan di tabel `categories` (slug teks sebagai kunci, label, isi default butir scope, `is_active`) dan dibuat Klien sendiri dari form Brief lewat `POST /api/categories`.

Opsi yang ditolak: endpoint admin bertoken di `.env` dan peran admin dengan halaman sendiri. Keduanya butuh operator untuk setiap Kategori baru, dan peran admin menambah auth serta halaman baru menjelang freeze 13 Des 2026. Klien dipilih karena Brief adalah titik masuk Kategori ke Papan; Freelancer hanya memilih Kategori yang sudah ada.

## Consequences

- **Tanpa moderator:** nama yang sama setelah dinormalisasi (huruf kecil, spasi dirapikan) tidak dibuat ulang; `POST /api/categories` mengembalikan Kategori yang sudah ada. Sinonim ("Web" dan "Desain web") tetap bisa lolos. Belum ada batas harian per akun.
- **Tidak ada hapus:** Kategori hanya dinonaktifkan (`is_active = false`) lewat SQL manual oleh operator, agar Brief, Proyek, dan Paket Bukti lama tetap punya label.
- **Isi default generik:** Kategori baru memakai satu isi default butir scope yang generik; Freelancer menyesuaikannya di Kontrak sebelum Klien menyetujui. Tiga Kategori awal mempertahankan isi khususnya lewat seed migrasi.
- **Hasil tetap file:** Sealed tidak memvalidasi jenis Kategori; form hanya menegaskan bahwa hasil pekerjaan harus berupa file yang diunggah ke Sealed, sehingga aturan presigned URL dan Paket Bukti tidak berubah.
- **Migrasi tetap aditif (ADR 0007):** `CHECK` diganti `FOREIGN KEY` ke `categories(slug)` tanpa mengubah kolom. Image lama tetap berjalan karena hanya menulis tiga slug awal yang ada di seed.
