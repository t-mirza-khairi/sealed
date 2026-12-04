# Fixture

Bahan tes untuk seam router (fake `LlmClient`) dan data seed demo.

## `llm/`: kontrak JSON antara API dan prompt AI

File `respons-*` adalah teks mentah yang dikembalikan fake `LlmClient`. API harus memvalidasinya dan jatuh ke jalur cadangan bila tidak valid. Bentuk di sini adalah kontrak antara jalur A (API) dan jalur C (prompt): prompt meminta bentuk ini, API memvalidasi bentuk ini. Ubah keduanya bersamaan.

**Penjaga Scope**, `llm/penjaga-scope/`:

- `input-stiker.json`: masukan untuk kasus demo "sekalian desain stiker": 8 butir Kontrak, Addendum yang ada, harga Penawaran, sisa kuota, dan Permintaan.
- Keluaran valid: satu entri per Permintaan, `id` sama dengan masukan, `label` salah satu dari `dalam_scope` atau `di_luar_scope`, `alasan` merujuk butir Kontrak, `usulan_harga` berupa rupiah bulat kelipatan 10.000 untuk `di_luar_scope` dan `null` untuk `dalam_scope`.

| File | Hasil yang diharapkan di API |
|---|---|
| `respons-stiker.json` | Valid: p1 dan p2 `dalam_scope`, p3 `di_luar_scope` Rp150.000 |
| `respons-semua-dalam-scope.json` | Valid; dengan kuota tersisa, Paket Revisi melompat ke `selesai` |
| `respons-skema-salah.json` | Ditolak (label tidak dikenal, p2 hilang, harga bukan kelipatan 10.000) → label cadangan |
| `respons-bukan-json.txt` | Ditolak → label cadangan |

**Pemeriksaan Brief**, `llm/pemeriksaan-brief/`:

- `input-logo-kopi.json`: Brief logo kedai kopi dari naskah demo.
- Keluaran valid: `indikasi_joki` (boolean), `alasan_joki` (teks bila `true`, selain itu `null`), `butir_kosong` (kunci butir scope: `hasil_akhir`, `jumlah_konsep_awal`, `format_dan_ukuran`, `kuota_revisi`, `milestone_dan_pembayaran`, `tenggat`, `tidak_termasuk`, `hak_penggunaan`).

| File | Hasil yang diharapkan di API |
|---|---|
| `respons-butir-kurang.json` | Brief boleh diposting; checklist menampilkan 4 butir kosong |
| `respons-joki.json` | Brief ditolak dengan alasan dari AI |
| `respons-bukan-json.txt` | Jatuh ke filter kata + cek field kosong |

## `gambar/`

Gambar sintetis untuk upload dan watermark, juga dipakai tombol "Pakai gambar contoh" dan `seed_demo()`.

| File | Isi |
|---|---|
| `konsep-1.png`, `konsep-2.png`, `konsep-3.png` | Tiga konsep logo (PNG transparan, 1200×1200) untuk Milestone konsep |
| `final.png`, `final-hitam-putih.png` | Logo final dan variasi hitam-putih untuk Milestone final |
| `foto-produk.jpg` | JPG untuk kategori Edit foto produk |
| `bukan-gambar.png` | Teks berekstensi `.png`; upload harus ditolak karena isinya bukan gambar |

File di atas batas ukuran (20 MB) dibuat oleh tes saat berjalan, tidak disimpan di repo.
