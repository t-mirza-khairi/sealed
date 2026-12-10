/**
 * Pemetaan warna aksen resmi per tahap alur kerja Sealed di halaman aplikasi.
 * Dipakai bersama oleh /p/[token], /dashboard, dan /projects/[id].
 */

export const STAGE_KEYS = [
  "brief",
  "offer",
  "contract",
  "preview",
  "billing",
  "evidence",
] as const;

export type StageKey = (typeof STAGE_KEYS)[number];

export type BillingToneState = "none" | "unpaid" | "paid";

export type BillingStageTone = {
  state: BillingToneState;
  statusLabel: "Belum terbit" | "Belum lunas" | "Lunas";
  accentBorderClass: string;
  textClass: string;
  badgeClass: string;
};

const BILLING_TONES: Record<BillingToneState, BillingStageTone> = {
  none: {
    state: "none",
    statusLabel: "Belum terbit",
    accentBorderClass: "border-l-4 border-l-[#d2d2d7]",
    textClass: "text-[#48484d]",
    badgeClass: "border border-[#d2d2d7] bg-[#f5f5f7] text-[#48484d]",
  },
  unpaid: {
    state: "unpaid",
    statusLabel: "Belum lunas",
    accentBorderClass: "border-l-4 border-l-pending-amber-border",
    textClass: "text-pending-amber-text",
    badgeClass:
      "border border-pending-amber-border bg-pending-amber-bg text-pending-amber-text",
  },
  paid: {
    state: "paid",
    statusLabel: "Lunas",
    accentBorderClass: "border-l-4 border-l-verified-green-border",
    textClass: "text-verified-green-text",
    badgeClass:
      "border border-verified-green-border/30 bg-verified-green-bg text-verified-green-text",
  },
};

export type StageAccentMeta = {
  key: StageKey;
  label: string;
  accentHex: string;
  tintHex?: string;
  accentBorderClass: string;
  headerTintClass?: string;
  textClass: string;
  badgeClass: string;
};

export const STAGE_ACCENTS: Record<StageKey, StageAccentMeta> = {
  brief: {
    key: "brief",
    label: "Brief",
    accentHex: "#c4935c",
    tintHex: "#f8f3eb",
    accentBorderClass: "border-l-4 border-l-stage-brief-accent",
    headerTintClass: "bg-stage-brief-tint",
    textClass: "text-[#1d1d1f]",
    badgeClass:
      "border border-stage-brief-accent/60 bg-stage-brief-tint text-[#1d1d1f]",
  },
  offer: {
    key: "offer",
    label: "Penawaran",
    accentHex: "#dcc49c",
    accentBorderClass: "border-l-4 border-l-stage-offer-border",
    textClass: "text-[#1d1d1f]",
    badgeClass: "border border-stage-offer-border bg-[#fbfbfd] text-[#1d1d1f]",
  },
  contract: {
    key: "contract",
    label: "Kontrak & Addendum",
    accentHex: "#0051a8",
    tintHex: "#eef4fc",
    accentBorderClass: "border-l-4 border-l-stage-contract-accent",
    headerTintClass: "bg-stage-contract-tint",
    textClass: "text-stage-contract-accent",
    badgeClass:
      "border border-stage-contract-accent/30 bg-stage-contract-tint text-stage-contract-accent",
  },
  preview: {
    key: "preview",
    label: "Preview & Putaran",
    accentHex: "#11786c",
    accentBorderClass: "border-l-4 border-l-stage-preview-accent",
    textClass: "text-stage-preview-accent",
    badgeClass:
      "border border-stage-preview-accent/30 bg-white text-stage-preview-accent",
  },
  billing: {
    key: "billing",
    label: "Tagihan & Pembayaran",
    accentHex: "#d97706",
    accentBorderClass: BILLING_TONES.unpaid.accentBorderClass,
    textClass: BILLING_TONES.unpaid.textClass,
    badgeClass: BILLING_TONES.unpaid.badgeClass,
  },
  evidence: {
    key: "evidence",
    label: "Paket Bukti",
    accentHex: "#bccde3",
    tintHex: "#f3f6fa",
    accentBorderClass: "border-l-4 border-l-stage-evidence-accent",
    headerTintClass: "bg-stage-evidence-tint",
    textClass: "text-[#1d1d1f]",
    badgeClass:
      "border border-stage-evidence-accent bg-stage-evidence-tint text-[#1d1d1f]",
  },
};

/**
 * Mengembalikan pasangan token status Tagihan/Pembayaran:
 * netral saat belum ada Tagihan terbit, pending-amber saat belum lunas, verified-green saat lunas.
 */
export function getBillingStageTone(state: BillingToneState): BillingStageTone {
  return BILLING_TONES[state];
}
