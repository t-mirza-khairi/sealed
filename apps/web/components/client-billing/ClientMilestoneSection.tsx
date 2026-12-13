"use client";

import Link from "next/link";
import { Layers, Lock } from "lucide-react";
import { STAGE_ACCENTS } from "@/components/stageAccent";
import { useClientProject } from "./ClientProjectShell";
import {
  MILESTONE_STATUS_LABELS,
  clientProjectSectionHref,
  formatRevisionRoundStatusLabel,
  isRevisionItemPending,
  isRevisionRoundPending,
  resolveLowRevisionBadge,
  summarizeProjectBilling,
} from "./billingModel";

export function ClientMilestoneSection({ milestoneId }: { milestoneId: number }) {
  const { token, project } = useClientProject();
  const selectedMilestone = project.milestones.find((m) => m.id === milestoneId);
  if (!selectedMilestone) return null;

  const summary = summarizeProjectBilling(project);
  const lowRevisionLabel = resolveLowRevisionBadge(project, summary.allFinalApprovedAndPaid);

  return (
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
            {lowRevisionLabel && (
              <span className="rounded-full border border-pending-amber-border bg-pending-amber-bg px-2.5 py-0.5 text-xs font-medium text-pending-amber-text">
                {lowRevisionLabel}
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
              <dt className="text-xs text-[#6e6e73]">Berkas</dt>
              <dd className="text-base font-semibold tabular-nums text-[#1d1d1f]">
                {selectedMilestone.files.length}
              </dd>
            </div>
            <div className="px-4 py-2">
              <dt className="text-xs text-[#6e6e73]">Sisa Putaran</dt>
              <dd className="text-base font-semibold tabular-nums text-stage-preview-accent">
                {project.remaining_revision_quota}/{project.contract.revision_quota}
              </dd>
            </div>
          </dl>
          {selectedMilestone.invoices.length > 0 && (
            <Link
              href={clientProjectSectionHref(token, "tagihan")}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#1d1d1f] px-4 text-sm font-medium text-[#f5f5f7] transition-colors motion-reduce:transition-none hover:bg-[#48484d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
            >
              Lihat Tagihan &amp; QRIS →
            </Link>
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
                          const itemPending = isRevisionItemPending(item.status);
                          return (
                            <li
                              key={item.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5"
                            >
                              <span className="min-w-0 flex-1 text-[#1d1d1f]">{item.comment}</span>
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
  );
}
