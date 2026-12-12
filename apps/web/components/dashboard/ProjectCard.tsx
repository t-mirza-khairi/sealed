"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Copy, ExternalLink } from "lucide-react";
import { categoryLabel, type CategoryView } from "../category/categoryModel";
import { CONTRACT_STATUS_META, deriveProjectCardView, formatRupiah } from "./dashboardModel";
import type { DashboardProjectItem, Role } from "./types";

type ProjectCardProps = {
  project: DashboardProjectItem;
  role: Role;
  categories: CategoryView[];
  /** `row` untuk Daftar Proyek Aktif di Ringkasan, `card` untuk grid Proyek Saya. */
  variant: "row" | "card";
};

const HINT_TONE_CLASS = {
  ai: "text-[#11786c]",
  attention: "text-pending-amber-text",
  muted: "text-[#6e6e73]",
} as const;

const AMBER_BADGE =
  "border border-pending-amber-border bg-pending-amber-bg px-2 py-0.5 text-[11px] font-medium text-pending-amber-text";

export function ProjectCard({ project, role, categories, variant }: ProjectCardProps) {
  const view = deriveProjectCardView(project, role);
  const meta = CONTRACT_STATUS_META[project.contractStatus];
  const isRow = variant === "row";
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copyClientLink() {
    const link = project.clientLink;
    const fullUrl = link.startsWith("/") ? `${window.location.origin}${link}` : link;
    try {
      await navigator.clipboard?.writeText(fullUrl);
    } catch {
      // Abaikan bila clipboard ditolak browser
    }
    setCopied(true);
  }

  const subtitle = (
    <p className="text-xs text-[#6e6e73]">
      {categoryLabel(categories, project.category)} · {view.counterpart}
    </p>
  );
  const price = formatRupiah(project.price);
  const unpaidBadge =
    view.unpaidLabel ? (
      <span className={`${isRow ? "rounded-[4px]" : "rounded-full tabular-nums"} ${AMBER_BADGE}`}>
        {view.unpaidLabel}
      </span>
    ) : null;
  const revisionBadge = view.revisionLabel ? (
    <span className={`${isRow ? "rounded-[4px]" : "rounded-full"} ${AMBER_BADGE}`}>
      {view.revisionLabel}
    </span>
  ) : null;
  const hint = (
    <p className={`${isRow ? "" : "mt-3 "}text-xs font-medium ${HINT_TONE_CLASS[view.hintTone]}`}>
      {view.hint}
    </p>
  );
  const actions = (
    <>
      <Link
        href={view.primaryHref}
        className={
          isRow
            ? "inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-[#19514b] px-[13px] text-xs font-semibold text-white transition-colors hover:bg-[#11786c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477]"
            : "dashboard-projects-btn-primary inline-flex h-11 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0051a8]"
        }
      >
        <ExternalLink size={13} aria-hidden />
        {view.primaryLabel}
      </Link>

      {view.canCopyClientLink && (
        <button
          type="button"
          onClick={() => void copyClientLink()}
          className={
            isRow
              ? "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-3 text-xs font-medium text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477]"
              : "dashboard-projects-btn-secondary inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 text-xs font-medium transition-colors"
          }
        >
          {copied ? (
            <>
              <Check size={13} className="text-[#3b6d11]" aria-hidden />
              Tersalin
            </>
          ) : (
            <>
              <Copy size={13} aria-hidden />
              Salin link Klien
            </>
          )}
        </button>
      )}
    </>
  );

  if (isRow) {
    return (
      <article className="py-4 last:pb-1.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            {subtitle}
            <h3 className="mt-0.5 text-sm font-semibold text-[#1d1d1f]">{project.name}</h3>
          </div>
          <span
            className={`shrink-0 rounded-[4px] border px-2 py-0.5 font-mono text-[10.5px] font-semibold ${meta.toneClass}`}
          >
            {meta.label}
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
          <div className="flex flex-wrap items-center gap-2 text-[#6e6e73]">
            <span>{project.activeMilestoneLabel}</span>
            <span aria-hidden>·</span>
            <span>
              Putaran {project.revisionsUsed}/{project.revisionQuota}
            </span>
            {revisionBadge}
            {unpaidBadge && (
              <>
                <span aria-hidden>·</span>
                {unpaidBadge}
              </>
            )}
          </div>
          <span className="font-semibold text-[#1d1d1f]">{price}</span>
        </div>

        <div className="mt-2 h-[3px] w-full overflow-hidden rounded-[2px] bg-[#d9e3e4]">
          <div className="h-full bg-[#158477]" style={{ width: `${view.progress}%` }} />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          {hint}
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        </div>
      </article>
    );
  }

  return (
    <article className="dashboard-projects-card flex flex-col justify-between rounded-2xl border border-[#e5e5ea] bg-white">
      <div className="dashboard-projects-card-top">
        <div className="flex items-start justify-between gap-3">
          <div>
            {subtitle}
            <h2 className="mt-1 text-base font-semibold text-[#1d1d1f]">{project.name}</h2>
          </div>
          <span
            className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${meta.toneClass}`}
          >
            {meta.label}
          </span>
        </div>

        <div className="mt-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#6e6e73]">
              {project.activeMilestoneLabel} · Putaran {project.revisionsUsed}/
              {project.revisionQuota}
            </span>
            <span className="font-semibold tabular-nums text-[#1d1d1f]">{price}</span>
          </div>
          {(revisionBadge || unpaidBadge) && (
            <div className="flex flex-wrap gap-1.5">
              {revisionBadge}
              {unpaidBadge}
            </div>
          )}
          <div className="dashboard-projects-progress-track h-[3px] w-full overflow-hidden rounded-full">
            <div
              className="dashboard-projects-progress-fill h-full rounded-full"
              style={{ width: `${view.progress}%` }}
            />
          </div>
        </div>

        {hint}
      </div>

      <div className="dashboard-projects-card-foot flex flex-wrap items-center justify-between gap-2 border-t border-[#f0f0f3]">
        {actions}
      </div>
    </article>
  );
}
