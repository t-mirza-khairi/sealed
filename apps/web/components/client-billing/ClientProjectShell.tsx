"use client";

import { useState } from "react";
import {
  FileText,
  FolderOpen,
  Layers,
  Link2,
  Lock,
  PenLine,
  Receipt,
  ShieldCheck,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { STAGE_ACCENTS, type BillingToneState } from "@/components/stageAccent";
import { BillingWorkspace } from "./BillingWorkspace";
import {
  BILLING_COPY,
  CATEGORY_LABELS,
  MILESTONE_STATUS_LABELS,
  classifyRevisionQuota,
  deriveEvidenceTimeline,
  deriveProjectMonogram,
  formatRevisionRoundStatusLabel,
  formatRupiah,
  isRevisionRoundPending,
  resolveClientTabStage,
  summarizeProjectBilling,
  type ClientTabKey,
} from "./billingModel";
import type { ClientProjectView, ContractScope } from "./types";

type ClientProjectShellProps = {
  token: string;
  initialProject: ClientProjectView;
  initialTab?: string;
};

const SCOPE_LABELS: Array<{ key: keyof ContractScope; label: string }> = [
  { key: "deliverable", label: "1. Hasil akhir" },
  { key: "initial_concepts", label: "2. Konsep awal" },
  { key: "format", label: "3. Format file" },
  { key: "revision_quota", label: "4. Kuota Putaran" },
  { key: "milestones_payment", label: "5. Pembagian Milestone" },
  { key: "deadline", label: "6. Tenggat pengerjaan" },
  { key: "exclusions", label: "7. Tidak termasuk" },
  { key: "usage_rights", label: "8. Hak pakai" },
];

function resolveDefaultTab(project: ClientProjectView, initialTab?: string): string {
  if (initialTab === "kontrak" || initialTab === "tagihan" || initialTab === "paket-bukti") {
    return initialTab;
  }
  const hasInvoices = project.milestones.some((m) => m.invoices.length > 0);
  if (hasInvoices) return "tagihan";
  if (project.contract.status === "sent") return "kontrak";
  const submittedMs = project.milestones.find((m) => m.status === "submitted");
  if (submittedMs) return `milestone-${submittedMs.id}`;
  return "tagihan";
}

export function ClientProjectShell({
  token,
  initialProject,
  initialTab,
}: ClientProjectShellProps) {
  const [project, setProject] = useState<ClientProjectView>(initialProject);
  const [activeTab, setActiveTab] = useState<string>(() =>
    resolveDefaultTab(initialProject, initialTab),
  );

  const summary = summarizeProjectBilling(project);
  const progressPercent = Math.round((summary.completedSteps / summary.totalSteps) * 100);
  const monogram = deriveProjectMonogram(project.name);
  const categoryLabel = CATEGORY_LABELS[project.category] ?? project.category;
  const timeline = deriveEvidenceTimeline(project);

  const totalInvoicesCount = project.milestones.reduce((acc, m) => acc + m.invoices.length, 0);
  const revisionQuotaState = classifyRevisionQuota(
    project.remaining_revision_quota,
    project.contract.revision_quota,
  );
  const showLowRevisionWarning =
    !summary.allFinalApprovedAndPaid &&
    project.contract.status === "approved" &&
    (revisionQuotaState.status === "low" || revisionQuotaState.status === "exhausted");
  const billingBadge = summary.allFinalApprovedAndPaid
    ? "Lunas"
    : summary.activeQrCount > 0
    ? `${summary.activeQrCount} QR`
    : totalInvoicesCount > 0
    ? "Belum lunas"
    : "0";

  const billingToneState: BillingToneState =
    totalInvoicesCount === 0
      ? "none"
      : summary.allFinalApprovedAndPaid
      ? "paid"
      : "unpaid";

  const navItems: Array<{
    key: ClientTabKey;
    label: string;
    badge: string;
    done: boolean;
    pending: boolean;
    icon: typeof FileText;
  }> = [
    {
      key: "kontrak",
      label: "Kontrak",
      badge: project.contract.status === "approved" ? "Terkunci" : "Menunggu",
      done: project.contract.status === "approved",
      pending: project.contract.status !== "approved",
      icon: FileText,
    },
    ...project.milestones.map((ms, idx) => {
      const hasPendingRevision = ms.revision_rounds.some(isRevisionRoundPending);
      return {
        key: `milestone-${ms.id}` as ClientTabKey,
        label: `${idx + 1}. ${ms.title}`,
        badge:
          ms.status === "approved"
            ? "Disetujui"
            : hasPendingRevision
            ? "Menunggu jawaban"
            : ms.status === "submitted"
            ? "Tinjau"
            : `${ms.percent}%`,
        done: ms.status === "approved",
        pending: ms.status === "submitted" || hasPendingRevision,
        icon: Layers,
      };
    }),
    {
      key: "tagihan",
      label: "Tagihan",
      badge: billingBadge,
      done: summary.allFinalApprovedAndPaid,
      pending: !summary.allFinalApprovedAndPaid && totalInvoicesCount > 0,
      icon: Receipt,
    },
    {
      key: "paket-bukti",
      label: "Paket Bukti",
      badge: `${timeline.length}`,
      done: false,
      pending: false,
      icon: ShieldCheck,
    },
  ];

  const selectedMilestone = project.milestones.find(
    (m) => `milestone-${m.id}` === activeTab,
  );

  return (
    <div className="grid min-h-svh grid-cols-1 bg-[#f5f5f7] text-[#1d1d1f] [color-scheme:light] lg:grid-cols-[280px_1fr]">
      {/* Header & Navigasi Mobile (< lg) */}
      <header className="border-b border-[#e5e5ea] bg-white lg:hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <Logo className="text-base text-[#1d1d1f]" />
          <span className="rounded-full border border-[#4ad0be] bg-white px-2.5 py-0.5 text-xs font-medium text-[#11786c]">
            Tanpa Login
          </span>
        </div>

        <div className="px-4 pb-3">
          <p className="text-sm font-semibold text-[#1d1d1f]">{project.name}</p>
          <p className="text-xs text-[#6e6e73]">{categoryLabel}</p>

          <nav
            aria-label="Navigasi bagian proyek"
            className="mt-3 flex gap-2 overflow-x-auto pb-1"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setActiveTab(item.key)}
                  className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs font-medium whitespace-nowrap transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] ${
                    isActive
                      ? "border-[#1d1d1f] bg-[#1d1d1f] text-[#f5f5f7]"
                      : "border-[#d2d2d7] bg-white text-[#1d1d1f] hover:bg-[#f5f5f7]"
                  }`}
                >
                  <span>{item.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] tabular-nums ${
                      isActive
                        ? "bg-[#48484d] text-[#4ad0be]"
                        : item.done
                        ? "bg-verified-green-bg text-verified-green-text"
                        : item.pending
                        ? "border border-pending-amber-border bg-pending-amber-bg text-pending-amber-text"
                        : "bg-[#f5f5f7] text-[#6e6e73]"
                    }`}
                  >
                    {item.badge}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Sidebar Desktop (280px, sesuai Figma v4 tanpa avatar profil) */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col lg:justify-between lg:overflow-y-auto lg:border-r lg:border-[#e5e5ea] lg:bg-white lg:p-5">
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <Logo className="text-lg text-[#1d1d1f]" />
            <span className="rounded-full border border-[#4ad0be] bg-white px-2.5 py-0.5 text-xs font-medium text-[#11786c]">
              Tanpa Login
            </span>
          </div>

          <div className="flex items-center gap-2.5 rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] p-2.5">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#dcc49c] bg-[#f3ece1] text-[13px] font-bold text-[#6b4a21]">
              {monogram}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#1d1d1f]">{project.name}</p>
              <p className="truncate text-xs text-[#6e6e73]">{categoryLabel}</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#6e6e73]">Kemajuan proyek</span>
              <span
                className={`font-mono font-medium tabular-nums ${
                  summary.allFinalApprovedAndPaid ? "text-verified-green-text" : "text-[#1d1d1f]"
                }`}
              >
                {summary.completedSteps}/{summary.totalSteps}
              </span>
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-[#e5e5ea]">
              <div
                className={`h-full rounded-full transition-all duration-200 motion-reduce:transition-none ${
                  summary.allFinalApprovedAndPaid
                    ? "bg-verified-green-border"
                    : "bg-stage-preview-accent"
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          <nav aria-label="Bagian proyek Klien" className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.key;
              const stage = resolveClientTabStage(item.key, billingToneState);
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setActiveTab(item.key)}
                  className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border-l-4 px-3 py-2 text-left text-sm font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] ${
                    isActive
                      ? "border-l-[#1d1d1f] bg-[#1d1d1f] text-[#f5f5f7]"
                      : `${stage.accentBorderClass} text-[#1d1d1f] hover:bg-[#f5f5f7]`
                  }`}
                >
                  <span className="inline-flex min-w-0 items-center gap-2.5">
                    <Icon
                      size={16}
                      className={isActive ? "text-[#4ad0be]" : stage.textClass}
                      aria-hidden
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums ${
                      isActive
                        ? "bg-[#48484d] text-[#4ad0be]"
                        : item.done
                        ? "bg-verified-green-bg text-verified-green-text"
                        : item.pending
                        ? "border border-pending-amber-border bg-pending-amber-bg text-pending-amber-text"
                        : "bg-[#f5f5f7] text-[#6e6e73]"
                    }`}
                  >
                    {item.badge}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Footer tanpa avatar profil */}
        <div className="mt-6 space-y-1 border-t border-[#e5e5ea] pt-3.5">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1d1d1f]">
            <Link2 size={14} className="shrink-0 text-[#6e6e73]" aria-hidden />
            <span className="truncate">Link proyek privat · {project.client_name}</span>
          </p>
          <p className="text-xs text-[#6e6e73]">{BILLING_COPY.privateLinkFooter}</p>
        </div>
      </aside>

      {/* Kanvas Utama */}
      <main className="min-w-0 px-4 py-6 sm:px-8 lg:px-12 lg:py-8">
        <div className="mx-auto max-w-[920px]">
          {activeTab === "tagihan" && (
            <BillingWorkspace
              token={token}
              project={project}
              onProjectUpdate={setProject}
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === "kontrak" && (
            <section
              className={`overflow-hidden rounded-2xl border border-[#e5e5ea] bg-white ${STAGE_ACCENTS.contract.accentBorderClass}`}
            >
              <div
                className={`flex flex-wrap items-center justify-between gap-3 border-b border-[#e5e5ea] px-6 py-4 ${STAGE_ACCENTS.contract.headerTintClass}`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${STAGE_ACCENTS.contract.badgeClass}`}
                    >
                      <PenLine size={12} aria-hidden />
                      {STAGE_ACCENTS.contract.label}
                    </span>
                  </div>
                  <h1 className="mt-1.5 text-2xl font-semibold text-[#1d1d1f]">Kontrak Proyek</h1>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#6e6e73]">
                    <span>
                      Nilai Kontrak {formatRupiah(project.contract.price)} · Sisa Putaran{" "}
                      {project.remaining_revision_quota} dari {project.contract.revision_quota}
                    </span>
                    {showLowRevisionWarning && revisionQuotaState.label && (
                      <span className="inline-flex items-center rounded-full border border-pending-amber-border bg-pending-amber-bg px-2.5 py-0.5 text-[11px] font-medium text-pending-amber-text">
                        {revisionQuotaState.label}
                      </span>
                    )}
                  </div>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    project.contract.status === "approved"
                      ? "bg-verified-green-bg text-verified-green-text"
                      : "border border-pending-amber-border bg-pending-amber-bg text-pending-amber-text"
                  }`}
                >
                  {project.contract.status === "approved" ? "Terkunci" : "Menunggu persetujuan"}
                </span>
              </div>
              <dl className="grid gap-3 p-6 sm:grid-cols-2">
                {SCOPE_LABELS.map((item) => (
                  <div key={item.key} className="space-y-1">
                    <dt className="text-xs font-semibold text-[#6e6e73]">{item.label}</dt>
                    <dd className="text-sm text-[#1d1d1f]">
                      {project.contract.scope[item.key]}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {selectedMilestone && (
            <section
              className={`space-y-4 rounded-2xl border border-[#e5e5ea] bg-white p-6 ${STAGE_ACCENTS.preview.accentBorderClass}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${STAGE_ACCENTS.preview.badgeClass}`}
                    >
                      <Layers size={12} aria-hidden />
                      {STAGE_ACCENTS.preview.label}
                    </span>
                    <h1 className="text-2xl font-semibold text-[#1d1d1f]">
                      Milestone: {selectedMilestone.title} ({selectedMilestone.percent}%)
                    </h1>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        selectedMilestone.status === "approved"
                          ? "bg-verified-green-bg text-verified-green-text"
                          : selectedMilestone.status === "submitted"
                          ? "border border-pending-amber-border bg-pending-amber-bg text-pending-amber-text"
                          : "border border-[#d2d2d7] bg-[#f5f5f7] text-[#48484d]"
                      }`}
                    >
                      {MILESTONE_STATUS_LABELS[selectedMilestone.status] ?? selectedMilestone.status}
                    </span>
                    {showLowRevisionWarning && revisionQuotaState.label && (
                      <span className="rounded-full border border-pending-amber-border bg-pending-amber-bg px-2.5 py-0.5 text-xs font-medium text-pending-amber-text">
                        {revisionQuotaState.label}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#6e6e73]">
                    {selectedMilestone.files.length} berkas ·{" "}
                    <span className="font-medium tabular-nums text-stage-preview-accent">
                      Sisa Putaran {project.remaining_revision_quota} dari{" "}
                      {project.contract.revision_quota}
                    </span>
                  </p>
                </div>
                {selectedMilestone.invoices.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("tagihan")}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#1d1d1f] px-4 text-sm font-medium text-[#f5f5f7] transition-colors motion-reduce:transition-none hover:bg-[#48484d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                  >
                    Lihat Tagihan &amp; QRIS →
                  </button>
                )}
              </div>

              {selectedMilestone.files.length === 0 ? (
                <p className="text-sm text-[#6e6e73]">Belum ada file unggahan di Milestone ini.</p>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {selectedMilestone.files.map((file) => (
                    <li
                      key={file.id}
                      className="space-y-2 rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] p-3"
                    >
                      {file.preview_url && (
                        <img
                          src={file.preview_url}
                          alt={file.name}
                          className="h-44 w-full rounded-lg object-cover"
                        />
                      )}
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium text-[#1d1d1f]">{file.name}</span>
                        <span className="inline-flex shrink-0 items-center gap-1 text-[#6e6e73]">
                          <Lock size={12} aria-hidden />
                          {file.locked ? "Terkunci" : "Terbuka"}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {selectedMilestone.revision_rounds.length > 0 && (
                <div className="space-y-3 border-t border-[#e5e5ea] pt-4">
                  <h2 className="text-sm font-semibold text-[#1d1d1f]">
                    Paket Revisi &amp; Permintaan
                  </h2>
                  <ul className="space-y-3">
                    {selectedMilestone.revision_rounds.map((round, roundIdx) => {
                      const pending = isRevisionRoundPending(round);
                      const statusLabel = formatRevisionRoundStatusLabel(round);
                      return (
                        <li
                          key={round.id}
                          className="space-y-2 rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] p-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#1d1d1f]">
                              Paket Revisi #{roundIdx + 1} · {round.items.length} Permintaan
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                                pending
                                  ? "border border-pending-amber-border bg-pending-amber-bg text-pending-amber-text"
                                  : round.status === "done"
                                  ? "bg-verified-green-bg text-verified-green-text"
                                  : "border border-[#d2d2d7] bg-white text-[#48484d]"
                              }`}
                            >
                              {statusLabel}
                            </span>
                          </div>
                          {round.items.length > 0 && (
                            <ul className="space-y-1.5 text-xs text-[#48484d]">
                              {round.items.map((item) => {
                                const itemPending =
                                  item.status === "pending" ||
                                  item.status === "awaiting_label" ||
                                  item.status === "awaiting_freelancer" ||
                                  item.status === "awaiting_client";
                                return (
                                  <li
                                    key={item.id}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5"
                                  >
                                    <span className="min-w-0 flex-1 text-[#1d1d1f]">
                                      {item.comment}
                                    </span>
                                    <span
                                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                        itemPending
                                          ? "border border-pending-amber-border bg-pending-amber-bg text-pending-amber-text"
                                          : item.status === "approved"
                                          ? "bg-verified-green-bg text-verified-green-text"
                                          : "bg-[#f5f5f7] text-[#48484d]"
                                      }`}
                                    >
                                      {itemPending
                                        ? "Menunggu jawaban"
                                        : item.final_label === "out_of_scope"
                                        ? "Di luar scope"
                                        : "Dalam scope"}
                                    </span>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </section>
          )}

          {activeTab === "paket-bukti" && (
            <section
              className={`overflow-hidden rounded-2xl border border-[#e5e5ea] bg-white ${STAGE_ACCENTS.evidence.accentBorderClass}`}
            >
              <div
                className={`flex flex-wrap items-center justify-between gap-3 border-b border-[#e5e5ea] px-6 py-4 ${STAGE_ACCENTS.evidence.headerTintClass}`}
              >
                <div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#1d1d1f] border border-stage-evidence-accent`}
                  >
                    <FolderOpen size={12} aria-hidden />
                    {STAGE_ACCENTS.evidence.label}
                  </span>
                  <h1 className="mt-1.5 text-2xl font-semibold text-[#1d1d1f]">Paket Bukti</h1>
                </div>
                <span className="text-xs font-medium tabular-nums text-[#6e6e73]">
                  {timeline.length} peristiwa
                </span>
              </div>
              <div className="p-6">
                {timeline.length === 0 ? (
                  <p className="text-sm text-[#6e6e73]">Belum ada peristiwa tercatat.</p>
                ) : (
                  <ol className="space-y-3 rounded-xl bg-stage-evidence-tint p-4">
                    {timeline.map((ev) => (
                      <li
                        key={ev.id}
                        className="flex flex-wrap items-center justify-between gap-2 border-b border-white/80 pb-3 last:border-b-0 last:pb-0"
                      >
                        <div>
                          <p className="text-sm font-medium text-[#1d1d1f]">{ev.title}</p>
                          <p className="text-xs text-[#6e6e73]">{ev.timeLabel}</p>
                        </div>
                        <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-xs font-medium text-stage-preview-accent">
                          {ev.codeTag}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
