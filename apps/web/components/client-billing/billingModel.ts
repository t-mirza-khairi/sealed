import {
  STAGE_ACCENTS,
  getBillingStageTone,
  type BillingToneState,
  type StageKey,
} from "../stageAccent.ts";
import type {
  ClientMilestoneView,
  ClientProjectView,
  ClientRevisionRoundView,
  InvoiceView,
  PaymentView,
} from "./types.ts";

export const SANDBOX_NOTICE = "Mode uji (sandbox), tidak ada uang sungguhan";

export const MILESTONE_STATUS_LABELS: Record<string, string> = {
  in_progress: "Sedang dikerjakan",
  submitted: "Menunggu tinjauan",
  approved: "Disetujui",
};

export function extractApiErrorMessage(body: unknown, fallback: string): string {
  if (body && typeof body === "object") {
    const record = body as Record<string, unknown>;
    if (typeof record.message === "string" && record.message.trim().length > 0) {
      return record.message;
    }
  }
  return fallback;
}

export const MAX_CONTRACT_APPROVAL_NAME_CHARS = 100;

export const CONTRACT_APPROVAL_COPY = {
  fieldLabel: "Ketik nama lengkap untuk menyetujui Kontrak",
  lockNotice:
    "Setelah disetujui, Kontrak terkunci dan Freelancer dapat mulai mengerjakan Milestone pertama. Tagihan terbit setelah Anda menyetujui tiap Milestone dan dibayar langsung lewat QRIS.",
  submitButton: "Setujui Kontrak",
  submittingButton: "Menyetujui...",
  lockedBadge: "Terkunci",
  approvedTitle: "Kontrak telah disetujui dan terkunci",
} as const;

export type ContractApprovalNameValidation =
  | { ok: true; name: string }
  | { ok: false; message: string };

export function validateContractApprovalName(
  rawName: string,
): ContractApprovalNameValidation {
  const trimmed = rawName.trim();
  if (trimmed.length === 0) {
    return {
      ok: false,
      message: "Ketik nama Anda untuk menyetujui Kontrak.",
    };
  }
  if ([...trimmed].length > MAX_CONTRACT_APPROVAL_NAME_CHARS) {
    return {
      ok: false,
      message: `Nama persetujuan maksimal ${MAX_CONTRACT_APPROVAL_NAME_CHARS} karakter.`,
    };
  }
  return { ok: true, name: trimmed };
}

export const BILLING_COPY = {
  pageTitle: "Tagihan",
  sandboxNotice: SANDBOX_NOTICE,
  paidStatLabel: "Sudah lunas",
  remainingStatLabel: "Sisa Tagihan",
  filesHeading: "File asli proyek",
  filesLockedBadge: "Terkunci",
  filesUnlockedBadge: "Siap diunduh",
  filesLockedHint: "Terbuka otomatis setelah semua Tagihan lunas.",
  evidenceHeading: "Paket Bukti Terbaru",
  evidenceSeeAll: "Lihat rantai",
  simulateButton: "Simulasikan bayar",
  saveQrButton: "Simpan QRIS",
  checkStatusButton: "Cek status",
  howToPayLabel: "Cara bayar",
  createQrButton: "Bayar via QRIS",
  createSeparateQrButton: "Buat QRIS",
  lockedNominalLabel: "Nominal terkunci",
  unlockedHeading: "Semua Tagihan lunas",
  unlockedSubtitle: "Milestone final disetujui dan seluruh Tagihan proyek sudah lunas",
  viewMilestoneFilesLabel: "Lihat berkas di Milestone",
  privateLinkFooter: "Akses langsung tanpa akun",
} as const;

export function isSandboxMode(paymentMode: string): boolean {
  return paymentMode === "sandbox";
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatWibTimestamp(iso: string | null): string {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  const formatted = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(parsed);
  return `${formatted} WIB`;
}

export function formatShortOrderCode(orderId: string): string {
  const parts = orderId.trim().split("-");
  const tail = parts[parts.length - 1] || orderId.trim();
  return `QR #${tail}`;
}

export function deriveProjectMonogram(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "PR";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function extractFileExtension(fileName: string): string {
  const clean = fileName.trim();
  const dot = clean.lastIndexOf(".");
  if (dot <= 0 || dot === clean.length - 1) return "FILE";
  return clean.slice(dot + 1, dot + 5).toUpperCase();
}

export type MilestoneBillingSummary = {
  totalAmount: number;
  paidAmount: number;
  pendingQrAmount: number;
  unboundAmount: number;
  unboundInvoices: InvoiceView[];
  pendingPayments: PaymentView[];
  paidPayments: PaymentView[];
  invoiceQrTagById: Map<number, string>;
  allPaid: boolean;
};

export function summarizeMilestoneBilling(
  ms: ClientMilestoneView,
): MilestoneBillingSummary {
  const pendingPayments = ms.payments.filter((p) => p.status === "pending");
  const paidPayments = ms.payments.filter((p) => p.status === "paid");

  const invoiceQrTagById = new Map<number, string>();
  const boundPendingIds = new Set<number>();
  for (const payment of pendingPayments) {
    const shortTag = formatShortOrderCode(payment.order_id);
    for (const invId of payment.invoice_ids) {
      boundPendingIds.add(invId);
      invoiceQrTagById.set(invId, shortTag);
    }
  }

  const unboundInvoices = ms.invoices.filter(
    (inv) => inv.status === "unpaid" && !boundPendingIds.has(inv.id),
  );

  const totalAmount = ms.invoices.reduce((sum, inv) => sum + inv.amount, 0);
  const paidAmount = ms.invoices
    .filter((inv) => inv.status === "paid")
    .reduce((sum, inv) => sum + inv.amount, 0);
  const pendingQrAmount = pendingPayments.reduce((sum, p) => sum + p.amount, 0);
  const unboundAmount = unboundInvoices.reduce((sum, inv) => sum + inv.amount, 0);

  return {
    totalAmount,
    paidAmount,
    pendingQrAmount,
    unboundAmount,
    unboundInvoices,
    pendingPayments,
    paidPayments,
    invoiceQrTagById,
    allPaid: ms.invoices.length > 0 && ms.invoices.every((inv) => inv.status === "paid"),
  };
}

export type ProjectBillingSummary = {
  totalBilled: number;
  totalPaid: number;
  totalRemaining: number;
  activeQrCount: number;
  completedSteps: number;
  totalSteps: number;
  allFinalApprovedAndPaid: boolean;
};

export function summarizeProjectBilling(
  project: ClientProjectView,
): ProjectBillingSummary {
  const allInvoices = project.milestones.flatMap((m) => m.invoices);
  const totalBilled = allInvoices.reduce((sum, inv) => sum + inv.amount, 0);
  const totalPaid = allInvoices
    .filter((inv) => inv.status === "paid")
    .reduce((sum, inv) => sum + inv.amount, 0);
  const totalRemaining = totalBilled - totalPaid;
  const activeQrCount = project.milestones
    .flatMap((m) => m.payments)
    .filter((p) => p.status === "pending").length;

  const totalSteps = 1 + project.milestones.length;
  const completedSteps =
    (project.contract.status === "approved" ? 1 : 0) +
    project.milestones.filter((m) => m.status === "approved").length;

  const allFinalApprovedAndPaid =
    project.milestones.length > 0 &&
    project.milestones.every((m) => m.status === "approved") &&
    allInvoices.length > 0 &&
    allInvoices.every((inv) => inv.status === "paid");

  return {
    totalBilled,
    totalPaid,
    totalRemaining,
    activeQrCount,
    completedSteps,
    totalSteps,
    allFinalApprovedAndPaid,
  };
}

export function resolveClientBillingNavState(
  summary: ProjectBillingSummary,
  totalInvoicesCount: number,
): { badge: string; done: boolean; pending: boolean; tone: BillingToneState } {
  if (totalInvoicesCount === 0) {
    return { badge: "0", done: false, pending: false, tone: "none" };
  }
  if (summary.totalRemaining === 0) {
    return { badge: "Lunas", done: true, pending: false, tone: "paid" };
  }
  if (summary.activeQrCount > 0) {
    return {
      badge: `${summary.activeQrCount} QR`,
      done: false,
      pending: true,
      tone: "unpaid",
    };
  }
  return { badge: "Belum lunas", done: false, pending: true, tone: "unpaid" };
}

export type EvidenceTimelineEntry = {
  id: string;
  kind: "invoice_paid" | "addendum_approved" | "contract_approved";
  title: string;
  timeLabel: string;
  codeTag: string;
  timestampMs: number;
};

export function deriveEvidenceTimeline(
  project: ClientProjectView,
): EvidenceTimelineEntry[] {
  const entries: EvidenceTimelineEntry[] = [];

  for (const ms of project.milestones) {
    for (const pay of ms.payments) {
      if (pay.status === "paid" && pay.paid_at) {
        const msTime = Date.parse(pay.paid_at) || 0;
        entries.push({
          id: `pay-${pay.id}`,
          kind: "invoice_paid",
          title: `Tagihan lunas · ${ms.title} (${formatRupiah(pay.amount)})`,
          timeLabel: formatWibTimestamp(pay.paid_at),
          codeTag: formatShortOrderCode(pay.order_id),
          timestampMs: msTime,
        });
      }
    }
    for (const add of ms.addendums) {
      const msTime = Date.parse(add.created_at) || 0;
      entries.push({
        id: `add-${add.id}`,
        kind: "addendum_approved",
        title: `Addendum #${add.id} disetujui (${formatRupiah(add.total_amount)})`,
        timeLabel: formatWibTimestamp(add.created_at),
        codeTag: ms.title,
        timestampMs: msTime,
      });
    }
  }

  if (project.contract.approved_at) {
    const msTime = Date.parse(project.contract.approved_at) || 0;
    const approver = project.contract.approved_name ?? project.client_name;
    entries.push({
      id: "contract-approved",
      kind: "contract_approved",
      title: `Kontrak disetujui atas nama ${approver}`,
      timeLabel: formatWibTimestamp(project.contract.approved_at),
      codeTag: "Terkunci",
      timestampMs: msTime,
    });
  }

  return entries.sort((a, b) => b.timestampMs - a.timestampMs);
}

export type RevisionQuotaStatus = "none" | "ok" | "low" | "exhausted";

export function classifyRevisionQuota(
  remaining: number,
  total: number,
): { status: RevisionQuotaStatus; label: string | null } {
  if (total <= 0) {
    return { status: "none", label: null };
  }
  const clampedRemaining = Math.max(0, remaining);
  if (clampedRemaining === 0) {
    return { status: "exhausted", label: "Putaran habis" };
  }
  if (clampedRemaining === 1) {
    return { status: "low", label: "Putaran hampir habis (sisa 1)" };
  }
  return { status: "ok", label: null };
}

export function isRevisionRoundPending(round: ClientRevisionRoundView): boolean {
  if (
    round.status === "awaiting_label" ||
    round.status === "awaiting_freelancer" ||
    round.status === "awaiting_client"
  ) {
    return true;
  }
  if (round.extra_round_status === "pending" || round.extra_round_status === "awaiting_client") {
    return true;
  }
  return round.items.some(
    (item) =>
      item.status === "pending" ||
      item.status === "awaiting_label" ||
      item.status === "awaiting_freelancer" ||
      item.status === "awaiting_client",
  );
}

export function formatRevisionRoundStatusLabel(round: ClientRevisionRoundView): string {
  if (round.status === "awaiting_client" || round.extra_round_status === "awaiting_client") {
    return "Permintaan menunggu jawaban";
  }
  if (round.status === "awaiting_label" || round.status === "awaiting_freelancer") {
    return "Permintaan menunggu konfirmasi Freelancer";
  }
  if (round.status === "done") {
    return "Selesai";
  }
  return isRevisionRoundPending(round) ? "Permintaan menunggu jawaban" : round.status;
}

export type ClientTabStageAccent = {
  stageKey: StageKey;
  label: string;
  accentBorderClass: string;
  textClass: string;
  badgeClass: string;
};

export type ClientTabKey = "kontrak" | "tagihan" | "paket-bukti" | `milestone-${number}`;

const STATIC_TAB_STAGE_KEY: Record<"kontrak" | "paket-bukti", "contract" | "evidence"> = {
  kontrak: "contract",
  "paket-bukti": "evidence",
};

export function resolveClientTabStage(
  tabKey: ClientTabKey,
  billingState: BillingToneState,
): ClientTabStageAccent {
  if (tabKey === "tagihan") {
    const billingTone = getBillingStageTone(billingState);
    return {
      stageKey: "billing",
      label: STAGE_ACCENTS.billing.label,
      accentBorderClass: billingTone.accentBorderClass,
      textClass: billingTone.textClass,
      badgeClass: billingTone.badgeClass,
    };
  }
  const stageKey =
    tabKey === "kontrak" || tabKey === "paket-bukti"
      ? STATIC_TAB_STAGE_KEY[tabKey]
      : "preview";
  const { label, accentBorderClass, textClass, badgeClass } = STAGE_ACCENTS[stageKey];
  return { stageKey, label, accentBorderClass, textClass, badgeClass };
}

export function isRevisionItemPending(status: string): boolean {
  return (
    status === "pending" ||
    status === "awaiting_label" ||
    status === "awaiting_freelancer" ||
    status === "awaiting_client"
  );
}

export function resolveLowRevisionBadge(
  project: ClientProjectView,
  allFinalApprovedAndPaid: boolean,
): string | null {
  if (allFinalApprovedAndPaid || project.contract.status !== "approved") return null;
  const state = classifyRevisionQuota(
    project.remaining_revision_quota,
    project.contract.revision_quota,
  );
  return state.status === "low" || state.status === "exhausted" ? state.label : null;
}

export function clientProjectSectionHref(token: string, tabKey: ClientTabKey): string {
  const base = `/p/${encodeURIComponent(token)}`;
  if (tabKey.startsWith("milestone-")) {
    return `${base}/milestone/${tabKey.slice("milestone-".length)}`;
  }
  return `${base}/${tabKey}`;
}

export function resolveClientTabFromPathname(
  pathname: string,
  token: string,
): ClientTabKey | null {
  const clean = pathname.replace(/\/+$/, "");
  const prefixes = [`/p/${encodeURIComponent(token)}`, `/p/${token}`];
  const prefix = prefixes.find((p) => clean.startsWith(`${p}/`));
  if (!prefix) return null;
  const rest = clean.slice(prefix.length + 1);
  if (rest === "kontrak" || rest === "tagihan" || rest === "paket-bukti") {
    return rest;
  }
  const msMatch = rest.match(/^milestone\/([1-9]\d*)$/);
  return msMatch ? `milestone-${Number(msMatch[1])}` : null;
}

export function resolveDefaultClientTab(project: ClientProjectView): ClientTabKey {
  const hasInvoices = project.milestones.some((m) => m.invoices.length > 0);
  if (hasInvoices) return "tagihan";
  if (project.contract.status === "sent") return "kontrak";
  const submittedMs = project.milestones.find((m) => m.status === "submitted");
  if (submittedMs) return `milestone-${submittedMs.id}`;
  return "tagihan";
}

export function resolveClientTabRedirect(
  token: string,
  project: ClientProjectView,
  legacyTab?: string,
): { kind: "permanent" | "default"; href: string } {
  if (legacyTab === "kontrak" || legacyTab === "tagihan" || legacyTab === "paket-bukti") {
    return { kind: "permanent", href: clientProjectSectionHref(token, legacyTab) };
  }
  const msMatch = legacyTab?.match(/^milestone-([1-9]\d*)$/);
  if (msMatch) {
    const id = Number(msMatch[1]);
    if (project.milestones.some((m) => m.id === id)) {
      return { kind: "permanent", href: clientProjectSectionHref(token, `milestone-${id}`) };
    }
  }
  return { kind: "default", href: clientProjectSectionHref(token, resolveDefaultClientTab(project)) };
}
