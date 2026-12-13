"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FolderOpen,
  Lock,
  PenLine,
  QrCode,
  Receipt,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { STAGE_ACCENTS, getBillingStageTone } from "@/components/stageAccent";
import {
  BILLING_COPY,
  SANDBOX_NOTICE,
  clientProjectSectionHref,
  deriveEvidenceTimeline,
  extractApiErrorMessage,
  extractFileExtension,
  formatRupiah,
  formatShortOrderCode,
  formatWibTimestamp,
  isSandboxMode,
  summarizeMilestoneBilling,
  summarizeProjectBilling,
} from "./billingModel";
import type { ClientMilestoneView, ClientProjectView, FileView, PaymentView } from "./types";
import { categoryLabel as labelOf } from "../category/categoryModel";
import { useCategories } from "../category/useCategories";

type BillingWorkspaceProps = {
  token: string;
  project: ClientProjectView;
  onProjectUpdate: (next: ClientProjectView) => void;
};

const FORMAT_BADGE_CLASSES: Record<string, string> = {
  SVG: "border-[#4ad0be] bg-[#eefaf8] text-[#11786c]",
  PDF: "border-[#e5c2c2] bg-[#fdf2f2] text-[#991b1b]",
};

function formatBadgeClass(ext: string): string {
  return FORMAT_BADGE_CLASSES[ext] ?? "border-[#d2d2d7] bg-[#f5f5f7] text-[#48484d]";
}

function SandboxNoticePill() {
  return (
    <p className="inline-block rounded-full border border-pending-amber-border bg-pending-amber-bg px-3 py-1.5 text-xs font-medium text-pending-amber-text">
      {SANDBOX_NOTICE}
    </p>
  );
}

function QrTagChip({ label }: { label: string }) {
  return (
    <span className="rounded-full bg-[#eefaf8] px-2.5 py-0.5 text-xs font-medium text-[#11786c]">
      {label}
    </span>
  );
}

function ProjectFilesList({ files, unlocked }: { files: FileView[]; unlocked: boolean }) {
  return (
    <ul className="w-full space-y-2.5 text-left">
      {files.map((file) => {
        const ext = extractFileExtension(file.name);
        return (
          <li key={file.id} className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className={`inline-flex h-6 min-w-10 shrink-0 items-center justify-center rounded-md border px-1.5 font-mono text-[11px] font-bold ${formatBadgeClass(ext)}`}
              >
                {ext}
              </span>
              <span className="truncate text-[13px] font-medium text-[#1d1d1f]">
                {file.name}
              </span>
            </div>
            {unlocked ? (
              <CheckCircle2 size={15} className="shrink-0 text-[#3b6d11]" aria-hidden />
            ) : (
              <span className="shrink-0 text-xs text-[#6e6e73]">
                {file.locked ? "Terkunci" : "Siap"}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function pickInitialMilestoneId(milestones: ClientMilestoneView[]): number | null {
  const withAction = milestones.find((ms) => {
    const s = summarizeMilestoneBilling(ms);
    return s.pendingPayments.length > 0 || s.unboundInvoices.length > 0;
  });
  if (withAction) return withAction.id;
  const withInvoices = milestones.find((ms) => ms.invoices.length > 0);
  return withInvoices?.id ?? milestones[0]?.id ?? null;
}

export function BillingWorkspace({
  token,
  project,
  onProjectUpdate,
}: BillingWorkspaceProps) {
  const [categories] = useCategories();
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<number | null>(() =>
    pickInitialMilestoneId(project.milestones),
  );
  const [selectedPaymentId, setSelectedPaymentId] = useState<number | null>(null);
  const [expandedAddendums, setExpandedAddendums] = useState<Record<number, boolean>>({});
  const [howToPayOpen, setHowToPayOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<"create_qr" | "simulate" | "refresh" | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);
  const [qrImageErrors, setQrImageErrors] = useState<Record<number, boolean>>({});
  const [fallbackQrUrls, setFallbackQrUrls] = useState<Record<number, string>>({});
  const qrImgRef = useRef<HTMLImageElement>(null);

  const isSandbox = isSandboxMode(project.payment_mode);
  const projectSummary = summarizeProjectBilling(project);
  const timeline = deriveEvidenceTimeline(project);

  const activeMilestone =
    project.milestones.find((m) => m.id === selectedMilestoneId) ??
    project.milestones.find((m) => m.invoices.length > 0) ??
    project.milestones[0] ??
    null;

  const activeSummary = activeMilestone ? summarizeMilestoneBilling(activeMilestone) : null;
  const activePayment =
    activeSummary?.pendingPayments.find((p) => p.id === selectedPaymentId) ??
    activeSummary?.pendingPayments[0] ??
    null;
  const activeQrProxyUrl = activePayment
    ? `/api/p/${encodeURIComponent(token)}/payments/${activePayment.id}/qr`
    : null;

  useEffect(() => {
    if (!activePayment) return;
    const img = qrImgRef.current;
    if (img && img.complete && img.naturalWidth === 0 && !qrImageErrors[activePayment.id]) {
      setQrImageErrors((prev) => ({ ...prev, [activePayment.id]: true }));
    }
  }, [activePayment, qrImageErrors]);

  useEffect(() => {
    if (!activePayment || !isSandbox || !qrImageErrors[activePayment.id]) return;
    if (fallbackQrUrls[activePayment.id]) return;
    let alive = true;
    const payload = `SEALED-SANDBOX|${activePayment.order_id}|IDR|${activePayment.amount}`;
    QRCode.toDataURL(payload, {
      margin: 1,
      errorCorrectionLevel: "M",
      width: 240,
      color: { dark: "#1d1d1f", light: "#ffffff" },
    })
      .then((url) => {
        if (alive) {
          setFallbackQrUrls((prev) => ({ ...prev, [activePayment.id]: url }));
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [activePayment, fallbackQrUrls, isSandbox, qrImageErrors]);

  const allFiles = project.milestones.flatMap((ms) => ms.files);
  const visibleFiles = allFiles.slice(0, 4);
  const extraFileCount = Math.max(0, allFiles.length - visibleFiles.length);
  const lastMilestone = project.milestones[project.milestones.length - 1];

  async function postAndSync(
    url: string,
    action: "create_qr" | "simulate",
    successNotice: string,
    fallbackError: string,
  ): Promise<ClientProjectView | null> {
    setBusyAction(action);
    setErrorMessage(null);
    try {
      const res = await fetch(url, { method: "POST" });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMessage(extractApiErrorMessage(data, fallbackError));
        return null;
      }
      const next = data as ClientProjectView;
      onProjectUpdate(next);
      setLiveAnnouncement(successNotice);
      return next;
    } catch {
      setErrorMessage("Gagal terhubung ke server. Periksa koneksi lalu coba lagi.");
      return null;
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCreateQris(milestoneId: number) {
    const prevIds = new Set(
      project.milestones
        .find((m) => m.id === milestoneId)
        ?.payments.map((p) => p.id) ?? [],
    );
    setSelectedMilestoneId(milestoneId);
    const next = await postAndSync(
      `/api/p/${encodeURIComponent(token)}/milestones/${milestoneId}/payments`,
      "create_qr",
      "QRIS siap dipindai. Nominal telah dikunci.",
      "Gagal membuat QRIS. Silakan coba lagi.",
    );
    if (next) {
      const created = next.milestones
        .find((m) => m.id === milestoneId)
        ?.payments.find((p) => p.status === "pending" && !prevIds.has(p.id));
      if (created) setSelectedPaymentId(created.id);
    }
  }

  async function handleSimulatePay(paymentId: number) {
    if (!isSandbox) return;
    await postAndSync(
      `/api/p/${encodeURIComponent(token)}/payments/${paymentId}/simulate`,
      "simulate",
      "Tagihan lunas dan tercatat di Paket Bukti.",
      "Simulasi pembayaran gagal diproses.",
    );
  }

  async function handleRefreshStatus() {
    setBusyAction("refresh");
    setErrorMessage(null);
    try {
      const res = await fetch(`/api/p/${encodeURIComponent(token)}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMessage(extractApiErrorMessage(data, "Gagal memeriksa status Pembayaran."));
        return;
      }
      onProjectUpdate(data as ClientProjectView);
      setQrImageErrors({});
      setLiveAnnouncement("Status Tagihan diperbarui.");
    } catch {
      setErrorMessage("Gagal memeriksa status. Periksa koneksi Anda lalu coba lagi.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCopyOrderId(orderId: string) {
    try {
      await navigator.clipboard?.writeText(orderId);
      setCopiedOrderId(orderId);
      setLiveAnnouncement("Kode Pembayaran disalin.");
      window.setTimeout(() => {
        setCopiedOrderId((cur) => (cur === orderId ? null : cur));
      }, 2000);
    } catch {
      setLiveAnnouncement("Salin manual kode Pembayaran yang tertera.");
    }
  }

  async function handleSaveQrImage(payment: PaymentView) {
    const fallbackUrl = fallbackQrUrls[payment.id];
    const sourceUrl =
      qrImageErrors[payment.id] && fallbackUrl
        ? fallbackUrl
        : `/api/p/${encodeURIComponent(token)}/payments/${payment.id}/qr`;
    try {
      const res = await fetch(sourceUrl);
      if (!res.ok) throw new Error("fetch failed");
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `qris-${payment.order_id}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
      setLiveAnnouncement("Gambar QRIS diunduh.");
    } catch {
      window.open(sourceUrl, "_blank", "noopener,noreferrer");
    }
  }

  const categoryLabel = labelOf(categories, project.category);
  const hasAnyInvoices = project.milestones.some((m) => m.invoices.length > 0);
  const projectBillingTone = getBillingStageTone(
    !hasAnyInvoices
      ? "none"
      : projectSummary.totalRemaining === 0
      ? "paid"
      : "unpaid",
  );

  return (
    <div className="space-y-6">
      <div className="sr-only" aria-live="polite">
        {liveAnnouncement}
      </div>

      {/* Header Workspace + 2 Kartu Metrik Datar (Ikon Centang & Struk, tanpa ikon dompet) */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${projectBillingTone.badgeClass}`}
          >
            <Receipt size={12} aria-hidden />
            {STAGE_ACCENTS.billing.label} · {projectBillingTone.statusLabel}
          </span>
          <h1 className="mt-1 text-[26px] font-semibold tracking-[-0.015em] text-[#1d1d1f]">
            {BILLING_COPY.pageTitle}
          </h1>
          <p className="text-[13px] text-[#6e6e73]">
            {project.name} · {categoryLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5 rounded-xl border border-[#e5e5ea] bg-white py-2.5 pr-4 pl-2.5">
            <span className="inline-flex size-9 items-center justify-center rounded-lg bg-verified-green-bg text-verified-green-text">
              <CheckCircle2 size={18} aria-hidden />
            </span>
            <div>
              <p className="text-xs text-[#6e6e73]">{BILLING_COPY.paidStatLabel}</p>
              <p className="text-[15px] font-semibold tabular-nums text-[#1d1d1f]">
                {formatRupiah(projectSummary.totalPaid)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 rounded-xl border border-[#e5e5ea] bg-white py-2.5 pr-4 pl-2.5">
            <span
              className={`inline-flex size-9 items-center justify-center rounded-lg ${
                projectSummary.totalRemaining > 0
                  ? "bg-pending-amber-bg text-pending-amber-text"
                  : "bg-verified-green-bg text-verified-green-text"
              }`}
            >
              <Receipt size={18} aria-hidden />
            </span>
            <div>
              <p className="text-xs text-[#6e6e73]">{BILLING_COPY.remainingStatLabel}</p>
              <p className="text-[15px] font-semibold tabular-nums text-[#1d1d1f]">
                {formatRupiah(projectSummary.totalRemaining)}
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Split 2 Kolom Desktop / 1 Kolom Mobile */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
        {/* Kolom Kiri: Tagihan per Milestone + Daftar File Asli */}
        <div className="min-w-0 space-y-3.5">
          {project.milestones.map((ms, idx) => {
            const msSum = summarizeMilestoneBilling(ms);
            const isSelected = activeMilestone?.id === ms.id;
            const latestPaid = msSum.paidPayments[msSum.paidPayments.length - 1] ?? null;

            if (ms.invoices.length === 0) {
              return (
                <section
                  key={ms.id}
                  aria-label={`Milestone ${idx + 1}: ${ms.title}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#e5e5ea] bg-white px-5 py-4"
                >
                  <span className="text-sm font-medium text-[#6e6e73]">
                    Milestone {idx + 1} · {ms.title} ({ms.percent}%)
                  </span>
                  <span className="text-[13px] text-[#6e6e73]">Belum terbit</span>
                </section>
              );
            }

            return (
              <section
                key={ms.id}
                aria-labelledby={`ms-heading-${ms.id}`}
                className={`overflow-hidden rounded-2xl border bg-white ${
                  isSelected && !msSum.allPaid
                    ? "border-[#d2d2d7]"
                    : "border-[#e5e5ea]"
                }`}
              >
                <div className="space-y-3.5 px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2
                      id={`ms-heading-${ms.id}`}
                      className="text-[15px] font-semibold text-[#1d1d1f]"
                    >
                      Milestone {idx + 1} · {ms.title}
                    </h2>

                    {msSum.allPaid ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-verified-green-text">
                        <CheckCircle2 size={15} aria-hidden />
                        Lunas
                      </span>
                    ) : (
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center rounded-full border border-pending-amber-border bg-pending-amber-bg px-2.5 py-0.5 text-xs font-medium text-pending-amber-text">
                          {msSum.pendingPayments.length > 0
                            ? `Belum lunas · ${msSum.pendingPayments.length} QRIS aktif`
                            : "Tagihan belum lunas"}
                        </span>
                        {!isSelected && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMilestoneId(ms.id);
                              setSelectedPaymentId(msSum.pendingPayments[0]?.id ?? null);
                            }}
                            className="min-h-11 cursor-pointer rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 text-xs font-medium text-[#1d1d1f] transition-colors motion-reduce:transition-none hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                          >
                            Pilih
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Baris Tagihan Milestone & Addendum menempel */}
                  <ul className="space-y-2.5">
                    {ms.invoices.map((inv) => {
                      const addendum = inv.addendum_id
                        ? ms.addendums.find((a) => a.id === inv.addendum_id) ?? null
                        : null;
                      const qrTag = msSum.invoiceQrTagById.get(inv.id);
                      const isExpanded = addendum ? Boolean(expandedAddendums[addendum.id]) : false;

                      const invTone = getBillingStageTone(inv.status === "paid" ? "paid" : "unpaid");

                      if (!addendum) {
                        return (
                          <li
                            key={inv.id}
                            className={`flex flex-wrap items-center justify-between gap-2 pl-2.5 text-sm ${invTone.accentBorderClass}`}
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[#1d1d1f]">
                                {ms.title} ({ms.percent}%)
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${invTone.badgeClass}`}
                              >
                                {invTone.statusLabel}
                              </span>
                              {qrTag && inv.status === "unpaid" && <QrTagChip label={qrTag} />}
                            </div>
                            <span className="font-medium tabular-nums text-[#1d1d1f]">
                              {formatRupiah(inv.amount)}
                            </span>
                          </li>
                        );
                      }

                      return (
                        <li
                          key={inv.id}
                          className={`space-y-2 pl-2.5 text-sm ${invTone.accentBorderClass}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={() =>
                                  setExpandedAddendums((prev) => ({
                                    ...prev,
                                    [addendum.id]: !prev[addendum.id],
                                  }))
                                }
                                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg pr-2 text-left text-sm text-[#1d1d1f] transition-colors motion-reduce:transition-none hover:text-stage-contract-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                              >
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${STAGE_ACCENTS.contract.badgeClass}`}
                                >
                                  <PenLine size={11} aria-hidden />
                                  Addendum #{addendum.id}
                                </span>
                                <span>({addendum.items.length} butir)</span>
                                {isExpanded ? (
                                  <ChevronUp size={14} className="text-[#6e6e73]" aria-hidden />
                                ) : (
                                  <ChevronDown size={14} className="text-[#6e6e73]" aria-hidden />
                                )}
                              </button>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${invTone.badgeClass}`}
                              >
                                {invTone.statusLabel}
                              </span>
                              {qrTag && inv.status === "unpaid" && <QrTagChip label={qrTag} />}
                            </div>
                            <span className="font-medium tabular-nums text-[#1d1d1f]">
                              {formatRupiah(inv.amount)}
                            </span>
                          </div>

                          {isExpanded && (
                            <ul className="space-y-1 border-l-2 border-[#e5e5ea] pl-3 text-xs text-[#6e6e73]">
                              {addendum.items.map((item, itemIdx) => (
                                <li
                                  key={item.item_id ?? itemIdx}
                                  className="flex items-center justify-between gap-3"
                                >
                                  <span>
                                    {item.description}{" "}
                                    <span>
                                      ({item.kind === "scope_item" ? "Di luar scope" : "Putaran tambahan"})
                                    </span>
                                  </span>
                                  <span className="shrink-0 tabular-nums">
                                    {formatRupiah(item.amount)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {/* Pita Footer Menyatu */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#d2d2d7] px-5 py-3 ${
                    msSum.allPaid ? "bg-verified-green-bg" : "bg-pending-amber-bg"
                  }`}
                >
                  <span
                    className={`text-[13px] font-medium ${
                      msSum.allPaid ? "text-verified-green-text" : "text-pending-amber-text"
                    }`}
                  >
                    {msSum.allPaid && latestPaid?.paid_at
                      ? `Lunas · ${formatWibTimestamp(latestPaid.paid_at)}`
                      : `Belum lunas · Total Milestone ${idx + 1}`}
                  </span>
                  <span
                    className={`text-base font-semibold tabular-nums ${
                      msSum.allPaid ? "text-verified-green-text" : "text-pending-amber-text"
                    }`}
                  >
                    {formatRupiah(msSum.totalAmount)}
                  </span>
                </div>
              </section>
            );
          })}

          {/* Kartu Daftar File Asli Proyek */}
          {allFiles.length > 0 && (
            <section
              aria-labelledby="project-files-heading"
              className="space-y-3 rounded-2xl border border-[#e5e5ea] bg-white px-5 py-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="project-files-heading"
                  className="text-sm font-semibold text-[#1d1d1f]"
                >
                  {BILLING_COPY.filesHeading}
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                    projectSummary.allFinalApprovedAndPaid
                      ? "text-verified-green-text"
                      : "text-[#6e6e73]"
                  }`}
                >
                  {projectSummary.allFinalApprovedAndPaid ? (
                    <CheckCircle2 size={14} aria-hidden />
                  ) : (
                    <Lock size={14} aria-hidden />
                  )}
                  {projectSummary.allFinalApprovedAndPaid
                    ? BILLING_COPY.filesUnlockedBadge
                    : BILLING_COPY.filesLockedBadge}
                </span>
              </div>

              <ProjectFilesList
                files={visibleFiles}
                unlocked={projectSummary.allFinalApprovedAndPaid}
              />

              {extraFileCount > 0 && (
                <p className="text-xs text-[#6e6e73]">+{extraFileCount} file lainnya</p>
              )}

              {!projectSummary.allFinalApprovedAndPaid && (
                <p className="text-xs text-[#6e6e73]">{BILLING_COPY.filesLockedHint}</p>
              )}
            </section>
          )}
        </div>

        {/* Kolom Kanan Sticky: Panel Pembayaran QRIS / Status Lunas + Paket Bukti */}
        <aside className="min-w-0 space-y-4 lg:sticky lg:top-7">
          {errorMessage && (
            <div
              role="alert"
              className="rounded-2xl border border-[#b91c1c] bg-[#fef2f2] px-4 py-3 text-sm text-[#b91c1c]"
            >
              <p className="font-medium">{errorMessage}</p>
            </div>
          )}

          {/* Kondisi 1: Semua Tagihan Proyek Lunas */}
          {projectSummary.allFinalApprovedAndPaid ? (
            <section className="flex flex-col items-center space-y-4 rounded-2xl border border-verified-green-border bg-white px-5 py-6 text-center">
              <div>
                <h2 className="text-xl font-semibold text-[#1d1d1f]">
                  {BILLING_COPY.unlockedHeading}
                </h2>
                <p className="mt-1 text-[13px] text-[#6e6e73]">
                  {BILLING_COPY.unlockedSubtitle}
                </p>
              </div>

              {allFiles.length > 0 && (
                <div className="w-full border-t border-dashed border-[#d2d2d7] pt-3.5">
                  <ProjectFilesList files={visibleFiles} unlocked />
                </div>
              )}

              <Link
                href={clientProjectSectionHref(
                  token,
                  lastMilestone ? `milestone-${lastMilestone.id}` : "paket-bukti",
                )}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#1d1d1f] px-4 py-2.5 text-sm font-medium text-[#f5f5f7] transition-colors motion-reduce:transition-none hover:bg-[#48484d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
              >
                {BILLING_COPY.viewMilestoneFilesLabel}
              </Link>

              {isSandbox && <SandboxNoticePill />}
            </section>
          ) : activeMilestone && activeSummary && activePayment ? (
            /* Kondisi 2: Ada QRIS Pending Aktif */
            <div className="space-y-3.5">
              <section className="flex flex-col items-center space-y-3.5 rounded-2xl border border-[#d2d2d7] bg-white px-5 py-5 text-center">
                <div className="flex w-full items-center justify-between text-xs">
                  <span className="font-medium text-[#6e6e73]">
                    QRIS · {activeMilestone.title} ({activeMilestone.percent}%)
                  </span>
                  <span className="inline-flex items-center rounded-full border border-pending-amber-border bg-pending-amber-bg px-2.5 py-0.5 font-medium text-pending-amber-text">
                    {activePayment.invoice_ids.length} Tagihan belum lunas
                  </span>
                </div>

                {/* Pemilih QR bila terdapat > 1 QRIS pending pada Milestone yang sama */}
                {activeSummary.pendingPayments.length > 1 && (
                  <div
                    role="group"
                    aria-label="Pilih QRIS aktif"
                    className="flex w-full flex-wrap justify-center gap-3"
                  >
                    {activeSummary.pendingPayments.map((p) => {
                      const isCurrent = p.id === activePayment.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedPaymentId(p.id)}
                          className={`min-h-11 cursor-pointer rounded-lg border px-3 text-xs font-medium tabular-nums transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] ${
                            isCurrent
                              ? "border-[#1d1d1f] bg-[#1d1d1f] text-[#f5f5f7]"
                              : "border-[#d2d2d7] bg-[#fbfbfd] text-[#1d1d1f] hover:bg-[#f5f5f7]"
                          }`}
                        >
                          {formatShortOrderCode(p.order_id)} · {formatRupiah(p.amount)}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div>
                  <p className="text-3xl font-semibold tabular-nums text-[#1d1d1f]">
                    {formatRupiah(activePayment.amount)}
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-[#11786c]">
                    <Lock size={13} aria-hidden />
                    {BILLING_COPY.lockedNominalLabel}
                  </p>
                </div>

                {/* Frame Kode QRIS */}
                <div className="w-full max-w-[232px] rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] p-3">
                  <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#6e6e73]">
                    <span>QRIS · MIDTRANS</span>
                    <span className="text-[#11786c]">Aktif</span>
                  </div>

                  {qrImageErrors[activePayment.id] ? (
                    isSandbox && fallbackQrUrls[activePayment.id] ? (
                      <div className="space-y-1.5">
                        <img
                          src={fallbackQrUrls[activePayment.id]}
                          alt={`Kode QRIS uji sandbox untuk pembayaran ${formatRupiah(activePayment.amount)}`}
                          width={180}
                          height={180}
                          className="mx-auto size-[180px] rounded-lg bg-white object-contain"
                        />
                        <p className="text-[11px] font-medium text-[#6e6e73]">
                          QR uji lokal (sandbox)
                        </p>
                      </div>
                    ) : (
                      <div
                        role="alert"
                        className="flex min-h-[172px] flex-col items-center justify-center gap-2 rounded-lg border border-[#b91c1c] bg-[#fef2f2] p-3 text-xs text-[#b91c1c]"
                      >
                        <p>Gambar QRIS gagal dimuat.</p>
                        <button
                          type="button"
                          onClick={() => {
                            setQrImageErrors((prev) => ({ ...prev, [activePayment.id]: false }));
                            void handleRefreshStatus();
                          }}
                          className="min-h-11 cursor-pointer rounded-lg border border-[#b91c1c] bg-white px-3 text-xs font-medium text-[#b91c1c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                        >
                          Muat ulang QR
                        </button>
                      </div>
                    )
                  ) : (
                    <img
                      ref={qrImgRef}
                      src={activeQrProxyUrl ?? activePayment.qr_url}
                      alt={`Kode QRIS untuk pembayaran ${formatRupiah(activePayment.amount)}`}
                      width={180}
                      height={180}
                      onError={() =>
                        setQrImageErrors((prev) => ({ ...prev, [activePayment.id]: true }))
                      }
                      className="mx-auto size-[180px] rounded-lg bg-white object-contain"
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => void handleCopyOrderId(activePayment.order_id)}
                    className="mt-2 inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 font-mono text-xs text-[#6e6e73] transition-colors motion-reduce:transition-none hover:bg-white hover:text-[#1d1d1f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                  >
                    <span className="truncate">{activePayment.order_id}</span>
                    {copiedOrderId === activePayment.order_id ? (
                      <Check size={13} className="shrink-0 text-[#27500a]" aria-hidden />
                    ) : (
                      <Copy size={13} className="shrink-0" aria-hidden />
                    )}
                  </button>
                </div>

                {/* Tombol Simulasikan bayar HANYA saat PAYMENT_MODE=sandbox */}
                {isSandbox && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleSimulatePay(activePayment.id)}
                    className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#158477] px-4 py-2.5 text-sm font-medium text-white transition-colors motion-reduce:transition-none hover:bg-[#11786c] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                  >
                    <CheckCircle2 size={16} aria-hidden />
                    {busyAction === "simulate"
                      ? "Memproses pelunasan..."
                      : BILLING_COPY.simulateButton}
                  </button>
                )}

                {/* Tautan Sekunder Ramah Sentuh (>= 44px height, >= 12px gap) */}
                <div className="flex flex-wrap items-center justify-center gap-3 text-[13px]">
                  <button
                    type="button"
                    onClick={() => void handleSaveQrImage(activePayment)}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 font-medium text-[#1d1d1f] transition-colors motion-reduce:transition-none hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                  >
                    <Download size={14} aria-hidden />
                    {BILLING_COPY.saveQrButton}
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleRefreshStatus()}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 font-medium text-[#1d1d1f] transition-colors motion-reduce:transition-none hover:bg-[#f5f5f7] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                  >
                    <RefreshCw
                      size={14}
                      className={busyAction === "refresh" ? "animate-spin motion-reduce:animate-none" : ""}
                      aria-hidden
                    />
                    {BILLING_COPY.checkStatusButton}
                  </button>
                  <button
                    type="button"
                    aria-expanded={howToPayOpen}
                    onClick={() => setHowToPayOpen((v) => !v)}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg px-2.5 font-medium text-[#6e6e73] transition-colors motion-reduce:transition-none hover:bg-[#f5f5f7] hover:text-[#1d1d1f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                  >
                    {BILLING_COPY.howToPayLabel}
                    <ChevronDown size={14} aria-hidden />
                  </button>
                </div>

                {howToPayOpen && (
                  <ol className="w-full space-y-1 rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] p-3 text-left text-xs text-[#6e6e73]">
                    <li className="font-semibold text-[#1d1d1f]">Bayar dari HP yang sama:</li>
                    <li>1. Ketuk Simpan QRIS di atas.</li>
                    <li>2. Buka aplikasi m-banking atau e-wallet Anda.</li>
                    <li>3. Pilih menu QRIS lalu unggah gambar dari Galeri.</li>
                  </ol>
                )}

                {isSandbox && <SandboxNoticePill />}
              </section>

              {/* Tagihan baru terbit setelah QR lama dikunci */}
              {activeSummary.unboundInvoices.length > 0 && (
                <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e5e5ea] bg-white px-4 py-3.5">
                  <div>
                    <p className="text-[13px] font-semibold text-[#1d1d1f]">
                      Tagihan tambahan · {formatRupiah(activeSummary.unboundAmount)}
                    </p>
                    <p className="text-xs text-[#6e6e73]">
                      Terbit setelah QR aktif · QR terpisah
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleCreateQris(activeMilestone.id)}
                    className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg bg-[#1d1d1f] px-4 text-[13px] font-medium text-[#f5f5f7] transition-colors motion-reduce:transition-none hover:bg-[#48484d] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                  >
                    {busyAction === "create_qr" ? "Membuat..." : BILLING_COPY.createSeparateQrButton}
                  </button>
                </section>
              )}
            </div>
          ) : activeMilestone && activeSummary && activeSummary.unboundInvoices.length > 0 ? (
            /* Kondisi 3: Siap Bayar via QRIS */
            <section className="flex flex-col items-center space-y-4 rounded-2xl border border-[#d2d2d7] bg-white px-5 py-6 text-center">
              <div className="flex w-full items-center justify-between text-xs">
                <span className="font-medium text-[#6e6e73]">
                  {activeMilestone.title} ({activeMilestone.percent}%)
                </span>
                <span className="inline-flex items-center rounded-full border border-pending-amber-border bg-pending-amber-bg px-2.5 py-0.5 font-medium text-pending-amber-text">
                  {activeSummary.unboundInvoices.length} Tagihan belum lunas
                </span>
              </div>

              <div>
                <p className="text-[32px] leading-tight font-semibold tabular-nums text-[#1d1d1f]">
                  {formatRupiah(activeSummary.unboundAmount)}
                </p>
                <p className="mt-1 text-xs text-[#6e6e73]">
                  Nominal dikunci saat QRIS dibuat
                </p>
              </div>

              <div className="h-px w-full bg-[#e5e5ea]" aria-hidden />

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleCreateQris(activeMilestone.id)}
                className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#1d1d1f] px-4 py-2.5 text-sm font-medium text-[#f5f5f7] transition-colors motion-reduce:transition-none hover:bg-[#48484d] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
              >
                <QrCode size={16} aria-hidden />
                {busyAction === "create_qr"
                  ? "Membuat QRIS..."
                  : `${BILLING_COPY.createQrButton} · ${formatRupiah(activeSummary.unboundAmount)}`}
              </button>

              {isSandbox && <SandboxNoticePill />}
            </section>
          ) : (
            /* Kondisi 4: Belum Ada Tagihan Terbit */
            <section className="space-y-2.5 rounded-2xl border border-[#e5e5ea] bg-white px-5 py-5">
              <h2 className="text-sm font-semibold text-[#1d1d1f]">Belum ada Tagihan aktif</h2>
              <p className="text-xs leading-relaxed text-[#6e6e73]">
                Tagihan diterbitkan otomatis setelah Anda menyetujui Milestone yang dikirim Freelancer.
              </p>
              {isSandbox && <SandboxNoticePill />}
            </section>
          )}

          {/* Kartu Paket Bukti Terbaru dengan Rantai Hash */}
          {timeline.length > 0 && (
            <section
              aria-labelledby="evidence-preview-heading"
              className="overflow-hidden rounded-2xl border border-l-0 border-[#e5e5ea] bg-white"
            >
              <div
                className={`flex items-center justify-between gap-2 border-b border-[#e5e5ea] px-5 py-3 ${STAGE_ACCENTS.evidence.headerTintClass}`}
              >
                <h2
                  id="evidence-preview-heading"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1d1d1f]"
                >
                  <FolderOpen size={14} aria-hidden />
                  {BILLING_COPY.evidenceHeading}
                </h2>
                <Link
                  href={clientProjectSectionHref(token, "paket-bukti")}
                  className="inline-flex min-h-11 items-center rounded-lg px-2 text-xs font-medium text-[#11786c] transition-colors motion-reduce:transition-none hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                >
                  {BILLING_COPY.evidenceSeeAll} →
                </Link>
              </div>

              <div className="p-4">
                <ol className="space-y-0 rounded-xl bg-stage-evidence-tint p-3">
                  {timeline.slice(0, 3).map((ev, i, arr) => {
                    const isLast = i === arr.length - 1;
                    const isPaid = ev.kind === "invoice_paid";
                    return (
                      <li key={ev.id} className="flex items-stretch gap-3">
                        <div className="flex flex-col items-center">
                          <span
                            className={`inline-flex size-6.5 shrink-0 items-center justify-center rounded-full border ${
                              isPaid
                                ? "border-verified-green-border bg-verified-green-bg text-verified-green-text"
                                : "border-[#4ad0be] bg-[#eefaf8] text-[#11786c]"
                            }`}
                          >
                            {isPaid ? (
                              <ShieldCheck size={13} aria-hidden />
                            ) : (
                              <Receipt size={13} aria-hidden />
                            )}
                          </span>
                          {!isLast && (
                            <span className="my-0.5 w-0.5 flex-1 bg-[#4ad0be]" aria-hidden />
                          )}
                        </div>
                        <div className={isLast ? "pb-0" : "pb-3"}>
                          <p className="text-[13px] font-medium text-[#1d1d1f]">{ev.title}</p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#6e6e73]">
                            <span>{ev.timeLabel}</span>
                            <span className="font-mono text-[11px] font-medium text-[#11786c]">
                              {ev.codeTag}
                            </span>
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
