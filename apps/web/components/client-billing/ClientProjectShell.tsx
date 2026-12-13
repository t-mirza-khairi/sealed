"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  FileText,
  Layers,
  Link2,
  Receipt,
  ShieldCheck,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { MobileBottomTaskbar } from "@/components/MobileBottomTaskbar";
import type { CurrentUser } from "@/components/dashboard/types";
import { type BillingToneState } from "@/components/stageAccent";
import {
  BILLING_COPY,
  clientProjectSectionHref,
  deriveEvidenceTimeline,
  deriveProjectMonogram,
  isRevisionRoundPending,
  resolveClientBillingNavState,
  resolveClientTabFromPathname,
  resolveClientTabStage,
  resolveDefaultClientTab,
  summarizeProjectBilling,
  type ClientTabKey,
} from "./billingModel";
import type { ClientProjectView } from "./types";
import { categoryLabel as labelOf } from "../category/categoryModel";
import { useCategories } from "../category/useCategories";

type ClientProjectContextValue = {
  token: string;
  project: ClientProjectView;
  setProject: (next: ClientProjectView) => void;
};

const ClientProjectContext = createContext<ClientProjectContextValue | null>(null);

export function useClientProject(): ClientProjectContextValue {
  const ctx = useContext(ClientProjectContext);
  if (!ctx) {
    throw new Error("useClientProject harus dipanggil di dalam ClientProjectShell.");
  }
  return ctx;
}

type ClientProjectShellProps = {
  token: string;
  initialProject: ClientProjectView;
  sessionUser?: CurrentUser | null;
  children: ReactNode;
};

export function ClientProjectShell({
  token,
  initialProject,
  sessionUser,
  children,
}: ClientProjectShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const accessBadge = sessionUser ? "Akun Klien" : "Tanpa Login";
  const [categories] = useCategories();
  const [project, setProjectState] = useState<ClientProjectView>(initialProject);

  useEffect(() => {
    setProjectState(initialProject);
  }, [initialProject]);

  function setProject(next: ClientProjectView) {
    setProjectState(next);
    router.refresh();
  }

  const activeTab =
    resolveClientTabFromPathname(pathname, token) ?? resolveDefaultClientTab(project);

  const summary = summarizeProjectBilling(project);
  const progressPercent = Math.round((summary.completedSteps / summary.totalSteps) * 100);
  const monogram = deriveProjectMonogram(project.name);
  const categoryLabel = labelOf(categories, project.category);
  const timeline = deriveEvidenceTimeline(project);

  const totalInvoicesCount = project.milestones.reduce((acc, m) => acc + m.invoices.length, 0);
  const billingNav = resolveClientBillingNavState(summary, totalInvoicesCount);
  const billingBadge = billingNav.badge;
  const billingToneState: BillingToneState = billingNav.tone;
  const evidenceCount = project.evidence_count ?? timeline.length;

  const navItems: Array<{
    key: ClientTabKey;
    href: string;
    label: string;
    badge: string;
    done: boolean;
    pending: boolean;
    icon: typeof FileText;
  }> = [
    {
      key: "kontrak",
      href: clientProjectSectionHref(token, "kontrak"),
      label: "Kontrak",
      badge: project.contract.status === "approved" ? "Terkunci" : "Menunggu",
      done: project.contract.status === "approved",
      pending: project.contract.status !== "approved",
      icon: FileText,
    },
    ...project.milestones.map((ms, idx) => {
      const hasPendingRevision = ms.revision_rounds.some(isRevisionRoundPending);
      const key = `milestone-${ms.id}` as ClientTabKey;
      return {
        key,
        href: clientProjectSectionHref(token, key),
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
      href: clientProjectSectionHref(token, "tagihan"),
      label: "Tagihan",
      badge: billingBadge,
      done: billingNav.done,
      pending: billingNav.pending,
      icon: Receipt,
    },
    {
      key: "paket-bukti",
      href: clientProjectSectionHref(token, "paket-bukti"),
      label: "Paket Bukti",
      badge: `${evidenceCount}`,
      done: false,
      pending: false,
      icon: ShieldCheck,
    },
  ];

  return (
    <ClientProjectContext.Provider value={{ token, project, setProject }}>
      <div className="grid min-h-svh grid-cols-1 bg-[#f5f5f7] text-[#1d1d1f] [color-scheme:light] lg:grid-cols-[280px_1fr] print:block print:bg-white">
        {/* Header Mobile (< lg): identitas proyek & progres ringkas */}
        <header className="border-b border-[#e5e5ea] bg-white lg:hidden print:hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <Logo className="text-base text-[#1d1d1f]" />
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#11786c]">
              {sessionUser ? <ShieldCheck size={14} aria-hidden /> : <Link2 size={14} aria-hidden />}
              {accessBadge}
            </span>
          </div>

          <div className="space-y-2 px-4 pb-3">
            <div className="flex items-baseline justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#1d1d1f]">{project.name}</p>
                <p className="truncate text-xs text-[#6e6e73]">{categoryLabel}</p>
              </div>
              <span
                className={`shrink-0 font-mono text-xs font-medium tabular-nums ${
                  summary.allFinalApprovedAndPaid ? "text-verified-green-text" : "text-[#48484d]"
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
                  <Link
                    key={item.key}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] ${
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
                  </Link>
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
        <main className="min-w-0 lg:col-start-2 px-4 pt-6 pb-28 sm:px-8 lg:px-12 lg:py-8 print:p-0">
          <div
            className={`mx-auto print:max-w-none ${activeTab === "kontrak" ? "max-w-[1160px]" : "max-w-[920px]"}`}
          >
            {children}
          </div>
        </main>

        {/* Taskbar Bawah Mobile (< lg) */}
        <MobileBottomTaskbar
          ariaLabel="Navigasi bagian proyek"
          items={navItems.map((item) => {
            const showNumericPill =
              item.key === "paket-bukti" ||
              (item.key === "tagihan" && item.badge.endsWith("QR"));
            return {
              key: item.key,
              href: item.href,
              label: item.label,
              srStatus: item.badge,
              icon: item.icon,
              active: activeTab === item.key,
              badgeText: showNumericPill ? item.badge : undefined,
              badgeTone: item.pending ? "pending" : "default",
              statusTone: item.done ? "done" : item.pending ? "pending" : undefined,
            };
          })}
        />
      </div>
    </ClientProjectContext.Provider>
  );
}
