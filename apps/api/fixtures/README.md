# Fixture

Bahan tes untuk seam router (fake `LlmClient`) dan data seed demo.

## `llm/`: kontrak JSON antara API dan prompt AI

File `response-*` adalah teks mentah yang dikembalikan fake `LlmClient`. API harus memvalidasinya dan jatuh ke jalur cadangan bila tidak valid. Bentuk di sini adalah kontrak antara jalur A (API) dan jalur C (prompt): prompt meminta bentuk ini, API memvalidasi bentuk ini. Ubah keduanya bersamaan. Prompt tetap berbahasa Indonesia, tetapi kunci JSON dan nilai label selalu bahasa Inggris seperti di bawah; teks bebas (`reason`, `ghostwriting_reason`) tetap Indonesia karena tampil ke pengguna.

**Penjaga Scope**, `llm/scope-guard/`:

- `input-sticker.json`: masukan untuk kasus demo "sekalian desain stiker": 8 butir Kontrak, Addendum yang ada, harga Penawaran, sisa kuota, dan Permintaan.
- Keluaran valid: satu entri per Permintaan, `id` sama dengan masukan, `label` salah satu dari `in_scope` atau `out_of_scope`, `reason` merujuk butir Kontrak, `suggested_price` berupa rupiah bulat kelipatan 10.000 untuk `out_of_scope` dan `null` untuk `in_scope`.

| File | Hasil yang diharapkan di API |
|---|---|
| `response-sticker.json` | Valid: p1 dan p2 `in_scope`, p3 `out_of_scope` Rp150.000 |
| `response-all-in-scope.json` | Valid; dengan kuota tersisa, Paket Revisi melompat ke `done` |
| `response-wrong-schema.json` | Ditolak (label tidak dikenal, p2 hilang, harga bukan kelipatan 10.000) → label cadangan |
| `response-not-json.txt` | Ditolak → label cadangan |

**Pemeriksaan Brief**, `llm/brief-check/`:

- `input-coffee-logo.json`: Brief logo kedai kopi dari naskah demo.
- Keluaran valid: `is_ghostwriting` (boolean), `ghostwriting_reason` (teks bila `true`, selain itu `null`), `missing_items` (kunci butir scope: `final_deliverable`, `initial_concepts`, `format_and_size`, `revision_quota`, `milestones_and_payment`, `deadline`, `exclusions`, `usage_rights`).

| File | Hasil yang diharapkan di API |
|---|---|
| `response-missing-items.json` | Brief boleh diposting; checklist menampilkan 4 butir kosong |
| `response-ghostwriting.json` | Brief ditolak dengan alasan dari AI |
| `response-not-json.txt` | Jatuh ke filter kata + cek field kosong |

## `images/`

Gambar sintetis untuk upload dan watermark, juga dipakai tombol "Pakai gambar contoh" dan `seed_demo()`.

| File | Isi |
|---|---|
| `concept-1.png`, `concept-2.png`, `concept-3.png` | Tiga konsep logo (PNG transparan, 1200×1200) untuk Milestone konsep |
| `final.png`, `final-black-white.png` | Logo final dan variasi hitam-putih untuk Milestone final |
| `product-photo.jpg` | JPG untuk kategori Edit foto produk |
| `not-an-image.png` | Teks berekstensi `.png`; upload harus ditolak karena isinya bukan gambar |

File di atas batas ukuran (20 MB) dibuat oleh tes saat berjalan, tidak disimpan di repo.
