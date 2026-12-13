# Kontrak API

Kontrak HTTP antara `apps/web` dan `apps/api`. Sumber kebenarannya kode di `apps/api/src`; dokumen ini salinannya untuk frontend, jadi PR yang mengubah rute, body, respons, atau status wajib ikut memperbarui dokumen ini dan `docs/openapi.yml` (spec OpenAPI 3.1 yang sama, untuk generator tipe, mock, dan Swagger UI).

Daftar endpoint di bawah lengkap. Layar yang butuh data di luar daftar ini menunggu endpoint baru: buka issue untuk backend.

## Cara memanggil

- **Dari browser:** panggil path relatif `/api/...`. Next meneruskannya ke Axum (`next.config.ts`), jadi request tetap same-origin dan cookie sesi terkirim otomatis.
- **Dari server component atau route handler:** panggil `${process.env.API_URL}/api/...` dan teruskan header `cookie` dari request masuk. Contohnya ada di `apps/web/app/page.tsx`.
- **Body JSON:** kirim `Content-Type: application/json`. Kunci yang tidak dikenal ditolak 400 di `PUT /contract`.
- **Sesi:** cookie `session` (HttpOnly, Secure, SameSite=Lax) dipasang oleh daftar dan masuk. JavaScript tidak bisa membacanya; status login diketahui lewat `GET /api/auth/me`.

## Error

Setiap respons gagal berbentuk:

```json
{ "message": "Kalimat berbahasa Indonesia yang siap ditampilkan." }
```

Tampilkan `message` apa adanya. Bila body tidak bisa dibaca sebagai JSON (jaringan putus, proxy), pakai teks cadangan "Gagal, coba lagi."

| Status | Arti | Yang dilakukan UI |
|---|---|---|
| 400 | Input ditolak, termasuk JSON yang salah tipe atau field yang hilang | Tampilkan `message` di form |
| 401 | Belum masuk, sesi kedaluwarsa, atau email/password salah | Arahkan ke `/login` (kecuali di form masuk: tampilkan `message`) |
| 403 | Peran salah, misalnya Klien membuat proyek | Tampilkan `message` |
| 404 | Proyek, Milestone, atau link tidak ada, atau bukan milik pengguna ini | Halaman tidak ditemukan |
| 409 | Aksi tidak cocok dengan status sekarang | Tampilkan `message`, lalu muat ulang data |
| 413 | File lebih dari 20 MB | Tampilkan `message` |
| 415 | Ekstensi file tidak didukung | Tampilkan `message` |
| 500 | Galat server | Teks cadangan |

## Tipe

```ts
type Role = "freelancer" | "client";

type CurrentUser = { id: number; full_name: string; email: string; phone: string; role: Role | null };

// Slug Kategori dari tabel `categories` (lihat `GET /api/categories`). Tiga awal: "graphic_design",
// "illustration", "product_photo_editing". Slug yang tidak ada di daftar aktif (Kategori nonaktif
// pada data lama) tetap bisa muncul di respons; tampilkan slug itu apa adanya.
type Category = string;

type CategoryView = { slug: Category; label: string };

type Scope = {
  deliverable: string;
  initial_concepts: string;
  format: string;
  revision_quota: string;
  milestones_payment: string;
  deadline: string;
  exclusions: string;
  usage_rights: string;
};

// Rencana Milestone di Kontrak: urutan array = urutan pengerjaan, yang terakhir = Milestone final.
type MilestonePlan = { title: string; percent: number };

type Contract = {
  status: "draft" | "sent" | "approved";
  price: number; // rupiah, bilangan bulat
  scope: Scope;
  milestones: MilestonePlan[];
  revision_quota: number;
  extra_revision_price: number; // rupiah per Putaran tambahan
  approved_name: string | null;
  approved_at: string | null; // ISO 8601 UTC, "2026-12-05T08:00:00Z"
};

type Project = {
  id: number;
  name: string;
  category: Category;
  client_name: string;
  client_whatsapp: string | null;
  remaining_revision_quota: number; // sisa kuota Putaran proyek
  contract: Contract;
};

type FileView = {
  id: number;
  name: string;
  kind: "image" | "attachment";
  preview_url?: string; // hanya untuk image; presigned URL berlaku 10 menit
  locked: boolean; // false setelah Milestone final disetujui dan semua Tagihan proyek lunas
};

// Milestone yang sedang berjalan, dengan id dan file-nya.
type MilestoneView = {
  id: number;
  title: string;
  percent: number;
  status: "in_progress" | "submitted" | "approved";
  files: FileView[];
  selected_file_id: number | null; // gambar konsep pilihan Klien
  invoices: InvoiceView[]; // kosong sampai Milestone atau Addendum disetujui
  payments: PaymentView[]; // QRIS yang dibuat untuk Tagihan di Milestone ini
  revision_rounds: RevisionRoundView[]; // dari GET /api/p/{token} tanpa field saran AI
  addendums: AddendumView[]; // Addendum yang menempel pada Milestone ini
};

type RevisionRoundStatus = "awaiting_label" | "awaiting_freelancer" | "awaiting_client" | "done";

type RevisionItemClient = {
  id: number;
  kind: "pin" | "note";
  file_id: number | null;
  x: number | null; // 0..1
  y: number | null; // 0..1
  comment: string;
  final_label: "in_scope" | "out_of_scope" | null;
  final_reason: string | null;
  final_price: number | null;
  status: "pending" | "approved" | "rejected";
};

type RevisionItemFreelancer = RevisionItemClient & {
  ai_label: "in_scope" | "out_of_scope" | null;
  ai_reason: string | null;
  ai_suggested_price: number | null;
};

type RevisionRoundView = {
  id: number;
  status: RevisionRoundStatus;
  used_quota: boolean;
  extra_round_price: number | null;
  extra_round_status: "pending" | "approved" | "rejected" | null;
  ai_note?: string; // hanya di sisi Freelancer (mis. pesan cadangan saat AI gagal)
  items: RevisionItemClient[] | RevisionItemFreelancer[];
};

type AddendumItemView = {
  kind: "scope_item" | "extra_round";
  item_id?: number; // ada bila kind = "scope_item"
  description: string;
  amount: number; // rupiah
};

type AddendumView = {
  id: number;
  round_id: number;
  invoice_id: number;
  total_amount: number; // rupiah
  items: AddendumItemView[];
  created_at: string; // ISO 8601 UTC
};

// Tagihan. Sealed tidak memegang dana: tampilkan hanya nominal dan status bayarnya.
type InvoiceView = {
  id: number;
  addendum_id?: number; // ada bila Tagihan milik Addendum
  amount: number; // rupiah
  status: "unpaid" | "paid";
};

// Pembayaran QRIS yang mengunci nominal dan daftar Tagihan saat QR dibuat.
type PaymentView = {
  id: number;
  order_id: string;
  amount: number; // rupiah, terkunci saat QR dibuat
  qr_url: string;
  status: "pending" | "paid";
  invoice_ids: number[];
  paid_at: string | null; // ISO 8601 UTC
};

type PaymentMode = "sandbox" | "production";

type EvidenceEvent = {
  id: number;
  kind:
    | "contract_approved"
    | "file_uploaded"
    | "revision_round_sent"
    | "revision_labels_confirmed"
    | "addendum_responded"
    | "invoice_paid"
    | string;
  payload: unknown;
  created_at: string; // ISO 8601 UTC presisi mikrodetik ("2026-12-05T08:00:00.123456Z")
  prev_hash: string | null; // SHA-256 hex 64 karakter; null pada peristiwa pertama
  hash: string; // SHA-256 hex 64 karakter
};

type EvidencePackage = {
  project_id: number;
  project_name: string;
  category: Category;
  client_name: string;
  contract_status: "draft" | "sent" | "approved";
  events: EvidenceEvent[];
};

type EvidenceVerification = {
  valid: boolean;
  total_events: number;
  checked_events: number;
  broken_event_id: number | null; // id peristiwa pertama yang tidak cocok; null bila valid
  verified_at: string; // ISO 8601 UTC
};

type ScopeMissingItemKey =
  | "final_deliverable"
  | "initial_concepts"
  | "format_and_size"
  | "revision_quota"
  | "milestones_and_payment"
  | "deadline"
  | "exclusions"
  | "usage_rights";

// Gambar referensi Brief: `url` file asli, `thumbnail_url` JPG sisi terpanjang 600px.
// Keduanya presigned URL berumur 1 jam yang dibuat ulang setiap respons; muat ulang data bila kedaluwarsa.
type BriefImage = { id: number; url: string; thumbnail_url: string };

type BriefView = {
  id: number;
  category: Category;
  title: string;
  description: string;
  budget: number; // rupiah, bilangan bulat
  deadline: string; // YYYY-MM-DD
  city: string;
  status: "draft" | "open" | "closed";
  missing_items: ScopeMissingItemKey[];
  fallback: boolean;
  client_name: string;
  images: BriefImage[]; // urutan = urutan tampil
};

type BriefListItem = {
  id: number;
  category: Category;
  title: string;
  description: string;
  budget: number;
  deadline: string;
  city: string;
  status: "open" | "closed";
  missing_items: ScopeMissingItemKey[];
  client_name: string;
  offer_count: number;
  selected_offer_id: number | null;
  project_id: number | null;
  created_at: string; // ISO 8601 UTC
  thumbnail_url: string | null; // thumbnail gambar referensi pertama; null bila Brief tanpa gambar
};

type BriefPage = {
  items: BriefListItem[];
  total: number; // jumlah Brief setelah filter, untuk semua halaman
  page: number;
  per_page: number; // selalu 12
};

type OfferView = {
  id: number;
  brief_id: number;
  freelancer_id: number;
  freelancer_name: string;
  price: number; // rupiah, bilangan bulat
  duration_days: number;
  revision_quota: number;
  extra_revision_price: number; // rupiah per Putaran tambahan
  note: string;
  portfolio_url: string;
  created_at: string; // ISO 8601 UTC
};

type BriefDetailView = {
  id: number;
  category: Category;
  title: string;
  description: string;
  budget: number;
  deadline: string;
  city: string;
  status: "open" | "closed";
  missing_items: ScopeMissingItemKey[];
  client_name: string;
  is_owner: boolean;
  offer_count: number;
  selected_offer_id: number | null;
  project_id: number | null;
  client_link: string | null; // hanya untuk Klien pemilik Brief saat sudah ada proyek
  offers: OfferView[]; // hanya terisi untuk Klien pemilik Brief
  my_offer: OfferView | null; // Penawaran milik Freelancer yang sedang login
  created_at: string; // ISO 8601 UTC
  images: BriefImage[]; // galeri gambar referensi, urutan = urutan tampil
};

type SelectOfferResponse = {
  project_id: number;
  brief_id: number;
  selected_offer_id: number;
  client_link: string; // /p/{token}
  project: Project;
};
```

**Dua jenis Milestone.** `contract.milestones` (`MilestonePlan[]`) adalah rencana di Kontrak dan tidak punya id. Kunci `milestones` di tingkat atas respons (`MilestoneView[]`) adalah Milestone yang berjalan, punya `id`, `status`, dan `files`. Rute upload dan "Kirim milestone" memakai `id` dari `MilestoneView`.

## Akun

| Endpoint | Body | Sukses |
|---|---|---|
| `POST /api/auth/register` | `{ full_name, email, phone, password, password_confirmation, role?: Role }` | 201 `CurrentUser`, memasang cookie |
| `POST /api/auth/login` | `{ email, password }` | 200 `CurrentUser`, memasang cookie |
| `POST /api/auth/logout` | tanpa body | 204, menghapus cookie |
| `GET /api/auth/me` | - | 200 `CurrentUser`; 401 bila belum masuk |
| `POST /api/auth/role` | `{ role: Role }` | 200 `CurrentUser` dengan Peran baru; 400 nilai bukan `client`/`freelancer`; 401 belum masuk; 409 "Peran sudah dipilih." |
| `GET /api/auth/google?mode=login\|register` | - | 303 ke Google OAuth2 (atau `/{mode}?error=google_not_configured` bila belum dikonfigurasi) |
| `GET /api/auth/google/callback` | - | 303 ke `/dashboard` + cookie sesi (atau `/{mode}?error=google_cancelled\|google_failed`; juga diteruskan dari `/auth/callback/google`) |

Aturan daftar: `full_name` 2–120 karakter (dipangkas), `email` memuat `@` (maks 254 karakter), `phone` minimal 9 digit (maks 30 karakter, dipangkas), `password` minimal 8 karakter (maks 256 byte), `password_confirmation` harus sama dengan `password`, dan `role` opsional: bila dikirim divalidasi, bila tidak akun dibuat tanpa Peran (`role: null`). Email dibandingkan tanpa beda huruf besar-kecil; email yang sudah terdaftar dibalas 409.

Aturan Google OAuth2: memakai Authorization Code + PKCE (`S256`) dan cookie `oauth_state` (`HttpOnly; Secure; SameSite=Lax; Path=/`) yang disimpan sekali pakai di server. Callback bawaan memakai `/auth/callback/google` (di-rewrite oleh Next ke `/api/auth/google/callback`). Akun baru dari Google dibuat tanpa Peran (`role: null`) dengan `phone: ""`; callback tetap mengarah ke `/dashboard` dan web yang mengalihkan akun tanpa Peran ke `/onboarding`; email terverifikasi yang sudah terdaftar otomatis ditautkan ke `google_sub`.

Aturan Peran: satu akun punya satu Peran, dipilih sekali lewat `POST /api/auth/role` dan tidak bisa diganti. Akun tanpa Peran ditolak 403 di semua aksi khusus Freelancer atau Klien.

## Kategori

| Endpoint | Body | Sukses |
|---|---|---|
| `GET /api/categories` | - | 200 `CategoryView[]`: Kategori aktif, urut label. Publik, tanpa sesi. |
| `POST /api/categories` | `{ label: string }` | 201 `CategoryView` baru; 200 `CategoryView` yang sudah ada bila namanya sama |

Aturan `POST /api/categories`: hanya Klien (Freelancer dan akun tanpa Peran 403, tanpa sesi 401). `label` dipangkas dan spasinya dirapikan, lalu harus 3–40 karakter (bila tidak, 400). Nama dibandingkan tanpa beda huruf besar-kecil dan spasi ganda: "  desain   web " sama dengan "Desain Web" dan mendapat 200 dengan Kategori yang sudah ada. Bila nama yang sama sudah dinonaktifkan operator, dibalas 409. Slug dibuat server dari label (huruf kecil, selain huruf dan angka ASCII jadi `_`); bila bentrok dengan Kategori lain, diberi akhiran `_2`, `_3`, dan seterusnya. Kategori baru memakai isi default butir scope generik, yang disesuaikan Freelancer di Kontrak. Freelancer hanya memilih Kategori aktif dan tidak membuat Kategori.

### Catatan operator: menonaktifkan Kategori

Kategori tidak bisa dihapus dan tidak ada endpoint untuk menonaktifkannya. Operator menjalankan SQL di Postgres produksi:

```sql
UPDATE categories SET is_active = false WHERE slug = 'slug_kategori';
```

Setelah itu Kategori hilang dari `GET /api/categories`, ditolak 400 untuk Brief, profil, dan Proyek jalur pintas yang baru, dan `POST /api/categories` dengan nama yang sama dibalas 409. Brief, Proyek, dan Paket Bukti lama tetap terbaca, dan Brief terbuka dengan Kategori itu tetap bisa menjadi Proyek. Untuk menghidupkan lagi, set `is_active = true`.

## Papan Brief

### `POST /api/briefs/images?name={nama file}`

Hanya Klien (Freelancer dibalas `403`). Body adalah byte file mentah. Mengunggah satu gambar referensi yang belum menempel ke Brief; kirim `id`-nya di `image_ids` saat `POST /api/briefs`. Pemeriksaan: nama wajib, maks 20 MB → 413, kosong → 400, ekstensi nama hanya PNG atau JPG (lainnya 415), dan isi file diperiksa dari byte awalnya sendiri: harus gambar PNG/JPG valid dengan sisi maks 12.000px → 400. File disimpan dengan ekstensi sesuai isinya, bukan sesuai nama. Server menyimpan file asli dan membuat thumbnail JPG (sisi terpanjang 600px) untuk kartu Papan Brief. Gambar tidak diperiksa AI; form menampilkan catatan agar Klien tidak mengunggah data pribadi karena Papan Brief dilihat semua Freelancer.

Sukses `201`: `BriefImage`.

### `POST /api/briefs`

Hanya Klien (Freelancer mendapat 403). Memeriksa Brief (filter kata joki tanpa AI → satu panggilan `LlmClient` untuk deteksi joki + daftar butir scope kosong, atau jalur cadangan saat AI gagal/timeout/batas 5 panggilan per Brief tercapai).

```json
{
  "brief_id": 12,
  "category": "graphic_design",
  "title": "Logo untuk kedai Kopi Senja",
  "description": "Butuh logo baru untuk kedai kopi kecil di Malang.",
  "budget": 1500000,
  "deadline": "2026-12-20",
  "city": "Malang",
  "confirm": false,
  "image_ids": [31, 32]
}
```

- `brief_id` dan `confirm` opsional (`confirm` bawaan `false`).
- `image_ids` opsional: 0–3 id dari `POST /api/briefs/images` milik Klien ini, urutan = urutan tampil. Id yang lebih dari 3, ganda, milik Klien lain, tidak ada, atau sudah menempel ke Brief lain dibalas `400` sebelum pemeriksaan AI (kuota AI tidak terpakai). Bila tidak dikirim, gambar draft yang sudah ada dipertahankan; `[]` melepas semua gambar. Gambar yang dilepas bisa dipakai lagi.
- `category` harus slug Kategori aktif; bila tidak, `400`. Aturan yang sama berlaku untuk `PUT /api/profile` dan `POST /api/projects`.
- Jika mengandung kata joki atau ditandai joki oleh AI, langsung ditolak `400` dengan alasan (tanpa override walau `confirm: true`).
- Jika `missing_items` tidak kosong dan `confirm` `false`: mengembalikan `200` `BriefView` berstatus `draft` agar Klien bisa melengkapi Brief dari checklist (`brief_id` dikirim ulang) atau menekan "Tetap posting" (`confirm: true`).
- Jika `missing_items` kosong atau `confirm` `true`: menyimpan Brief berstatus `open` dan mengembalikan `201` `BriefView`.

### `GET /api/briefs?category=&city=&page=`

Membutuhkan sesi. Untuk Klien mengembalikan Brief miliknya yang berstatus `open` atau `closed`; untuk Freelancer hanya mengembalikan Brief `open`. Brief yang sudah dihapus tidak pernah muncul, dan Brief Salinan Demo hanya muncul bagi akun Salinan Demo yang sama (lihat [Mode coba](#mode-coba-salinan-demo)). Respons `BriefPage` berisi 12 Brief per halaman, urut `created_at` terbaru lalu `id` terbesar. Daftar hanya memuat thumbnail gambar referensi pertama (`thumbnail_url`), bukan file asli. Query opsional:
- `category`: filter slug Kategori persis.
- `city`: filter kota (pencarian substring case-insensitive).
- `page`: nomor halaman, default `1`. Nilai bukan bilangan bulat, `< 1`, atau `> 1000000` dibalas `400`. Halaman di luar jangkauan dibalas `200` dengan `items: []` dan `total` tetap.

### `GET /api/briefs/{id}`

Membutuhkan sesi. Mengembalikan detail Brief (`BriefDetailView`). Brief berstatus `draft`, yang sudah dihapus, atau milik Salinan Demo lain dibalas `404`.
- `offers` hanya berisi daftar seluruh Penawaran bila pengguna adalah Klien pemilik Brief; bagi pengguna lain `offers` selalu kosong (`[]`).
- Bagi Freelancer, `my_offer` berisi Penawarannya sendiri bila sudah mengajukan.
- `client_link` hanya terisi bagi pemilik Brief setelah proyek terbentuk.
- `images` berisi semua gambar referensi Brief untuk siapa pun yang membuka detail.

### `PATCH /api/briefs/{id}`

Hanya Klien pemilik Brief (Freelancer `403`, Klien lain atau Brief terhapus `404`). Mengganti isi Brief berstatus `open`; Brief `draft` (lengkapi lewat `POST /api/briefs` dengan `brief_id`) dan `closed` dibalas `409`. Body sama seperti `POST /api/briefs` tanpa `brief_id` dan `confirm`; semua isian wajib dikirim.

```json
{
  "category": "graphic_design",
  "title": "Logo baru Kopi Senja",
  "description": "Logo kedai kopi dengan unsur biji kopi, format PNG dan SVG.",
  "budget": 1500000,
  "deadline": "2026-12-20",
  "city": "Malang",
  "image_ids": [31]
}
```

- Isi baru melewati pemeriksaan yang sama dengan posting: filter kata joki tanpa AI, lalu `LlmClient` dengan jalur cadangan. Batas 5 panggilan AI dihitung bersama posting; setelah habis, pemeriksaan memakai jalur cadangan (`fallback: true`).
- Kata joki atau joki menurut AI dibalas `400` dengan alasan, dan isi Brief tidak berubah.
- Berhasil: `200` `BriefView`. Status tetap `open` walau `missing_items` tidak kosong (checklist tampil di detail Brief). Penawaran yang sudah masuk tetap tersimpan.
- `image_ids` mengikuti aturan posting: tidak dikirim = gambar dipertahankan, `[]` = semua gambar dilepas.

### `DELETE /api/briefs/{id}`

Hanya Klien pemilik Brief (Freelancer `403`, Klien lain `404`). Soft delete: mengisi `deleted_at` dan membalas `204` tanpa body. Baris Brief, Penawaran, dan gambar referensinya tetap tersimpan, dan tidak ada endpoint untuk memulihkannya. Setelah dihapus, Brief hilang dari `GET /api/briefs`, dan `GET /api/briefs/{id}`, `PATCH`, `DELETE`, buat Penawaran, serta pilih Penawaran dibalas `404`. Hanya Brief `open` yang bisa dihapus; `draft` dan `closed` dibalas `409`.

### `POST /api/briefs/{id}/offers`

Hanya Freelancer (Klien dibalas `403`). Mengajukan satu Penawaran untuk Brief berstatus `open` (maksimal satu Penawaran per Freelancer per Brief; duplikat dibalas `409`). Brief yang sudah `closed` dibalas `409`. Brief di luar Salinan Demo pengaju (termasuk Brief biasa bagi akun Salinan Demo) dibalas `404`.

```json
{
  "price": 1350000,
  "duration_days": 6,
  "revision_quota": 4,
  "extra_revision_price": 75000,
  "note": "Termasuk 3 sketsa awal dan file vektor siap cetak.",
  "portfolio_url": "https://portofolio.contoh.id/kopi-senja"
}
```

Aturan: `price` dan `extra_revision_price` ≥ 1; `duration_days` 1–3650; `revision_quota` 0–100; `note` wajib (maks 2000 karakter); `portfolio_url` wajib (`https://`, `http://`, atau path `/...`, maks 500 karakter).

Sukses `201`: `OfferView`.

### `POST /api/briefs/{id}/offers/{offer_id}/select`

Hanya Klien pemilik Brief (Freelancer dibalas `403`; Klien lain dibalas `404`). Memilih satu Penawaran, menutup Brief (`status: "closed"`), dan membentuk proyek beserta 2 Milestone default ("Konsep" 50%, "Final" 50%) dan draft Kontrak 8 butir yang terisi dari Brief + Penawaran (`contract.status = "draft"`). Jika Brief sudah tertutup dibalas `409`.

Sukses `201`: `SelectOfferResponse` (memuat `client_link` `/p/{token}` untuk mengarahkan Klien).

## Mode coba (Salinan Demo)

Setiap Salinan Demo berisi data yang sama dari `seed_demo()`: satu Klien, tiga Freelancer berportofolio, dan Brief logo kedai kopi berstatus `open` dengan 3 Penawaran. Akun di satu salinan hanya melihat dan menawar Brief di salinan itu; akun biasa tidak melihat Brief salinan mana pun. Salinan pengunjung dihapus beserta objek storage-nya 24 jam setelah dibuat. Akun seed (README) adalah satu salinan permanen yang direset saat API start lalu tiap 24 jam.

| Endpoint | Body | Sukses |
|---|---|---|
| `POST /api/demo` | - | 201 `{ brief_id, redirect }` dengan `Set-Cookie` sesi Klien salinan baru dan cookie petunjuk UI `sealed_demo=1`. `redirect` adalah `/briefs/{brief_id}`. Publik, tanpa sesi. |
| `GET /api/demo` | - | 200 `{ role, brief_id, project_id, client_link }`: `role` peran sesi saat ini; `project_id` dan `client_link` `null` sampai Klien memilih Penawaran. Akun biasa `404`, tanpa sesi `401`. |
| `POST /api/demo/switch` | `{ role: "client" \| "freelancer" }` | 200 `{ redirect }` dengan `Set-Cookie` sesi peran tujuan dan `sealed_demo=1`. Klien diarahkan ke `client_link` bila proyek sudah ada, selain itu ke Brief; Freelancer (pemilik Penawaran terpilih) ke `/projects/{project_id}`. |

Error `POST /api/demo/switch`: `role` lain `400`, `freelancer` sebelum Penawaran dipilih `409`, akun biasa `404`, tanpa sesi `401`.

## Profil Freelancer

Semua rute butuh sesi. Rute `/api/profile*` hanya untuk Freelancer (Klien dapat 403).

```ts
type PortfolioItem = { id: number; kind: "image" | "link"; url: string };
// `url` gambar adalah presigned URL berumur 10 menit; `url` link apa adanya.

type FreelancerProfile = {
  id: number;
  full_name: string;
  city: string | null;      // null bila profil belum diisi
  category: Category | null;
  portfolio: PortfolioItem[]; // urut dari yang paling lama
};
```

| Endpoint | Body | Sukses |
|---|---|---|
| `GET /api/profile` | - | 200 `FreelancerProfile` milik sendiri |
| `PUT /api/profile` | `{ full_name, city, category: Category }` | 200 `FreelancerProfile` |
| `POST /api/profile/portfolio/images?name={nama file}` | byte gambar | 201 `PortfolioItem` |
| `POST /api/profile/portfolio/links` | `{ url }` | 201 `PortfolioItem` |
| `DELETE /api/profile/portfolio/{item_id}` | - | 204; 404 bila bukan milik sendiri |
| `GET /api/freelancers/{id}` | - | 200 `FreelancerProfile`, untuk Klien yang menilai Penawaran; 404 bila bukan Freelancer |

Aturan: `full_name` maks 200 karakter dan `city` maks 100 karakter, keduanya wajib (dipangkas). Gambar portofolio melewati pemeriksaan yang sama dengan unggahan Milestone (nama wajib, maks 20 MB → 413, kosong → 400, isi harus gambar valid → 400), tetapi hanya PNG atau JPG (lainnya 415). Link wajib diawali `https://` atau `http://` tanpa spasi, maks 500 karakter.

## Freelancer: proyek dan Kontrak

Semua rute ini butuh sesi. Proyek milik Freelancer lain dibalas 404.

### `GET /api/projects`

Dashboard proyek, terbaru di atas.

- Freelancer: proyek miliknya, masing-masing sama dengan `GET /api/projects/{id}` (termasuk `client_link`).
- Klien: proyek dari Penawaran yang ia pilih pada Brief miliknya, yang Kontraknya sudah dikirim (bukan `draft`). Tiap butir sama dengan `GET /api/p/{token}` ditambah `client_link` dan `freelancer_name`. Semua aksi Klien tetap lewat `client_link` (ADR-0004); rute `/api/projects/{id}` menolak Klien dengan 404. Proyek jalur pintas tidak punya akun Klien, jadi tidak muncul di dashboard Klien.

### `POST /api/projects`

Hanya Freelancer (Klien dapat 403). Membuat proyek beserta draft Kontrak bawaan kategori: dua Milestone "Konsep" 50% dan "Final" 50%.

```json
{
  "name": "Logo Kopi Senja",
  "category": "graphic_design",
  "client_name": "Kopi Senja",
  "client_whatsapp": "081234567890",
  "price": 1000000
}
```

`client_whatsapp` boleh `null` atau dihilangkan. `price` minimal 1.

Sukses 201: `Project & { client_link: string }`.

`client_link` adalah path halaman web Klien, `/p/{token}`. Tampilkan sebagai URL lengkap (`window.location.origin + client_link`) agar bisa disalin dan dikirim Freelancer. Token itu satu-satunya kunci akses Klien: tampilkan hanya ke Freelancer pemilik proyek.

### `GET /api/projects/{id}`

Sukses 200: `Project & { client_link: string; milestones: MilestoneView[] }`.

### `PUT /api/projects/{id}/contract`

Mengganti seluruh isi Kontrak. Hanya saat `contract.status` = `draft`; selain itu 409.

```json
{
  "price": 1500000,
  "scope": { "deliverable": "...", "initial_concepts": "...", "format": "...", "revision_quota": "...",
             "milestones_payment": "...", "deadline": "...", "exclusions": "...", "usage_rights": "..." },
  "milestones": [{ "title": "Konsep", "percent": 40 }, { "title": "Final", "percent": 60 }],
  "revision_quota": 2,
  "extra_revision_price": 50000
}
```

Aturan: `price` ≥ 1; setiap butir `scope` paling panjang 2000 karakter; 1 sampai 10 Milestone; setiap `percent` 1 sampai 100 dan totalnya tepat 100; `revision_quota` 0 sampai 100; `extra_revision_price` ≥ 1.

Sukses 200: `Project`. Id `MilestoneView` berganti setiap kali Kontrak disimpan; ambil ulang `GET /api/projects/{id}` sebelum memakai id Milestone.

### `POST /api/projects/{id}/contract/send`

"Kirim kontrak": `draft → sent`. Mulai saat ini Kontrak hanya bisa dibaca, dan Klien bisa membukanya. Sukses 200 `Project`; 409 bila bukan `draft`.

### `POST /api/projects/{id}/contract/withdraw`

"Tarik kembali": `sent → draft`, hanya sebelum Klien menyetujui. Sukses 200 `Project`; 409 bila bukan `sent`.

## Freelancer: hasil per Milestone

### `POST /api/projects/{id}/milestones/{milestone_id}/files?name={nama file}`

Mengunggah satu file. Body adalah **byte file mentah**, bukan multipart:

```ts
await fetch(`/api/projects/${id}/milestones/${mid}/files?name=${encodeURIComponent(file.name)}`, {
  method: "POST",
  body: file,
});
```

- Syarat: Kontrak `approved` dan Milestone `in_progress`; selain itu 409.
- PNG, JPG, JPEG: boleh di Milestone mana pun dan mendapat `preview_url` ber-watermark.
- SVG, PDF, ZIP: hanya di Milestone final (yang terakhir), tanpa preview.
- Paling besar 20 MB. Isi file harus cocok dengan ekstensinya.
- Selalu sertakan `?name=`: tanpa parameter itu axum membalas 400 berupa teks biasa, bukan `{message}`.

Sukses 201: `FileView`.

### `POST /api/projects/{id}/milestones/{milestone_id}/submit`

"Kirim milestone": `in_progress → submitted`. Butuh minimal satu file (dan bila ada Addendum baru di Milestone itu, butuh minimal satu file yang diunggah sesudah Addendum terbentuk); 409 bila belum ada file atau Milestone sudah dikirim. Sukses 200: `MilestoneView[]` seluruh proyek.

### `POST /api/projects/{id}/revision-rounds/{round_id}/confirm`

Freelancer mengonfirmasi label final, alasan opsional, dan harga final setiap Permintaan pada Paket Revisi berstatus `awaiting_freelancer`.

```json
{
  "items": [
    { "id": 101, "final_label": "in_scope", "final_reason": "Masih dalam scope.", "final_price": null },
    { "id": 102, "final_label": "out_of_scope", "final_reason": "Stiker di luar Kontrak.", "final_price": 150000 }
  ]
}
```

- Semua Permintaan di Paket Revisi wajib disertakan tepat satu kali; `out_of_scope` wajib memiliki `final_price` 1..1.000.000.000.000, sedangkan `in_scope` harus `final_price: null`.
- Paket memakai 1 Putaran bila minimal satu Permintaan berlabel final `in_scope` dan kuota masih ada; paket yang hanya berisi `out_of_scope` tidak memakai Putaran.
- Bila semua `in_scope` dan kuota masih ada, paket melompat ke `done` dan Milestone kembali ke `in_progress`.
- Bila kuota habis dan ada `in_scope`, `extra_round_price` (dari Kontrak) dan `extra_round_status: "pending"` muncul untuk persetujuan Klien.
- Sukses 200: sama dengan `GET /api/projects/{id}`. 400 bila validasi item gagal; 404 bila proyek/paket tidak ditemukan; 409 bila status bukan `awaiting_freelancer`.

## Klien lewat link proyek

Klien tidak login. Halaman web `/p/{token}` memanggil API dengan token yang sama dari URL-nya. Token yang salah dibalas 404.

### `GET /api/p/{token}`

Sukses 200: `Project & { payment_mode: PaymentMode; evidence_count: number; milestones: MilestoneView[] }` (tanpa `client_link`). 409 bila Kontrak masih `draft`: tampilkan `message` ("Kontrak sedang disiapkan Freelancer.").

### `POST /api/p/{token}/contract/approve`

Klien menyetujui Kontrak dengan mengetik namanya.

```json
{ "name": "Rina Kopi Senja" }
```

Sukses 200: `Project` dengan `contract.status` = `approved`, `approved_name`, dan `approved_at`. 409 bila Kontrak belum dikirim atau sudah disetujui.

### `POST /api/p/{token}/milestones/{milestone_id}/approve`

Klien menyetujui Milestone `submitted`. Milestone konsep (yang pertama, bila Kontrak punya lebih dari satu Milestone) sekaligus memilih satu gambar lewat tombol "Pilih" di preview:

```json
{ "selected_file_id": 42 }
```

Milestone lain mengirim `{}`. Sukses 200: sama dengan `GET /api/p/{token}`; Milestone itu `approved` dan terkunci, dengan satu Tagihan `unpaid` di `invoices`. Nominal Tagihan = harga × persen Milestone, dibulatkan ke bawah; sisa pembulatan masuk ke Milestone berikutnya sehingga total semua Tagihan Milestone sama dengan harga. Milestone berikutnya tetap bisa dikerjakan walau Tagihan ini belum dibayar.

- 400: Milestone konsep tanpa pilihan, gambar bukan milik Milestone itu, atau Milestone bukan konsep tetapi mengirim `selected_file_id`.
- 404: token salah atau Milestone bukan milik proyek ini.
- 409: Milestone belum dikirim, sudah disetujui, atau masih ada Paket Revisi yang belum `done` di Milestone itu.

### `POST /api/p/{token}/milestones/{milestone_id}/revision-rounds`

Klien mengirim satu Paket Revisi (kumpulan pin di gambar preview + catatan umum opsional) untuk Milestone berstatus `submitted`.

```json
{
  "pins": [
    { "file_id": 12, "x": 0.25, "y": 0.5, "comment": "Warna cokelat kurang gelap." }
  ],
  "note": "Sekalian desain stiker."
}
```

- Minimal satu pin atau catatan wajib diisi; koordinat `x` dan `y` berada di `0..1` pada gambar (`kind: "image"`) milik Milestone tersebut.
- Sukses 201: sama dengan `GET /api/p/{token}`; respons langsung kembali dengan status Paket Revisi `awaiting_label` sebelum Penjaga Scope selesai memberi saran label di latar belakang (`awaiting_label → awaiting_freelancer`). Rute Klien tidak pernah mengembalikan saran AI (`ai_label`, `ai_reason`, `ai_suggested_price`, `ai_note`).
- 400: tanpa pin maupun catatan, koordinat di luar `0..1`, atau `file_id` bukan gambar milik Milestone ini.
- 404: token salah atau Milestone bukan milik proyek ini.
- 409: Milestone bukan `submitted`, atau masih ada Paket Revisi yang belum `done` di Milestone itu.

### `POST /api/p/{token}/revision-rounds/{round_id}/respond`

Klien memilih Setuju (`"approved"`) atau Tolak (`"rejected"`) per Permintaan `out_of_scope` dan biaya Putaran tambahan (jika `extra_round_status` = `"pending"`).

```json
{
  "items": [{ "id": 102, "decision": "approved" }],
  "extra_round": "approved"
}
```

- `extra_round` wajib dikirim bila dan hanya bila Paket Revisi memiliki biaya Putaran tambahan (`extra_round_status` = `"pending"`).
- Bila minimal satu disetujui, terbentuk satu Addendum dan satu Tagihan (`unpaid`) yang menempel ke Milestone tempat Paket Revisi dikirim.
- Bila biaya Putaran tambahan ditolak, semua Permintaan `in_scope` pada paket itu ikut berstatus `rejected` dan Putaran tidak terpakai.
- Setelah paket `done`, Milestone kembali ke `in_progress`; Klien baru bisa menyetujui Milestone setelah Freelancer mengirim ulang Milestone.
- Sukses 200: sama dengan `GET /api/p/{token}`. 400 bila keputusan tidak valid/tidak lengkap; 404 bila token atau paket tidak ditemukan; 409 bila status paket bukan `awaiting_client`.

### `POST /api/p/{token}/milestones/{milestone_id}/payments`

Membuat satu Pembayaran QRIS (Midtrans Core API `payment_type: qris`) yang mengunci nominal atas semua Tagihan `unpaid` di Milestone tersebut (termasuk Tagihan Addendum yang menempel) yang belum terikat QR `pending`.

- Jika seluruh Tagihan `unpaid` di Milestone itu sudah terikat pada QR `pending`, mengembalikan `200` dengan data proyek saat ini (QR aktif yang sama).
- Jika muncul Tagihan baru setelah QR sebelumnya dibuat, nominal QR lama tidak berubah; memanggil rute ini lagi membuat QR baru hanya untuk Tagihan baru tersebut.
- Sukses 201 (baru dibuat) atau 200 (QR aktif sudah ada): sama dengan `GET /api/p/{token}`. 404 bila token atau Milestone tidak ditemukan; 409 bila tidak ada Tagihan yang perlu dibayar; 502 bila gateway Pembayaran gagal.

### `GET /api/p/{token}/payments/{payment_id}/qr`

Proxy same-origin untuk gambar kode QRIS milik Pembayaran proyek ini.

- Sukses `200`: byte gambar (`Content-Type: image/png` atau tipe gambar dari gateway).
- `404` bila token atau Pembayaran bukan milik proyek ini; `409` bila Kontrak masih `draft`; `502` bila gambar QRIS dari gateway gagal dimuat.

### `POST /api/p/{token}/payments/{payment_id}/simulate`

Khusus `PAYMENT_MODE=sandbox`: melunasi Pembayaran dan Tagihan yang terikat padanya melalui fungsi pelunasan yang sama dengan webhook Midtrans, serta mencatat `"Tagihan lunas"` ke Paket Bukti.

- Sukses 200: sama dengan `GET /api/p/{token}`.
- 404 bila `PAYMENT_MODE` bukan `sandbox`, token salah, atau Pembayaran bukan milik proyek ini.

## Paket Bukti

Rantai hash SHA-256 per proyek (`sha256(prev_hash || kind || payload_json || created_at)`). Bisa diakses oleh Freelancer pemilik proyek (lewat sesi login) dan Klien (lewat link `/p/{token}` tanpa login); pihak lain ditolak `401` atau `404`.

### `GET /api/projects/{id}/evidence`

Membaca metadata ringkas proyek dan seluruh linimasa peristiwa Paket Bukti berurutan berdasarkan `id`. Hanya Freelancer pemilik proyek.

- Sukses 200: `EvidencePackage`. 401 bila belum masuk; 404 bila proyek tidak ditemukan atau bukan milik Freelancer ini.

### `POST /api/projects/{id}/evidence/verify`

Menghitung ulang seluruh rantai hash proyek langsung di server dari baris pertama hingga terakhir di `evidence_logs`. Hanya Freelancer pemilik proyek.

- Sukses 200: `EvidenceVerification` (`valid: true` bila utuh, `valid: false` beserta `broken_event_id` bila ada baris yang diubah atau rantai terputus). 401/404 sama seperti `GET`.

### `GET /api/p/{token}/evidence`

Membaca Paket Bukti dari sisi Klien lewat link proyek tanpa login.

- Sukses 200: `EvidencePackage`. 404 bila token salah; 409 bila Kontrak masih `draft`.

### `POST /api/p/{token}/evidence/verify`

Menjalankan verifikasi ulang rantai hash proyek di server dari sisi Klien lewat link proyek tanpa login.

- Sukses 200: `EvidenceVerification`. 404 bila token salah; 409 bila Kontrak masih `draft`.

### `POST /api/p/{token}/files/{file_id}/download`

Membuat presigned URL berumur pendek (5 menit) untuk mengunduh file asli (`image` maupun `attachment`) setelah mengecek syarat unlock per proyek: Milestone final (dan seluruh Milestone Kontrak) berstatus `approved` serta semua Tagihan proyek berstatus `paid`.

- Sukses 200: `{ "url": "<presigned URL>", "expires_in_seconds": 300 }`.
- 404 bila token salah atau `file_id` bukan milik proyek ini.
- 409 bila syarat buka file asli belum terpenuhi.

## Webhook Pembayaran

### `POST /api/payments/midtrans/webhook`

Menerima notifikasi pelunasan dari Midtrans. Memverifikasi `signature_key` (`SHA512(order_id + status_code + gross_amount + MIDTRANS_SERVER_KEY)`) dan kecocokan nominal. Idempoten: notifikasi ganda tidak melunasi ulang dan tidak menulis duplikat `"Tagihan lunas"` ke Paket Bukti.

- Sukses 200: `{ "status": "ok" }`. 400 bila nominal tidak cocok; 401 bila signature salah; 404 bila `order_id` tidak ditemukan.

## Preview gambar

`preview_url` adalah presigned URL langsung ke object storage. Pakai sebagai `src` gambar biasa (`<img>`, tanpa cookie), dan ambil ulang data proyek bila halaman terbuka lebih dari 10 menit. Untuk file asli setelah `locked` menjadi `false`, panggil `POST /api/p/{token}/files/{file_id}/download` untuk mendapatkan presigned URL unduhan berumur pendek (5 menit).

## Status

- `contract.status`: `draft` → `sent` (Kirim kontrak) → `approved` (Klien setuju). `sent` → `draft` lewat Tarik kembali.
- `MilestoneView.status`: `in_progress` → `submitted` (Kirim milestone) → `approved` (Klien setuju; terkunci, Tagihan terbit).
- `RevisionRound.status`: `awaiting_label` → `awaiting_freelancer` (Penjaga Scope selesai / cadangan) → `awaiting_client` → `done`.
- `InvoiceView.status`: `unpaid` → `paid`.
- `PaymentView.status`: `pending` → `paid` (lewat webhook Midtrans atau `"Simulasikan bayar"` saat sandbox).

## Lain-lain

`GET /api/health` → 200 `{ "postgres": "ok", "garage": "ok" }`, atau 503 dengan `"gagal"` pada bagian yang mati.
