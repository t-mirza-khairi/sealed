# Object storage memakai Garage, bukan MinIO atau RustFS

File asli dan preview disimpan di Garage satu node (`replication_factor = 1`) di VPS yang sama. RustFS lebih mirip MinIO (kredensial dari env, console), tetapi masih muda; Garage sudah stabil di rilis 1.x dan ringan di RAM, sedangkan web harus hidup tanpa gangguan sampai Januari 2027.

## Consequences

- Client S3 memakai path-style dan region `garage`.
- Garage tidak membuat bucket dan kunci dari env, jadi ada skrip bootstrap idempoten (`layout assign` + `layout apply`, `bucket create`, `key create`, `bucket allow`) yang dijalankan sebelum API dipakai.
- Endpoint S3 diekspos lewat Caddy di host publik, dan API menandatangani presigned URL dengan host publik itu karena signature SigV4 mengikat host.
