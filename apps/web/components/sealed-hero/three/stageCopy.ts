export const DEMO_QR_PAYLOAD = "SEALED-DEMO-INV-0001";

export const BRIEF_CONTENT = {
  eyebrow: "Brief · Papan Brief",
  title: "Logo kedai Kopi Senja",
  needsHeading: "Kebutuhan pekerjaan",
  needsLabel: "KEBUTUHAN",
  needs: ["Logo untuk kedai kopi", "File PNG dan SVG", "Palet warna brand"],
  budget: 1_200_000,
  budgetLabel: "Anggaran Rp1.200.000 · 7 hari",
  client: "Klien: UMKM, Semarang",
  tag: "BRIEF",
  board: "Papan Brief",
  openLabel: "Terbuka",
  status: "Terbuka untuk penawaran",
  budgetHeading: "Anggaran",
  deadline: "Tenggat 7 hari",
  clientName: "Kopi Senja",
  clientInitials: "KS",
  clientCity: "Semarang",
  clientMeta: "UMKM · Semarang",
  notePrefix: "Catatan:",
  note: "Suka nuansa senja yang hangat",
} as const;

export const OFFERS_CONTENT = {
  label: "Penawaran",
  offers: [
    { amount: 1_400_000, priceLabel: "Rp1.400.000", rounds: "2 Putaran", picked: false },
    { amount: 1_200_000, priceLabel: "Rp1.200.000", rounds: "3 Putaran", picked: true },
    { amount: 950_000, priceLabel: "Rp950.000", rounds: "1 Putaran", picked: false },
  ],
} as const;

export const CONTRACT_CONTENT = {
  letterhead: "Sealed",
  reference: "No. KS-0001",
  title: "Kontrak",
  project: "Logo Kopi Senja",
  scopeHeading: "Pasal 1 · Butir scope",
  scope: ["3 konsep awal logo", "File PNG dan SVG", "Palet warna brand"],
  moreScope: "+ 5 butir lain",
  revisionQuota: "Pasal 2 · Kuota 3 Putaran",
  milestones: "Pasal 3 · 2 Milestone",
  signatures: [
    { role: "Freelancer", name: "Raka Pratama", seed: 7 },
    { role: "Klien", name: "Kopi Senja", seed: 23 },
  ],
  stampLabel: "Terkunci",
} as const;

export const ADDENDUM_CONTENT = {
  label: "Addendum #1",
  title: "Desain stiker",
  amount: 150_000,
  amountLabel: "+ Rp150.000",
  approvedLabel: "Disetujui Klien",
} as const;

export const INVOICE_CONTENT = {
  merchant: "Sealed",
  label: "Pembayaran · QRIS",
  project: CONTRACT_CONTENT.project,
  totalRowLabel: "Total",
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
