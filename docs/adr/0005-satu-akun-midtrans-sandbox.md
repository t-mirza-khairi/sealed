# Satu akun Midtrans sandbox untuk lomba, model produksi sub-akun per Freelancer

Semua Pembayaran di lomba memakai satu akun Midtrans sandbox, karena mode produksi butuh verifikasi merchant yang tidak sempat selesai sebelum tenggat. Versi produksi memakai sub-akun atau split per Freelancer sehingga dana tidak pernah singgah di rekening Sealed. Sealed tidak boleh terlihat sebagai escrow (anti-tujuan di dokumen desain).

## Consequences

- UI tidak menampilkan saldo, dompet, atau dana ditahan; README dan video menjelaskan model sub-akun.
- Tombol "Simulasikan bayar" hanya ada saat `PAYMENT_MODE=sandbox` dan memakai fungsi pelunasan yang sama dengan webhook.
