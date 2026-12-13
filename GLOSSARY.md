# Sealed

Web app yang menjaga kesepakatan antara freelancer kreatif lokal dan klien, dari brief sampai lunas.

## Pihak

**Klien**:
Pihak yang memesan pekerjaan. Semua aksinya di proyek terjadi lewat link proyek, baik ia punya akun maupun tidak.
_Avoid_: pemegang link, pembeli, UMKM (sebagai istilah peran)

**Freelancer**:
Pihak yang mengerjakan proyek dan selalu punya akun.
_Avoid_: kreator, vendor

**Peran**:
Freelancer atau Klien. Setiap akun punya satu Peran yang dipilih sekali setelah mendaftar dan tidak bisa diganti; orang yang butuh keduanya membuat akun kedua.
_Avoid_: role, tipe akun, mode

## Papan Brief

**Brief**:
Kebutuhan pekerjaan yang diposting Klien di Papan agar Freelancer bisa menawar. Brief tertutup begitu Klien memilih satu Penawaran.
_Avoid_: lowongan, job, request

**Gambar referensi**:
Gambar contoh (logo lama, moodboard, foto produk) yang dilampirkan Klien pada Brief, paling banyak 3. Terlihat oleh semua Freelancer di Papan Brief dan tidak diperiksa AI.
_Avoid_: lampiran, attachment, foto Brief

**Kategori**:
Jenis pekerjaan kreatif yang dipilih di Brief, profil Freelancer, dan Proyek, dan menentukan isi default butir scope Kontrak. Kategori bisa ditambah pengguna dan hanya dinonaktifkan, tidak dihapus.
_Avoid_: jenis jasa, tag, layanan

**Penawaran**:
Usulan harga, durasi, dan kuota Putaran dari Freelancer untuk satu Brief.
_Avoid_: bid, offer (di UI), proposal

## Kesepakatan

**Kontrak**:
Kesepakatan awal proyek: 8 butir scope, milestone, dan kuota Putaran. Kontrak terkunci setelah Klien menyetujuinya.
_Avoid_: kesepakatan, scope (sebagai nama dokumen)

**Addendum**:
Perubahan atas Kontrak yang lahir dari respons Klien terhadap satu Paket Revisi, dan hanya ada jika Klien menyetujui minimal satu item. Addendum menempel ke Milestone tempat Paket Revisi itu dikirim.
_Avoid_: amandemen, perubahan kontrak

## Revisi

**Permintaan**:
Satu pin di gambar preview atau satu catatan umum dari Klien.
_Avoid_: item, pin (sebagai istilah umum), revisi

**Paket Revisi**:
Kumpulan Permintaan yang dikirim Klien sekaligus untuk satu Milestone yang belum disetujui. Pin-nya boleh tersebar di beberapa file dalam Milestone itu.
_Avoid_: revisi, ronde

**Putaran**:
Satuan kuota revisi. Satu Paket Revisi memakai paling banyak satu Putaran. Kuota dihitung per proyek.
_Avoid_: kuota (sebagai satuan), revisi

**Dalam scope / Di luar scope**:
Label final setiap Permintaan. Dalam scope berarti perbaikan atas hal yang sudah disepakati. Di luar scope berarti pekerjaan baru yang butuh Addendum.
_Avoid_: revisi (sebagai label), di_luar_kesepakatan

## Pekerjaan dan pembayaran

**Milestone**:
Tahap pekerjaan di Kontrak yang punya satu Tagihan. Milestone terkunci setelah Klien menyetujuinya.
_Avoid_: tahap, fase

**Tagihan**:
Kewajiban bayar atas satu Milestone atau satu Addendum.
_Avoid_: invoice (di UI), bill

**Pembayaran**:
Satu transaksi QRIS yang melunasi semua Tagihan milik satu Milestone, termasuk Tagihan Addendum yang menempel padanya.
_Avoid_: order, transaksi, payment

**Ditolak**:
Status Permintaan yang tidak disetujui Klien, baik pekerjaan di luar scope maupun Permintaan dalam scope yang biaya Putaran tambahannya ditolak. Freelancer tidak wajib mengerjakannya.
_Avoid_: dibatalkan

**Penjaga Scope**:
Penelaah berbasis AI yang memberi saran label **Dalam scope** atau **Di luar scope**, alasan, serta usulan harga untuk setiap **Permintaan** dalam **Paket Revisi** sebelum dikonfirmasi **Freelancer**.
_Avoid_: AI guard, scope reviewer

## Bukti

**Paket Bukti**:
Linimasa peristiwa penting satu proyek yang saling terkait lewat hash, sehingga perubahan di belakang bisa ketahuan. Setiap proyek punya rantainya sendiri.
_Avoid_: audit log, evidence log (di UI), riwayat

## Demo

**Salinan Demo**:
Satu set data contoh milik satu pengunjung (akun Klien, tiga akun Freelancer, dan Brief dengan 3 Penawaran), dibuat oleh fungsi yang sama dengan data seed, sehingga pengunjung tidak saling bertabrakan. Akun seed juga satu Salinan Demo, tetapi permanen.
_Avoid_: sandbox (itu mode pembayaran), clone, demo project
