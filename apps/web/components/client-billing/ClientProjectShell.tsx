"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Layers,
  Link2,
  Lock,
  PenLine,
  Receipt,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import type { CurrentUser } from "@/components/dashboard/types";
import { EvidenceWorkspace } from "@/components/evidence/EvidenceWorkspace";
import { STAGE_ACCENTS, type BillingToneState } from "@/components/stageAccent";
import { BillingWorkspace } from "./BillingWorkspace";
import {
  BILLING_COPY,
  CONTRACT_APPROVAL_COPY,
  MAX_CONTRACT_APPROVAL_NAME_CHARS,
  MILESTONE_STATUS_LABELS,
  classifyRevisionQuota,
  deriveEvidenceTimeline,
  deriveProjectMonogram,
  formatRevisionRoundStatusLabel,
  formatRupiah,
  formatWibTimestamp,
  isRevisionRoundPending,
  resolveClientTabStage,
  summarizeProjectBilling,
  type ClientTabKey,
} from "./billingModel";
import { approveClientContractAndReload } from "./clientContractApi";
import type { ClientProjectView, ContractScope } from "./types";
import { categoryLabel as labelOf } from "../category/categoryModel";
import { useCategories } from "../category/useCategories";

type ClientProjectShellProps = {
  token: string;
  initialProject: ClientProjectView;
  initialTab?: string;
  sessionUser?: CurrentUser | null;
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
  sessionUser,
}: ClientProjectShellProps) {
  const accessBadge = sessionUser ? "Akun Klien" : "Tanpa Login";
  const [categories] = useCategories();
  const router = useRouter();
  const [project, setProject] = useState<ClientProjectView>(initialProject);
  const [activeTab, setActiveTab] = useState<string>(() =>
    resolveDefaultTab(initialProject, initialTab),
  );
  const [approvalName, setApprovalName] = useState("");
  const [approving, setApproving] = useState(false);
  const [contractError, setContractError] = useState<string | null>(null);
  const [contractNotice, setContractNotice] = useState<string | null>(null);

  useEffect(() => {
    setProject(initialProject);
  }, [initialProject]);

  async function handleApproveContract(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (approving || project.contract.status !== "sent") return;

    setApproving(true);
    setContractError(null);
    setContractNotice(null);
    try {
      const result = await approveClientContractAndReload(token, approvalName);
      if (result.kind === "validation_error" || result.kind === "error") {
        setContractError(result.message);
        return;
      }
      if (result.kind === "not_found") {
        setContractError(result.message);
        router.refresh();
        return;
      }
      if (result.kind === "conflict") {
        setContractError(result.message);
        if (result.project) {
          setProject(result.project);
        }
        router.refresh();
        return;
      }
      setProject(result.project);
      setApprovalName("");
      setContractNotice("Kontrak berhasil disetujui dan sekarang terkunci.");
      router.refresh();
    } finally {
      setApproving(false);
    }
  }

  const summary = summarizeProjectBilling(project);
  const progressPercent = Math.round((summary.completedSteps / summary.totalSteps) * 100);
  const monogram = deriveProjectMonogram(project.name);
  const categoryLabel = labelOf(categories, project.category);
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
    <div className="grid min-h-svh grid-cols-1 bg-[#f5f5f7] text-[#1d1d1f] [color-scheme:light] lg:grid-cols-[280px_1fr] print:block print:bg-white">
      {/* Header & Navigasi Mobile (< lg) */}
      <header className="border-b border-[#e5e5ea] bg-white lg:hidden print:hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <Logo className="text-base text-[#1d1d1f]" />
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#11786c]">
            {sessionUser ? <ShieldCheck size={14} aria-hidden /> : <Link2 size={14} aria-hidden />}
            {accessBadge}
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
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:w-[280px] lg:flex lg:h-svh lg:flex-col lg:justify-between lg:overflow-y-auto lg:border-r lg:border-[#e5e5ea] lg:bg-white lg:p-5 print:hidden">
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <Logo className="text-lg text-[#1d1d1f]" />
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#11786c]">
              {sessionUser ? <ShieldCheck size={14} aria-hidden /> : <Link2 size={14} aria-hidden />}
              {accessBadge}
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
                  className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] ${
                    isActive
                      ? "bg-[#158477] text-white"
                      : "text-[#1d1d1f] hover:bg-[#f5f5f7]"
                  }`}
                >
                  <span className="inline-flex min-w-0 items-center gap-2.5">
                    <Icon
                      size={16}
                      className={isActive ? "text-white" : stage.textClass}
                      aria-hidden
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums ${
                      isActive
                        ? "bg-[#0e6359] text-white"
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
          {sessionUser ? (
            <Link
              href="/dashboard"
              className="text-xs text-[#11786c] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
            >
              Masuk sebagai {sessionUser.full_name || sessionUser.email} · Kembali ke dashboard
            </Link>
          ) : (
            <p className="text-xs text-[#6e6e73]">{BILLING_COPY.privateLinkFooter}</p>
          )}
        </div>
      </aside>

      {/* Kanvas Utama */}
      <main className="min-w-0 lg:col-start-2 px-4 py-6 sm:px-8 lg:px-12 lg:py-8 print:p-0">
        <div
          className={`mx-auto print:max-w-none ${activeTab === "kontrak" ? "max-w-[1160px]" : "max-w-[920px]"}`}
        >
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
              className="overflow-hidden rounded-2xl border border-[#c4cfe2] bg-white selection:bg-[#cfe0f5]"
            >
              <div
                className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5e5ea] bg-white px-6 py-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="inline-flex items-center gap-1 rounded-full bg-[#0051a8] px-2.5 py-0.5 text-[11px] font-medium text-white"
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
                  className={`inline-flex items-center gap-1.5 text-sm font-semibold ${project.contract.status === "approved" ? "text-verified-green-text" : "text-pending-amber-text"}`}
                >
                  {project.contract.status === "approved" ? <Lock size={14} aria-hidden /> : <PenLine size={14} aria-hidden />}
                  {project.contract.status === "approved" ? CONTRACT_APPROVAL_COPY.lockedBadge : "Menunggu persetujuan"}
                </span>
              </div>

              <div className="grid gap-5 p-6 lg:grid-flow-row-dense lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
                {contractError && (
                  <div
                    role="alert"
                    className="flex lg:col-span-2 items-start gap-2.5 rounded-xl border border-[#b91c1c]/40 bg-[#fef2f2] px-4 py-3 text-xs text-[#991b1b]"
                  >
                    <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden />
                    <p className="font-medium leading-relaxed">{contractError}</p>
                  </div>
                )}

                {contractNotice && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex lg:col-span-2 items-start gap-2.5 rounded-xl border border-verified-green-border/30 bg-verified-green-bg px-4 py-3 text-xs text-verified-green-text"
                  >
                    <CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden />
                    <p className="font-medium leading-relaxed">{contractNotice}</p>
                  </div>
                )}

                {/* Ringkasan Harga, Kuota Putaran, Putaran Tambahan */}
                <div className="grid gap-3 sm:grid-cols-3 lg:col-start-2 lg:grid-cols-1 lg:gap-0 lg:overflow-hidden lg:rounded-xl lg:border lg:border-[#e5e5ea] lg:bg-[#f6f9fe]">
                  <div className="rounded-xl border border-[#e5e5ea] bg-[#f6f9fe] p-4 lg:flex lg:items-baseline lg:justify-between lg:gap-3 lg:rounded-none lg:border-x-0 lg:border-t-0 lg:px-4 lg:py-3 lg:last:border-b-0">
                    <p className="text-xs text-[#6e6e73]">Harga Kontrak</p>
                    <p className="mt-1 text-lg font-semibold tabular-nums text-[#0051a8] lg:mt-0 lg:text-[15px]">
                      {formatRupiah(project.contract.price)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#e5e5ea] bg-[#f6f9fe] p-4 lg:flex lg:items-baseline lg:justify-between lg:gap-3 lg:rounded-none lg:border-x-0 lg:border-t-0 lg:px-4 lg:py-3 lg:last:border-b-0">
                    <p className="text-xs text-[#6e6e73]">Kuota Putaran</p>
                    <p className="mt-1 text-lg font-semibold tabular-nums text-[#11786c] lg:mt-0 lg:text-[15px]">
                      {project.contract.revision_quota} Putaran
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#e5e5ea] bg-[#f6f9fe] p-4 lg:flex lg:items-baseline lg:justify-between lg:gap-3 lg:rounded-none lg:border-x-0 lg:border-t-0 lg:px-4 lg:py-3 lg:last:border-b-0">
                    <p className="text-xs text-[#6e6e73]">Harga Putaran tambahan</p>
                    <p className="mt-1 text-lg font-semibold tabular-nums text-[#1d1d1f] lg:mt-0 lg:text-[15px]">
                      {formatRupiah(project.contract.extra_revision_price)}
                    </p>
                  </div>
                </div>

                {/* Rencana Milestone */}
                <div className="rounded-xl lg:col-start-2 border border-[#e5e5ea] bg-[#fbfbfd] p-4">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#6e6e73]">
                    <span className="font-semibold text-[#1d1d1f]">Rencana Milestone</span>
                    <span className="font-mono tabular-nums">Total 100%</span>
                  </div>
                  <ol className="mt-3 space-y-2">
                    {project.contract.milestones.map((plan, idx) => (
                      <li
                        key={`${plan.title}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e5e5ea] bg-white px-3 py-2 text-xs"
                      >
                        <span className="font-medium text-[#1d1d1f]">
                          {idx + 1}. {plan.title}
                        </span>
                        <span className="font-mono tabular-nums text-[#0051a8]">
                          {plan.percent}%
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>

                {/* 8 Butir Scope */}
                <dl className="overflow-hidden rounded-xl border border-[#e5e5ea] bg-white lg:col-start-1 lg:row-span-4">
                  {SCOPE_LABELS.map((item) => (
                    <div
                      key={item.key}
                      className="grid gap-x-7 gap-y-1.5 border-t border-[#e5e5ea] p-5 first:border-t-0 sm:grid-cols-[10.5rem_minmax(0,1fr)]"
                    >
                      <dt className="pt-[3px] text-[13px] leading-normal font-semibold text-[#1d1d1f]">{item.label}</dt>
                      <dd className="max-w-[68ch] text-pretty space-y-[0.85em] whitespace-pre-line text-[15px] leading-[1.7] text-[#1d1d1f]">
                        {(project.contract.scope[item.key] ?? "").split(/\n{2,}/).map((para, i) => {
                          // Paragraf "Label: isi" ditebalkan labelnya agar teks panjang mudah dipindai.
                          const m = para.match(/^([^:\n]{2,40}):\s*([\s\S]*)$/);
                          return (
                            <p key={i}>
                              {m ? (<><strong className="font-semibold">{m[1]}:</strong> {m[2]}</>) : para}
                            </p>
                          );
                        })}
                      </dd>
                    </div>
                  ))}
                </dl>

                {/* Persetujuan Klien atau Status Terkunci */}
                {project.contract.status === "sent" && (
                  <form
                    onSubmit={handleApproveContract}
                    className="rounded-xl lg:col-start-2 border border-[#5485bb] bg-[#eff5fc] p-5"
                  >
                    <label
                      htmlFor="client-contract-approve-name"
                      className="flex items-center gap-2 text-sm font-semibold text-[#0051a8]"
                    >
                      <ShieldCheck size={16} aria-hidden className="shrink-0" />
                      {CONTRACT_APPROVAL_COPY.fieldLabel}
                    </label>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#3d4a5c]">
                      {CONTRACT_APPROVAL_COPY.lockNotice}
                    </p>

                    <div className="mt-3.5 flex flex-col gap-3 sm:flex-row lg:flex-col">
                      <input
                        id="client-contract-approve-name"
                        name="name"
                        type="text"
                        autoComplete="name"
                        maxLength={MAX_CONTRACT_APPROVAL_NAME_CHARS}
                        value={approvalName}
                        onChange={(e) => {
                          setApprovalName(e.target.value);
                          if (contractError) setContractError(null);
                        }}
                        placeholder={`Contoh: ${project.client_name}`}
                        className="h-11 flex-1 rounded-lg border border-[#8cb1d8] bg-white px-3.5 text-sm text-[#1d1d1f] transition-colors motion-reduce:transition-none focus-visible:border-[#0051a8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0051a8]"
                      />
                      <button
                        type="submit"
                        disabled={!approvalName.trim() || approving}
                        className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#0051a8] bg-[#0051a8] px-5 text-sm font-medium text-white transition-colors motion-reduce:transition-none hover:bg-[#00448d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] disabled:cursor-not-allowed disabled:border-[#8cb1d8] disabled:bg-white disabled:text-[#0051a8]"
                      >
                        <ShieldCheck size={16} aria-hidden />
                        {approving
                          ? CONTRACT_APPROVAL_COPY.submittingButton
                          : CONTRACT_APPROVAL_COPY.submitButton}
                      </button>
                    </div>
                  </form>
                )}

                {project.contract.status === "approved" && (
                  <div className="flex lg:col-start-2 flex-wrap items-center justify-between gap-3 rounded-xl border border-verified-green-border/30 bg-verified-green-bg p-4">
                    <div>
                      <p className="text-xs font-semibold text-verified-green-text">
                        {CONTRACT_APPROVAL_COPY.approvedTitle}
                      </p>
                      <p className="mt-1 text-sm font-semibold text-[#1d1d1f]">
                        Disetujui oleh {project.contract.approved_name ?? project.client_name}
                      </p>
                      {project.contract.approved_at && (
                        <p className="mt-0.5 text-xs text-[#48484d]">
                          Waktu persetujuan: {formatWibTimestamp(project.contract.approved_at)}
                        </p>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-medium text-verified-green-text">
                      <Lock size={12} aria-hidden />
                      {CONTRACT_APPROVAL_COPY.lockedBadge}
                    </span>
                  </div>
                )}
              </div>
            </section>
          )}

          {selectedMilestone && (
            <section className="overflow-hidden rounded-2xl border border-[#e5e5ea] bg-white">
              <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e5e5ea] bg-[#fbfbfd] px-6 py-5">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-2xl font-semibold text-balance text-[#1d1d1f]">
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
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-stage-preview-accent">
                    <Layers size={13} aria-hidden />
                    {STAGE_ACCENTS.preview.label}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <dl className="flex divide-x divide-[#e5e5ea] rounded-xl border border-[#e5e5ea] bg-white text-center">
                    <div className="px-4 py-2">
                      <dt className="text-[11px] text-[#6e6e73]">Berkas</dt>
                      <dd className="text-base font-semibold tabular-nums text-[#1d1d1f]">{selectedMilestone.files.length}</dd>
                    </div>
                    <div className="px-4 py-2">
                      <dt className="text-[11px] text-[#6e6e73]">Sisa Putaran</dt>
                      <dd className="text-base font-semibold tabular-nums text-stage-preview-accent">
                        {project.remaining_revision_quota}/{project.contract.revision_quota}
                      </dd>
                    </div>
                  </dl>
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
              </header>
              <div className="grid gap-5 p-6">
                {selectedMilestone.files.length === 0 ? (
                  <p className="text-sm text-[#6e6e73]">Belum ada file unggahan di Milestone ini.</p>
                ) : (
                  <ul className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4">
                    {selectedMilestone.files.map((file) => (
                      <li key={file.id}>
                        <figure className="overflow-hidden rounded-xl border border-[#e5e5ea] bg-white">
                          {file.preview_url && (
                            <img
                              src={file.preview_url}
                              alt={file.name}
                              className="aspect-[4/3] w-full object-cover"
                            />
                          )}
                          <figcaption className="flex items-center justify-between gap-2 border-t border-[#e5e5ea] px-3 py-2.5 text-xs">
                            <span className="truncate font-medium text-[#1d1d1f]">{file.name}</span>
                            <span className="inline-flex shrink-0 items-center gap-1 text-[#6e6e73]">
                              <Lock size={12} aria-hidden />
                              {file.locked ? "Terkunci" : "Terbuka"}
                            </span>
                          </figcaption>
                        </figure>
                      </li>
                    ))}
                  </ul>
                )}

              {selectedMilestone.revision_rounds.length > 0 && (
                <div className="space-y-3 border-t border-[#e5e5ea] pt-5">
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
              </div>
            </section>
          )}

          {activeTab === "paket-bukti" && (
            <EvidenceWorkspace source={{ role: "client", token }} audience="client" />
          )}
        </div>
      </main>
    </div>
  );
}
