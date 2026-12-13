"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Lock, PenLine, ShieldCheck } from "lucide-react";
import { STAGE_ACCENTS } from "@/components/stageAccent";
import { useClientProject } from "./ClientProjectShell";
import {
  CONTRACT_APPROVAL_COPY,
  MAX_CONTRACT_APPROVAL_NAME_CHARS,
  formatRupiah,
  formatWibTimestamp,
  resolveLowRevisionBadge,
  summarizeProjectBilling,
} from "./billingModel";
import { approveClientContractAndReload } from "./clientContractApi";
import type { ContractScope } from "./types";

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

export function ClientContractSection() {
  const router = useRouter();
  const { token, project, setProject } = useClientProject();
  const [approvalName, setApprovalName] = useState("");
  const [approving, setApproving] = useState(false);
  const [contractError, setContractError] = useState<string | null>(null);
  const [contractNotice, setContractNotice] = useState<string | null>(null);

  const summary = summarizeProjectBilling(project);
  const lowRevisionLabel = resolveLowRevisionBadge(project, summary.allFinalApprovedAndPaid);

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

  return (
    <section className="overflow-hidden rounded-2xl border border-[#c4cfe2] bg-white selection:bg-[#cfe0f5]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5e5ea] bg-white px-6 py-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#0051a8] px-2.5 py-0.5 text-[11px] font-medium text-white">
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
            {lowRevisionLabel && (
              <span className="inline-flex items-center rounded-full border border-pending-amber-border bg-pending-amber-bg px-2.5 py-0.5 text-[11px] font-medium text-pending-amber-text">
                {lowRevisionLabel}
              </span>
            )}
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 text-sm font-semibold ${
            project.contract.status === "approved"
              ? "text-verified-green-text"
              : "text-pending-amber-text"
          }`}
        >
          {project.contract.status === "approved" ? (
            <Lock size={14} aria-hidden />
          ) : (
            <PenLine size={14} aria-hidden />
          )}
          {project.contract.status === "approved"
            ? CONTRACT_APPROVAL_COPY.lockedBadge
            : "Menunggu persetujuan"}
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
          <div className="rounded-xl border border-[#e5e5ea] bg-[#f6f9fe] p-4 lg:flex lg:items-baseline lg:justify-between lg:gap-3 lg:rounded-none lg:border-x-0 lg:border-t-0 lg:bg-transparent lg:px-4 lg:py-3 lg:last:border-b-0">
            <p className="text-xs text-[#6e6e73]">Harga Kontrak</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-[#0051a8] lg:mt-0 lg:text-[15px]">
              {formatRupiah(project.contract.price)}
            </p>
          </div>
          <div className="rounded-xl border border-[#e5e5ea] bg-[#f6f9fe] p-4 lg:flex lg:items-baseline lg:justify-between lg:gap-3 lg:rounded-none lg:border-x-0 lg:border-t-0 lg:bg-transparent lg:px-4 lg:py-3 lg:last:border-b-0">
            <p className="text-xs text-[#6e6e73]">Kuota Putaran</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-[#11786c] lg:mt-0 lg:text-[15px]">
              {project.contract.revision_quota} Putaran
            </p>
          </div>
          <div className="rounded-xl border border-[#e5e5ea] bg-[#f6f9fe] p-4 lg:flex lg:items-baseline lg:justify-between lg:gap-3 lg:rounded-none lg:border-x-0 lg:border-t-0 lg:bg-transparent lg:px-4 lg:py-3 lg:last:border-b-0">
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
          <ol className="mt-2 divide-y divide-[#e5e5ea]">
            {project.contract.milestones.map((plan, idx) => (
              <li
                key={`${plan.title}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
              >
                <span className="font-medium text-[#1d1d1f]">
                  {idx + 1}. {plan.title}
                </span>
                <span className="font-mono tabular-nums text-[#0051a8]">{plan.percent}%</span>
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
              <dt className="pt-[3px] text-[13px] leading-normal font-semibold text-[#1d1d1f]">
                {item.label}
              </dt>
              <dd className="max-w-[68ch] text-pretty space-y-[0.85em] whitespace-pre-line text-[15px] leading-[1.7] text-[#1d1d1f]">
                {(project.contract.scope[item.key] ?? "").split(/\n{2,}/).map((para, i) => {
                  const m = para.match(/^([^:\n]{2,40}):\s*([\s\S]*)$/);
                  return (
                    <p key={i}>
                      {m ? (
                        <>
                          <strong className="font-semibold">{m[1]}:</strong> {m[2]}
                        </>
                      ) : (
                        para
                      )}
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
  );
}
