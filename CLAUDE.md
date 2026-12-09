@AGENTS.md

## Branching

- Jangan bercabang langsung dari `main` (merge ke `main` memicu deploy otomatis). Buat branch fitur dari branch integrasi sesuai area (`main` → `backend` → branch fitur, atau `main` → `frontend` → branch fitur), lalu merge ke branch integrasi tersebut sebelum ke `main`.
- Sebelum merge ke `main`, tanyakan dan pastikan dulu ke kontributor apakah memang ingin memperbarui produksi atau hanya menambah fitur kecil yang belum perlu di-deploy ulang (jika belum, merge ke `backend` atau `frontend`).
