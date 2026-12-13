"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
  Briefcase,
  ChevronRight,
  FileCheck,
  FileText,
  Plus,
  QrCode,
  ShieldAlert,
  Upload,
} from "lucide-react";
import { AnimatedRupiah } from "./AnimatedRupiah";
import { DashboardAnalyticsCharts } from "./DashboardAnalyticsCharts";
import {
  DASHBOARD_COPY,
  deriveActionQueue,
  deriveOverviewBillingSummary,
  formatPercentId,
  formatRupiah,
  pickFeaturedAiSuggestion,
  resolveActionQueueTarget,
  summarizeDashboard,
} from "./dashboardModel";
import type {
  ActionQueueItem,
  CurrentUser,
  DashboardProjectItem,
  DashboardStatusFilter,
  Role,
} from "./types";

type OverviewWorkspaceProps = {
  user: CurrentUser & { role: Role };
  projects: DashboardProjectItem[];
  projectsFailed: boolean;
  briefTotal: number;
  referenceDateIso: string;
  projectsSlot: ReactNode;
  onSelectFilter: (filter: DashboardStatusFilter) => void;
  onOpenBriefs: () => void;
  onCreateProject: () => void;
};

type KpiCard = {
  label: string;
  value: ReactNode;
  meta: string;
  metaClass?: string;
  barPercent?: number;
};

/** KPI Klien: yang perlu dibayar dan disetujui, bukan pendapatan. */
function deriveClientKpis(
  projects: DashboardProjectItem[],
  metrics: ReturnType<typeof summarizeDashboard>,
  paidBarPercent: number,
  unpaidMetaClass: string,
): KpiCard[] {
  const unpaidInvoiceCount = projects.reduce((sum, p) => sum + p.unpaidInvoiceCount, 0);
  const submittedMilestones = projects.filter((p) => p.activeMilestoneStatus === "submitted").length;
  const remainingRevisions = Math.max(0, metrics.totalRevisionQuota - metrics.usedRevisions);
  return [
    {
      label: "Tagihan Belum Dibayar",
      value: <AnimatedRupiah value={metrics.unpaidTotal} />,
      meta:
        unpaidInvoiceCount > 0
          ? `${unpaidInvoiceCount} Tagihan menunggu Pembayaranmu`
          : "Tidak ada Tagihan terbuka",
      metaClass: unpaidMetaClass,
    },
    {
      label: "Perlu Persetujuanmu",
      value: `${metrics.sentCount + submittedMilestones}`,
      meta: `${metrics.sentCount} Kontrak · ${submittedMilestones} Milestone`,
    },
    {
      label: "Sudah Dibayar",
      value: formatRupiah(metrics.paidTotal),
      meta: `${metrics.paidInvoicesCount} Tagihan lunas`,
      barPercent: paidBarPercent,
    },
    {
      label: "File Asli Terbuka",
      value: `${metrics.unlockedCount} / ${metrics.projectCount}`,
      meta: `Sisa Putaran ${remainingRevisions}`,
    },
  ];
}

function actionItemAppearance(kind: ActionQueueItem["kind"]): {
  icon: typeof ShieldAlert;
  wrapClass: string;
} {
  switch (kind) {
    case "ai_suggestion":
      return { icon: ShieldAlert, wrapClass: "bg-[#eefaf8] text-[#11786c]" };
    case "draft_contract":
      return { icon: FileText, wrapClass: "bg-[#eff6ff] text-[#0051a8]" };
    case "submit_milestone":
      return { icon: Upload, wrapClass: "border border-[#d2d2d7] bg-[#f5f5f7] text-[#1d1d1f]" };
    case "client_approve_contract":
    case "client_approve_milestone":
      return { icon: FileCheck, wrapClass: "bg-[#eff6ff] text-[#0051a8]" };
    case "client_pay_invoice":
      return {
        icon: QrCode,
        wrapClass: "border border-pending-amber-border bg-pending-amber-bg text-pending-amber-text",
      };
    case "open_briefs":
    default:
      return { icon: Briefcase, wrapClass: "bg-[#eef6e7] text-[#3b6d11]" };
  }
}

/**
 * Workspace tab Ringkasan: pita KPI gelap, grafik analitik, daftar Proyek aktif, antrean aksi, dan Penjaga Scope AI.
 */
export function OverviewWorkspace({
  user,
  projects,
  projectsFailed,
  briefTotal,
  referenceDateIso,
  projectsSlot,
  onSelectFilter,
  onOpenBriefs,
  onCreateProject,
}: OverviewWorkspaceProps) {
  const isFreelancer = user.role === "freelancer";
  const metrics = summarizeDashboard(projects);
  const billingSummary = deriveOverviewBillingSummary(metrics);
  const actionItems = deriveActionQueue(projects, briefTotal, user.role);
  const aiFeaturedProject = pickFeaturedAiSuggestion(projects, user.role);

  const unpaidMetaClass = metrics.unpaidTotal > 0 ? "font-medium text-[#92400e]" : "font-medium text-[#27500a]";
  const kpis: KpiCard[] = isFreelancer
    ? [
        {
          label: DASHBOARD_COPY.billingHeading,
          value: formatPercentId(metrics.paidPercent),
          meta: billingSummary.tone.statusLabel,
          barPercent: billingSummary.clampedPercent,
        },
        {
          label: "Total Kontrak",
          value: <AnimatedRupiah value={metrics.totalContractValue} />,
          meta: `${metrics.projectCount} proyek terdaftar`,
        },
        {
          label: "Tagihan Lunas",
          value: formatRupiah(metrics.paidTotal),
          meta:
            metrics.unpaidTotal > 0
              ? `${formatRupiah(metrics.unpaidTotal)} belum lunas`
              : `${metrics.paidInvoicesCount} Tagihan lunas`,
          metaClass: unpaidMetaClass,
        },
        {
          label: "File Asli Terbuka",
          value: `${metrics.unlockedCount} / ${metrics.projectCount}`,
          meta: `Putaran ${metrics.usedRevisions}/${metrics.totalRevisionQuota}`,
        },
      ]
    : deriveClientKpis(projects, metrics, billingSummary.clampedPercent, unpaidMetaClass);

  const aiCard =
    isFreelancer && aiFeaturedProject?.aiSuggestion ? (
      <section
        aria-labelledby="card-ai-scope-heading"
        className="dashboard-card rounded-2xl border-[1.5px] border-dashed border-[#4ad0be] bg-white p-5"
      >
        <span className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-[#4ad0be] bg-[#eefaf8] px-2.5 py-1 text-[11px] font-medium text-[#11786c]">
          Saran AI · Menunggu konfirmasi
        </span>

        <h2
          id="card-ai-scope-heading"
          className="dashboard-card-title mt-3 text-lg font-semibold leading-snug text-[#1d1d1f]"
        >
          {aiFeaturedProject.aiSuggestion.outOfScopeCount} Permintaan ditandai Di luar scope
        </h2>

        <div className="mt-2">
          <span className="inline-flex items-center rounded-full bg-[#eefaf8] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#11786c]">
            Usulan +{formatRupiah(aiFeaturedProject.aiSuggestion.suggestedPrice)}
          </span>
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-[#1d1d1f]">
          <span className="font-semibold">{aiFeaturedProject.name}</span> ·{" "}
          {aiFeaturedProject.aiSuggestion.summary}
        </p>

        <p className="mt-2 text-xs leading-relaxed text-[#6e6e73]">
          {DASHBOARD_COPY.aiSignalDisclaimer}
        </p>

        <Link
          href={`/projects/${aiFeaturedProject.id}`}
          className="mt-4 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-[#158477] px-4 text-sm font-medium text-white transition-colors hover:bg-[#11786c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
        >
          Tinjau & konfirmasi
          <ChevronRight size={16} aria-hidden />
        </Link>
      </section>
    ) : (
      <section
        aria-labelledby="card-ai-fallback-heading"
        className="dashboard-card dashboard-card-calm flex flex-col gap-3 rounded-2xl border border-[#e5e5ea] bg-white p-[18px]"
      >
        <div className="flex items-baseline justify-between gap-2">
          <h2
            id="card-ai-fallback-heading"
            className="dashboard-card-title text-sm font-semibold text-[#1d1d1f]"
          >
            {isFreelancer ? "Penjaga Scope AI" : "Akses Klien"}
          </h2>
          <span className="font-mono text-[11px] font-semibold tabular-nums text-[#6e6e73]">
            {isFreelancer ? "0 menunggu" : "via /p/{token}"}
          </span>
        </div>

        <div className="flex flex-col gap-1.5 rounded-[10px] border border-[#ececf0] bg-[#fbfbfd] px-3 py-[11px]">
          <p className="text-[12.5px] font-semibold text-[#1d1d1f]">
            {isFreelancer
              ? "Belum ada saran yang perlu ditinjau"
              : "Persetujuan langsung tanpa login"}
          </p>
          <p className="text-xs leading-relaxed text-[#6e6e73]">
            {isFreelancer
              ? "Paket Revisi dari Klien otomatis diberi saran label dan usulan harga — tidak pernah dikirim sebelum kamu konfirmasi."
              : "Kontrak, Milestone, Paket Revisi, dan Tagihan QRIS dibuka lewat tautan proyek dari Freelancer."}
          </p>
        </div>

        {isFreelancer ? (
          <button
            type="button"
            onClick={onCreateProject}
            className="inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-3 text-xs font-semibold text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477]"
          >
            <Plus size={14} aria-hidden />
            Proyek baru
          </button>
        ) : projects[0]?.clientLink ? (
          <Link
            href={projects[0].clientLink}
            className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-3 text-xs font-semibold text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477]"
          >
            Buka link proyek terbaru
            <ChevronRight size={14} aria-hidden />
          </Link>
        ) : null}
      </section>
    );

  const actionQueueCard = (
    <section
      aria-labelledby="card-action-queue-heading"
      className="dashboard-card dashboard-card-calm rounded-2xl border border-[#e5e5ea] bg-white p-5"
    >
      <div>
        <h2
          id="card-action-queue-heading"
          className="dashboard-card-title text-sm font-semibold text-[#1d1d1f]"
        >
          {DASHBOARD_COPY.actionQueueHeading}
        </h2>
        <p className="dashboard-card-sub mt-0.5 text-xs text-[#6e6e73] tabular-nums">
          {actionItems.length} hal perlu ditindaklanjuti
        </p>
      </div>

      {actionItems.length > 0 ? (
        <div className="mt-3 space-y-1">
          {actionItems.map((item) => {
            const { icon: Icon, wrapClass } = actionItemAppearance(item.kind);
            const target = resolveActionQueueTarget(item, user.role);
            const content = (
              <>
                <span
                  className={`flex size-9 shrink-0 items-center justify-center rounded-full ${wrapClass}`}
                  aria-hidden
                >
                  <Icon size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold leading-snug text-[#1d1d1f]">
                    {item.title}
                  </span>
                  <span className="mt-0.5 block text-xs leading-snug text-[#6e6e73]">
                    {item.description}
                  </span>
                </span>
                {target.kind !== "none" && (
                  <ChevronRight
                    size={16}
                    className="shrink-0 text-[#6e6e73]"
                    aria-hidden
                  />
                )}
              </>
            );

            const rowClass =
              "flex min-h-[56px] w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]";

            if (target.kind === "link") {
              return (
                <Link key={item.key} href={target.href} className={`${rowClass} hover:bg-[#f5f5f7]`}>
                  {content}
                </Link>
              );
            }

            if (target.kind === "tab") {
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={onOpenBriefs}
                  className={`cursor-pointer ${rowClass} hover:bg-[#f5f5f7]`}
                >
                  {content}
                </button>
              );
            }

            return (
              <div key={item.key} className={rowClass}>
                {content}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="mt-4 rounded-xl border border-dashed border-[#e5e5ea] bg-[#fbfbfd] p-4 text-center text-xs text-[#6e6e73]">
          Tidak ada tindakan tertunda saat ini.
        </p>
      )}
    </section>
  );

  return (
    <div className="dashboard-overview-stack flex flex-col gap-5">
      {!projectsFailed && (
        <>
          <section
            aria-label="Ringkasan angka utama"
            className="dashboard-kpi-strip grid grid-cols-2 gap-[11px] lg:grid-cols-4"
          >
            {kpis.map((kpi) => (
              <div
                key={kpi.label}
                className="dashboard-kpi-card flex min-w-0 flex-col justify-between gap-2 rounded-2xl border border-[#e5e5ea] bg-white px-[14px] py-[13px]"
              >
                <span className="dashboard-kpi-label font-mono text-[10px] font-semibold tracking-[0.06em] text-[#6e6e73] uppercase">
                  {kpi.label}
                </span>
                <p className="dashboard-kpi-value text-2xl font-bold leading-[1.1] tracking-[-0.03em] tabular-nums text-[#1d1d1f]">
                  {kpi.value}
                </p>
                <div className="space-y-1.5">
                  {kpi.barPercent !== undefined && (
                    <div
                      className="dashboard-kpi-bar-track h-[3px] w-full overflow-hidden rounded-[2px] bg-[#ececf0]"
                      aria-hidden
                    >
                      <div
                        className="dashboard-kpi-bar-fill h-full bg-[#158477] transition-all motion-reduce:transition-none"
                        style={{ width: `${kpi.barPercent}%` }}
                      />
                    </div>
                  )}
                  <p className={`dashboard-kpi-meta text-[11.5px] ${kpi.metaClass ?? "text-[#6e6e73]"}`}>
                    {kpi.meta}
                  </p>
                </div>
              </div>
            ))}
          </section>

          <DashboardAnalyticsCharts
            userId={user.id}
            role={user.role}
            projects={projects}
            metrics={metrics}
            referenceDateIso={referenceDateIso}
            onSelectFilter={onSelectFilter}
          />
        </>
      )}

      <div className="dashboard-accent dashboard-overview-split grid">
        <div className="dashboard-overview-main min-w-0">{projectsSlot}</div>
        <div className="dashboard-overview-rail flex min-w-0 flex-col">
          {actionQueueCard}
          {aiCard}
        </div>
      </div>
    </div>
  );
}
