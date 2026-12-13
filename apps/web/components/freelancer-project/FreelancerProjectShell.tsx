"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  FileCheck,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Logo, LogoMark } from "@/components/Logo";
import { SampleImageButton } from "@/components/demo/SampleImageButton";
import { MilestoneActions } from "./MilestoneActions";
import { STAGE_ACCENTS, getBillingStageTone } from "@/components/stageAccent";
import type {
  ContractScope,
  MilestonePlan,
  ProjectApiResponse,
} from "@/components/dashboard/types";
import {
  fetchProject,
  saveContractAndReload,
  sendContractAndReload,
  withdrawContractAndReload,
  type ContractMutationResult,
} from "./contractApi";
import {
  CONTRACT_STATUS_META,
  MAX_MILESTONES,
  MAX_SCOPE_CHARS,
  MIN_MILESTONES,
  SCOPE_LABELS,
  buildContractFormState,
  buildFullClientUrl,
  formatRupiah,
  formatWibTimestamp,
  isContractFormDirty,
  resolveContractViewMode,
  validateContractDraft,
  type ContractFieldErrors,
  type ContractFormState,
} from "./contractModel";
import { categoryLabel } from "../category/categoryModel";
import { useCategories } from "../category/useCategories";

type FreelancerProjectShellProps = {
  initialProject: ProjectApiResponse;
};

const MILESTONE_STATUS_LABEL: Record<string, { label: string; toneClass: string }> = {
  in_progress: {
    label: "Sedang dikerjakan",
    toneClass: "border-[#d2d2d7] bg-[#f5f5f7] text-[#48484d]",
  },
  submitted: {
    label: "Menunggu tinjauan",
    toneClass:
      "border-pending-amber-border bg-pending-amber-bg text-pending-amber-text",
  },
  approved: {
    label: "Disetujui",
    toneClass:
      "border-verified-green-border/30 bg-verified-green-bg text-verified-green-text",
  },
};

export function FreelancerProjectShell({
  initialProject,
}: FreelancerProjectShellProps) {
  const [categories] = useCategories();
  const router = useRouter();
  const [project, setProject] = useState<ProjectApiResponse>(initialProject);
  const [form, setForm] = useState<ContractFormState>(() =>
    buildContractFormState(initialProject.contract),
  );
  const [fieldErrors, setFieldErrors] = useState<ContractFieldErrors>({});
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<
    "save" | "send" | "withdraw" | null
  >(null);
  const [origin, setOrigin] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const { contract } = project;
  const viewMode = resolveContractViewMode(contract.status);
  const statusMeta = CONTRACT_STATUS_META[contract.status];
  const fullClientUrl = buildFullClientUrl(origin, project.client_link ?? "");
  const isBusy = busyAction !== null;

  const totalMilestonePercent = form.milestones.reduce(
    (sum, m) => sum + (Number.isFinite(m.percent) ? m.percent : 0),
    0,
  );

  function applyMutationResult(
    result: ContractMutationResult,
    successNotice: string,
  ): boolean {
    if (result.kind === "unauthenticated") {
      router.replace("/login");
      return false;
    }
    if (result.kind === "not_found") {
      router.replace("/dashboard");
      return false;
    }
    if (result.kind === "conflict") {
      setErrorBanner(result.message);
      setNoticeBanner(null);
      if (result.project) {
        setProject(result.project);
        setForm(buildContractFormState(result.project.contract));
        setFieldErrors({});
      }
      router.refresh();
      return false;
    }
    if (result.kind === "error") {
      setErrorBanner(result.message);
      setNoticeBanner(null);
      return false;
    }
    setProject(result.project);
    setForm(buildContractFormState(result.project.contract));
    setFieldErrors({});
    setErrorBanner(null);
    setNoticeBanner(successNotice);
    router.refresh();
    return true;
  }

  async function handleSaveDraft() {
    if (!viewMode.isEditable || isBusy) return;
    const validation = validateContractDraft(form);
    if (!validation.ok) {
      setFieldErrors(validation.fieldErrors);
      setErrorBanner(validation.message);
      setNoticeBanner(null);
      return;
    }

    setBusyAction("save");
    setErrorBanner(null);
    setNoticeBanner(null);
    try {
      const res = await saveContractAndReload(project.id, validation.payload);
      applyMutationResult(res, "Draft Kontrak tersimpan dan Milestone diperbarui.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSendContract() {
    if (!viewMode.canSend || isBusy) return;
    setErrorBanner(null);
    setNoticeBanner(null);

    if (isContractFormDirty(form, contract)) {
      const validation = validateContractDraft(form);
      if (!validation.ok) {
        setFieldErrors(validation.fieldErrors);
        setErrorBanner(validation.message);
        return;
      }
      setBusyAction("send");
      try {
        const saveRes = await saveContractAndReload(project.id, validation.payload);
        if (saveRes.kind !== "ok") {
          applyMutationResult(saveRes, "");
          return;
        }
        setProject(saveRes.project);
        setForm(buildContractFormState(saveRes.project.contract));
        setFieldErrors({});
        const sendRes = await sendContractAndReload(project.id);
        applyMutationResult(
          sendRes,
          "Kontrak dikirim ke Klien dan kini berstatus hanya-baca.",
        );
      } finally {
        setBusyAction(null);
      }
      return;
    }

    setBusyAction("send");
    try {
      const res = await sendContractAndReload(project.id);
      applyMutationResult(
        res,
        "Kontrak dikirim ke Klien dan kini berstatus hanya-baca.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleWithdrawContract() {
    if (!viewMode.canWithdraw || isBusy) return;
    setBusyAction("withdraw");
    setErrorBanner(null);
    setNoticeBanner(null);
    try {
      const res = await withdrawContractAndReload(project.id);
      applyMutationResult(
        res,
        "Kontrak ditarik kembali ke draft dan dapat disunting lagi.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCopyClientLink() {
    if (!fullClientUrl) return;
    try {
      await navigator.clipboard.writeText(fullClientUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      setErrorBanner("Gagal menyalin link. Salin manual dari kolom URL.");
    }
  }

  function updateScope(key: keyof ContractScope, value: string) {
    setForm((prev) => ({
      ...prev,
      scope: { ...prev.scope, [key]: value },
    }));
  }

  function updateMilestone(
    index: number,
    patch: Partial<MilestonePlan>,
  ) {
    setForm((prev) => ({
      ...prev,
      milestones: prev.milestones.map((m, idx) =>
        idx === index ? { ...m, ...patch } : m,
      ),
    }));
  }

  function addMilestone() {
    if (form.milestones.length >= MAX_MILESTONES) return;
    setForm((prev) => ({
      ...prev,
      milestones: [
        ...prev.milestones,
        { title: `Milestone ${prev.milestones.length + 1}`, percent: 10 },
      ],
    }));
  }

  function removeMilestone(index: number) {
    if (form.milestones.length <= MIN_MILESTONES) return;
    setForm((prev) => ({
      ...prev,
      milestones: prev.milestones.filter((_, idx) => idx !== index),
    }));
  }

  const milestonesToDisplay =
    project.milestones && project.milestones.length > 0
      ? project.milestones
      : contract.milestones.map((plan, idx) => ({
          id: -(idx + 1),
          title: plan.title,
          percent: plan.percent,
          status: "in_progress" as const,
          files: [],
          selected_file_id: null,
          invoices: [],
        }));

  const hasAnyInvoices = milestonesToDisplay.some(
    (m) => m.invoices.length > 0,
  );
  const allPaid =
    hasAnyInvoices &&
    milestonesToDisplay.every((m) =>
      m.invoices.every((inv) => inv.status === "paid"),
    );
  const allFilesUnlocked =
    milestonesToDisplay.length > 0 &&
    milestonesToDisplay.every((m) => m.status === "approved") &&
    allPaid;
  const billingTone = getBillingStageTone(
    !hasAnyInvoices ? "none" : allPaid ? "paid" : "unpaid",
  );

  return (
    <div className="min-h-svh bg-[#f5f5f7] pb-16 text-[#1d1d1f] [color-scheme:light]">
      <header className="border-b border-[#e5e5ea] bg-white">
        <div className="mx-auto grid max-w-[1320px] grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3 px-4 py-3.5 [grid-template-areas:'nav_nav'_'id_actions'] sm:px-6 lg:grid-cols-[1fr_minmax(0,auto)_1fr] lg:[grid-template-areas:'nav_id_actions']">
          <div className="flex [grid-area:nav] items-center gap-3">
            <Link
              href="/projects"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#e5e5ea] bg-white px-3 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477]"
            >
              <ArrowLeft size={14} aria-hidden />
              Proyek saya
            </Link>
            <Logo className="text-base text-[#1d1d1f]" />
          </div>
          <div className="min-w-0 [grid-area:id] lg:text-center">
            <h1 className="truncate text-xl font-semibold text-[#1d1d1f]">
              {project.name}
            </h1>
            <p className="truncate text-sm text-[#6e6e73]">
              {categoryLabel(categories, project.category)} · Klien:{" "}
              {project.client_name}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 justify-self-end [grid-area:actions]">
            <span
              data-status={contract.status}
              className="project-contract-status inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold tracking-tight"
            >
              {viewMode.isLocked && <Lock size={12} aria-hidden />}
              {statusMeta.label}
            </span>
            <Link
              href={`/projects/${project.id}/evidence`}
              className="project-evidence-link inline-flex h-11 items-center gap-1.5 rounded-lg border px-4 text-xs font-semibold"
            >
              <FileCheck size={14} aria-hidden />
              Paket Bukti
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] space-y-5 px-4 py-6 sm:px-6">
        {errorBanner && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-[#b91c1c]/40 bg-[#fef2f2] px-4 py-3 text-sm text-[#991b1b]"
          >
            <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden />
            <p className="leading-relaxed font-medium">{errorBanner}</p>
          </div>
        )}

        {noticeBanner && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-start gap-2.5 rounded-xl border border-verified-green-border/30 bg-verified-green-bg px-4 py-3 text-sm text-verified-green-text"
          >
            <Check size={16} className="mt-0.5 shrink-0" aria-hidden />
            <p className="leading-relaxed font-medium">{noticeBanner}</p>
          </div>
        )}

        <div className="project-workbench">
          <div className="project-spine">
            {project.client_link && (
              <section
                aria-label="Link proyek untuk Klien"
                className="project-spine-card rounded-2xl border border-[#e5e5ea] bg-white"
              >
                    <p className="text-sm font-semibold text-[#1d1d1f]">
                      Link proyek untuk Klien
                    </p>
                    <p className="mt-1.5 truncate rounded-lg border border-[#e5e5ea] bg-[#fbfbfd] px-2.5 py-1.5 font-mono text-xs text-[#48484d]">
                      {fullClientUrl}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyClientLink()}
                        className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#0e6359] bg-[#158477] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#11786c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477]"
                      >
                        {copiedLink ? (
                          <>
                            <Check size={14} className="text-white" aria-hidden />
                            Tersalin
                          </>
                        ) : (
                          <>
                            <Copy size={14} aria-hidden />
                            Salin link
                          </>
                        )}
                      </button>
                      {contract.status !== "draft" && (
                        <Link
                          href={project.client_link}
                          className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-3 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                        >
                          <ExternalLink size={14} aria-hidden />
                          Tampilan Klien
                        </Link>
                      )}
                    </div>
                    <p className="mt-2.5 text-balance text-sm leading-relaxed text-[#6e6e73]">
                      {contract.status === "draft"
                        ? "Token menjadi kunci akses Klien setelah Kontrak dikirim."
                        : "Klien dapat meninjau Kontrak, Milestone, dan Tagihan tanpa akun."}
                    </p>
                  </section>
                )}

                <section
                  aria-labelledby="freelancer-milestones-heading"
                  className="project-spine-card project-spine-milestones rounded-2xl border bg-white"
                >
                  <div className="project-spine-milestones-header flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2
                        id="freelancer-milestones-heading"
                        className="project-spine-milestones-title text-lg font-semibold"
                      >
                        Milestone & Tagihan
                      </h2>
                      <p className="project-spine-milestones-sub mt-0.5 text-sm">
                        Sisa kuota:{" "}
                        <span className="project-spine-milestones-quota font-semibold tabular-nums">
                          {project.remaining_revision_quota ??
                            project.contract.revision_quota}
                          /{project.contract.revision_quota} Putaran
                        </span>
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${billingTone.badgeClass}`}
                    >
                      {STAGE_ACCENTS.billing.label} · {billingTone.statusLabel}
                    </span>
                  </div>

                  <div className="project-spine-list divide-y">
                    {milestonesToDisplay.map((ms, idx) => {
                      const msMeta =
                        MILESTONE_STATUS_LABEL[ms.status] ??
                        MILESTONE_STATUS_LABEL.in_progress;
                      const shareAmount = Math.floor(
                        (contract.price * ms.percent) / 100,
                      );
                      return (
                        <article
                          key={ms.id}
                          className="project-spine-milestones-item py-3.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="project-spine-milestones-index inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums">
                                  {idx + 1}
                                </span>
                                <h3 className="truncate text-sm font-semibold text-[#1d1d1f]">
                                  {ms.title}
                                </h3>
                              </div>
                              <p className="project-spine-milestones-sub mt-1 text-sm tabular-nums">
                                {ms.percent}% · {formatRupiah(shareAmount)}
                              </p>
                            </div>

                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${msMeta.toneClass}`}
                            >
                              {msMeta.label}
                            </span>
                          </div>

                          {contract.status === "approved" && ms.status === "in_progress" && (
                            <SampleImageButton
                              projectId={project.id}
                              milestoneId={ms.id}
                              isFinal={idx === milestonesToDisplay.length - 1}
                              onUploaded={async () => {
                                const res = await fetchProject(project.id);
                                if (res.kind === "ok") {
                                  setProject(res.project);
                                  router.refresh();
                                }
                              }}
                            />
                          )}

                          <MilestoneActions
                            projectId={project.id}
                            milestone={ms}
                            contractApproved={contract.status === "approved"}
                            isFinal={idx === milestonesToDisplay.length - 1}
                            onResult={applyMutationResult}
                          />

                          {ms.invoices.length > 0 && (
                            <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[#e5e5ea] pt-2">
                              {ms.invoices.map((inv) => (
                                <span
                                  key={inv.id}
                                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums ${
                                    inv.status === "paid"
                                      ? "bg-verified-green-bg text-verified-green-text"
                                      : "border border-pending-amber-border bg-pending-amber-bg text-pending-amber-text"
                                  }`}
                                >
                                  {formatRupiah(inv.amount)} ·{" "}
                                  {inv.status === "paid" ? "Lunas" : "Belum lunas"}
                                </span>
                              ))}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>

                  <p className="project-spine-milestones-note mt-1 flex items-start gap-2 border-t pt-3.5 text-balance text-sm leading-relaxed">
                    {allFilesUnlocked ? (
                      <>
                        <ShieldCheck
                          size={14}
                          className="mt-0.5 shrink-0 text-verified-green-text"
                          aria-hidden
                        />
                        <span>
                          Milestone final disetujui dan seluruh Tagihan lunas. File asli
                          proyek sudah terbuka untuk diunduh Klien.
                        </span>
                      </>
                    ) : (
                      <>
                        <Lock
                          size={13}
                          className="project-spine-milestones-note-icon mt-0.5 shrink-0"
                          aria-hidden
                        />
                        <span>
                          File asli proyek tetap tersegel hingga Milestone final disetujui
                          dan seluruh Tagihan proyek lunas lewat QRIS.
                        </span>
                      </>
                    )}
                  </p>
                </section>
              </div>

              <section aria-labelledby="freelancer-contract-heading" className="min-w-0">
                <div className="contract-sheet rounded-2xl border border-[#d2d2d7] bg-white p-6">
                  <div className="contract-sheet-header flex items-start justify-between gap-3 border-b border-[#e5e5ea] pb-4">
                    <div className="flex items-center gap-2.5">
                      <LogoMark className="h-6 w-auto text-[#1d1d1f]" />
                      <div>
                        <h2
                          id="freelancer-contract-heading"
                          className="contract-sheet-title text-lg font-bold tracking-tight text-[#1d1d1f]"
                        >
                          KONTRAK
                        </h2>
                        <p className="contract-sheet-muted text-sm text-[#6e6e73]">
                          8 Butir Kesepakatan Awal
                        </p>
                      </div>
                    </div>

                    {viewMode.isLocked ? (
                      <div className="-rotate-3 rounded border-2 border-dashed border-[#0051a8] px-2.5 py-1 text-xs font-bold tracking-widest text-[#0051a8]">
                        TERKUNCI
                      </div>
                    ) : (
                      <span className="contract-sheet-badge rounded-full border px-2.5 py-0.5 text-xs font-medium">
                        8 Butir
                      </span>
                    )}
                  </div>

                  <div className="contract-finance-strip border-b border-[#e5e5ea]">
                    <div className="contract-finance-price border-b border-[#e5e5ea] pb-3">
                      <label
                        htmlFor="contract-price"
                        className="contract-sheet-muted block text-xs font-medium text-[#6e6e73]"
                      >
                        Harga proyek (Rp)
                      </label>
                      {viewMode.isEditable ? (
                        <>
                          <input
                            id="contract-price"
                            type="number"
                            min={1}
                            step={1}
                            value={Number.isFinite(form.price) ? form.price : ""}
                            onChange={(e) =>
                              setForm((prev) => ({
                                ...prev,
                                price:
                                  e.target.value === ""
                                    ? Number.NaN
                                    : Math.trunc(Number(e.target.value)),
                              }))
                            }
                            aria-invalid={Boolean(fieldErrors.price)}
                            className="mt-1 w-full rounded-lg border border-[#d2d2d7] bg-white px-2.5 py-1.5 text-[1.375rem] leading-tight font-semibold tracking-tight tabular-nums text-[#1d1d1f] focus-visible:outline-2 focus-visible:outline-[#158477]"
                          />
                          {fieldErrors.price && (
                            <p className="mt-1 text-xs text-[#b91c1c]">
                              {fieldErrors.price}
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="mt-1 py-1.5 text-[1.375rem] leading-tight font-semibold tracking-tight tabular-nums text-[#1d1d1f]">
                          {formatRupiah(contract.price)}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="contract-revision-quota"
                        className="contract-sheet-muted block text-xs font-medium text-[#6e6e73]"
                      >
                        Kuota Putaran
                      </label>
                      {viewMode.isEditable ? (
                        <>
                          <input
                            id="contract-revision-quota"
                            type="number"
                            min={0}
                            max={100}
                            step={1}
                            value={
                              Number.isFinite(form.revision_quota)
                                ? form.revision_quota
                                : ""
                            }
                            onChange={(e) =>
                              setForm((prev) => ({
                                ...prev,
                                revision_quota:
                                  e.target.value === ""
                                    ? Number.NaN
                                    : Math.trunc(Number(e.target.value)),
                              }))
                            }
                            aria-invalid={Boolean(fieldErrors.revision_quota)}
                            className="mt-1 w-full rounded-lg border border-[#d2d2d7] bg-white px-2.5 py-2 text-sm font-semibold tabular-nums text-[#1d1d1f] focus-visible:outline-2 focus-visible:outline-[#158477]"
                          />
                          {fieldErrors.revision_quota && (
                            <p className="mt-1 text-xs text-[#b91c1c]">
                              {fieldErrors.revision_quota}
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="mt-1.5 text-sm font-semibold tabular-nums text-[#1d1d1f]">
                          {contract.revision_quota} Putaran
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="contract-extra-revision-price"
                        className="contract-sheet-muted block text-xs font-medium text-[#6e6e73]"
                      >
                        Putaran tambahan (Rp)
                      </label>
                      {viewMode.isEditable ? (
                        <>
                          <input
                            id="contract-extra-revision-price"
                            type="number"
                            min={1}
                            step={1}
                            value={
                              Number.isFinite(form.extra_revision_price)
                                ? form.extra_revision_price
                                : ""
                            }
                            onChange={(e) =>
                              setForm((prev) => ({
                                ...prev,
                                extra_revision_price:
                                  e.target.value === ""
                                    ? Number.NaN
                                    : Math.trunc(Number(e.target.value)),
                              }))
                            }
                            aria-invalid={Boolean(fieldErrors.extra_revision_price)}
                            className="mt-1 w-full rounded-lg border border-[#d2d2d7] bg-white px-2.5 py-2 text-sm font-semibold tabular-nums text-[#1d1d1f] focus-visible:outline-2 focus-visible:outline-[#158477]"
                          />
                          {fieldErrors.extra_revision_price && (
                            <p className="mt-1 text-xs text-[#b91c1c]">
                              {fieldErrors.extra_revision_price}
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="mt-1.5 text-sm font-semibold tabular-nums text-[#1d1d1f]">
                          {formatRupiah(contract.extra_revision_price)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="contract-milestone-section">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="contract-sheet-section-heading text-sm font-semibold text-[#1d1d1f]">
                          Rencana Milestone ({viewMode.isEditable ? form.milestones.length : contract.milestones.length})
                        </h3>
                        <p className="contract-sheet-muted text-sm text-[#6e6e73]">
                          Milestone terakhir menjadi Milestone final.
                        </p>
                      </div>

                      {viewMode.isEditable && (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                            totalMilestonePercent === 100
                              ? "bg-verified-green-bg text-verified-green-text"
                              : "border border-pending-amber-border bg-pending-amber-bg text-pending-amber-text"
                          }`}
                        >
                          Total {totalMilestonePercent}%
                        </span>
                      )}
                    </div>

                    {viewMode.isEditable ? (
                      <div className="contract-milestone-list">
                        {form.milestones.map((ms, idx) => {
                          const itemErr = fieldErrors.milestoneItems?.[idx];
                          const estAmount =
                            Number.isFinite(form.price) &&
                            Number.isFinite(ms.percent)
                              ? Math.floor((form.price * ms.percent) / 100)
                              : 0;
                          return (
                            <div
                              key={idx}
                              className="border-b border-[#e5e5ea] last:border-b-0"
                            >
                              <div className="contract-milestone-row">
                                <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold tabular-nums text-[#1d1d1f] ring-1 ring-[#e5e5ea]">
                                  {idx + 1}
                                </span>
                                <input
                                  type="text"
                                  value={ms.title}
                                  onChange={(e) =>
                                    updateMilestone(idx, { title: e.target.value })
                                  }
                                  aria-label={`Judul Milestone ${idx + 1}`}
                                  placeholder="Mis. Konsep awal"
                                  className="min-w-0 rounded-lg border border-[#d2d2d7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1d1d1f] focus-visible:outline-2 focus-visible:outline-[#158477]"
                                />
                                <div className="contract-milestone-percent flex items-center gap-1">
                                  <input
                                    type="number"
                                    min={1}
                                    max={100}
                                    step={1}
                                    value={
                                      Number.isFinite(ms.percent) ? ms.percent : ""
                                    }
                                    onChange={(e) =>
                                      updateMilestone(idx, {
                                        percent:
                                          e.target.value === ""
                                            ? Number.NaN
                                            : Math.trunc(Number(e.target.value)),
                                      })
                                    }
                                    aria-label={`Persentase Milestone ${idx + 1}`}
                                    className="w-16 rounded-lg border border-[#d2d2d7] bg-white px-2 py-1.5 text-right text-xs font-semibold tabular-nums text-[#1d1d1f] focus-visible:outline-2 focus-visible:outline-[#158477]"
                                  />
                                  <span className="contract-sheet-muted text-xs text-[#6e6e73]">%</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeMilestone(idx)}
                                  disabled={
                                    form.milestones.length <= MIN_MILESTONES
                                  }
                                  aria-label={`Hapus Milestone ${idx + 1}`}
                                  className="contract-milestone-delete inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#e5e5ea] bg-white text-[#6e6e73] hover:bg-[#f5f5f7] hover:text-[#b91c1c] disabled:cursor-not-allowed disabled:opacity-35"
                                >
                                  <Trash2 size={13} aria-hidden />
                                </button>
                                <div className="contract-milestone-meta contract-sheet-muted text-xs text-[#6e6e73]">
                                  <span>
                                    {idx === form.milestones.length - 1
                                      ? "Final"
                                      : "Antara"}
                                  </span>
                                  <span className="tabular-nums">
                                    {formatRupiah(estAmount)}
                                  </span>
                                </div>
                              </div>
                              {itemErr && (
                                <p className="px-3 pb-2 text-xs text-[#b91c1c]">
                                  {itemErr}
                                </p>
                              )}
                            </div>
                          );
                        })}

                        {(fieldErrors.milestonesCount ||
                          fieldErrors.milestonesTotal) && (
                          <p className="text-xs font-medium text-[#b91c1c]">
                            {fieldErrors.milestonesCount ??
                              fieldErrors.milestonesTotal}
                          </p>
                        )}

                        <button
                          type="button"
                          onClick={addMilestone}
                          disabled={form.milestones.length >= MAX_MILESTONES}
                          className="contract-sheet-island inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#d2d2d7] bg-white px-3 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7] disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <Plus size={14} aria-hidden />
                          Tambah Milestone ({form.milestones.length}/{MAX_MILESTONES})
                        </button>
                      </div>
                    ) : (
                      <ol className="contract-milestone-list">
                        {contract.milestones.map((ms, idx) => (
                          <li
                            key={`${ms.title}-${idx}`}
                            className="flex items-center justify-between border-b border-[#e5e5ea] py-2.5 text-sm last:border-b-0"
                          >
                            <span className="font-medium text-[#1d1d1f]">
                              {idx + 1}. {ms.title}
                            </span>
                            <span className="contract-sheet-muted tabular-nums text-[#6e6e73]">
                              {ms.percent}% ·{" "}
                              {formatRupiah(
                                Math.floor((contract.price * ms.percent) / 100),
                              )}
                            </span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>

                  <div className="contract-scope border-t border-[#e5e5ea]">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="contract-sheet-section-heading text-sm font-semibold tracking-wide text-[#48484d] uppercase">
                        8 Butir Scope
                      </h3>
                      <span className="contract-sheet-muted text-xs">
                        3 bagian dapat dilipat
                      </span>
                    </div>
                    <div className="contract-scope-groups">
                      {[
                        { title: "Hasil & Format", range: "1–3", items: SCOPE_LABELS.slice(0, 3) },
                        { title: "Putaran, Pembayaran & Tenggat", range: "4–6", items: SCOPE_LABELS.slice(3, 6) },
                        { title: "Batasan & Hak Pakai", range: "7–8", items: SCOPE_LABELS.slice(6, 8) },
                      ].map((group) => (
                        <details key={group.title} open className="contract-scope-group">
                          <summary className="contract-scope-summary">
                            <span className="text-sm font-semibold text-[#1d1d1f]">
                              {group.title}
                            </span>
                            <span className="contract-sheet-muted font-mono text-xs tabular-nums">
                              Butir {group.range}
                            </span>
                          </summary>
                          {viewMode.isEditable ? (
                            <div className="contract-scope-body">
                              {group.items.map((item) => {
                                const val = form.scope[item.key] ?? "";
                                const charCount = [...val].length;
                                const err = fieldErrors.scope?.[item.key];
                                const inputId = `scope-${item.key}`;
                                return (
                                  <div key={item.key}>
                                    <div className="flex items-center justify-between gap-2">
                                      <label
                                        htmlFor={inputId}
                                        className="text-sm font-semibold text-[#1d1d1f]"
                                      >
                                        {item.label}
                                      </label>
                                      <span
                                        className={`contract-sheet-muted font-mono text-xs tabular-nums ${
                                          charCount > MAX_SCOPE_CHARS
                                            ? "font-semibold text-[#b91c1c]"
                                            : "text-[#6e6e73]"
                                        }`}
                                      >
                                        {charCount}/{MAX_SCOPE_CHARS}
                                      </span>
                                    </div>
                                    <textarea
                                      id={inputId}
                                      rows={1}
                                      value={val}
                                      onChange={(e) =>
                                        updateScope(item.key, e.target.value)
                                      }
                                      aria-invalid={Boolean(err)}
                                      className="contract-scope-field mt-1 min-h-8 w-full resize-none field-sizing-content rounded-lg border border-[#d8dce3] bg-[#fafbfc] px-2.5 py-1.5 text-sm leading-relaxed text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
                                    />
                                    {err && (
                                      <p className="mt-1 text-xs text-[#b91c1c]">
                                        {err}
                                      </p>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <dl className="contract-scope-body divide-y divide-[#f0f0f3] text-sm">
                              {group.items.map((item) => (
                                <div key={item.key} className="pt-2 first:pt-0">
                                  <dt className="font-semibold text-[#1d1d1f]">
                                    {item.label}
                                  </dt>
                                  <dd className="contract-sheet-muted mt-0.5 whitespace-pre-wrap leading-relaxed text-[#48484d]">
                                    {contract.scope[item.key] || "-"}
                                  </dd>
                                </div>
                              ))}
                            </dl>
                          )}
                        </details>
                      ))}
                    </div>
                  </div>

                  <div className="contract-sheet-footer sticky bottom-0 z-[1] -mx-6 -mb-6 mt-5 rounded-b-2xl border-t border-[#e5e5ea] bg-white/95 px-6 py-4 backdrop-blur-md">
                    {viewMode.isLocked && (
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-[#0051a8]/20 bg-[#eef4fc] p-3.5 text-sm">
                        <div>
                          <p className="font-semibold text-[#0051a8]">
                            Disetujui oleh {contract.approved_name ?? project.client_name}
                          </p>
                          {contract.approved_at && (
                            <p className="mt-0.5 text-[#48484d]">
                              {formatWibTimestamp(contract.approved_at)}
                            </p>
                          )}
                        </div>
                        <ShieldCheck
                          size={20}
                          className="shrink-0 text-[#0051a8]"
                          aria-hidden
                        />
                      </div>
                    )}

                    {viewMode.canWithdraw && (
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <p className="contract-sheet-muted text-sm leading-relaxed text-[#6e6e73]">
                          Kontrak sedang ditinjau Klien dan tampil hanya-baca. Tarik
                          kembali ke draft bila perlu diubah sebelum Klien setuju.
                        </p>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleWithdrawContract()}
                          className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#d2d2d7] bg-white px-5 text-xs font-semibold text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <RotateCcw size={14} aria-hidden />
                          {busyAction === "withdraw"
                            ? "Menarik kembali..."
                            : "Tarik kembali"}
                        </button>
                      </div>
                    )}

                    {viewMode.isEditable && (
                      <div className="flex flex-wrap justify-end gap-3">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleSaveDraft()}
                          className="inline-flex h-11 min-w-[140px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-4 text-xs font-semibold text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Save size={14} aria-hidden />
                          {busyAction === "save" ? "Menyimpan..." : "Simpan draft"}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleSendContract()}
                          className="inline-flex h-11 min-w-[160px] cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#158477] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#11786c] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Send size={14} aria-hidden />
                          {busyAction === "send"
                            ? "Mengirim..."
                            : "Kirim kontrak"}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            </div>
      </main>
    </div>
  );
}
