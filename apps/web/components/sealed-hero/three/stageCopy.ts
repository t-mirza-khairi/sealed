export const DEMO_QR_PAYLOAD = "SEALED-DEMO-INV-0001";

export const ADDENDUM_CONTENT = {
  label: "Addendum #1",
  title: "Desain stiker",
  amount: 150_000,
  amountLabel: "+ Rp150.000",
  approvedLabel: "Disetujui Klien",
} as const;

export const INVOICE_CONTENT = {
  label: "Pembayaran · QRIS",
  totalAmount: 750_000,
  totalLabel: "Rp750.000",
  items: [
    { label: "Tagihan Milestone 2", amount: 600_000, amountLabel: "Rp600.000" },
    { label: "Tagihan Addendum #1", amount: 150_000, amountLabel: "Rp150.000" },
  ],
  stampLabel: "Lunas",
} as const;

export const EVIDENCE_CONTENT = {
  title: "Paket Bukti",
  subtitle: "Kontrak, Addendum, Pembayaran",
} as const;
