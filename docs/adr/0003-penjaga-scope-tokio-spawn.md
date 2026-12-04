# Penjaga Scope berjalan lewat tokio::spawn, bukan message broker

Setelah Paket Revisi tersimpan, API memanggil AI di task `tokio::spawn` dan Klien langsung melihat "Terkirim". Status disimpan di Postgres (`menunggu_label` dan seterusnya), bukan di antrean. Bebannya hanya satu panggilan per Paket Revisi di satu VPS, dan tim harus bisa menjelaskan setiap komponen, jadi Kafka, Redis, atau job queue tidak sepadan.

## Consequences

Task yang hilang saat API restart tidak diulang: saat start, API memberi label cadangan ke semua paket yang masih `menunggu_label`, sehingga alur tidak pernah macet.
