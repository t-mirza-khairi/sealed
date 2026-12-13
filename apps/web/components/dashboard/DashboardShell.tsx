"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Briefcase,
  FolderKanban,
  LayoutGrid,
  Plus,
  Search,
  User,
} from "lucide-react";
import LogoutButton from "@/app/LogoutButton";
import { Logo } from "@/components/Logo";
import { CreateBriefModal } from "@/components/brief/CreateBriefModal";
import type { CategoryView } from "../category/categoryModel";
import { useCategories } from "../category/useCategories";
import { CreateProjectModal } from "./CreateProjectModal";
import {
  DASHBOARD_COPY,
  buildProjectsRouteHref,
  dashboardRouteHref,
  getInitials,
  parseProjectFilterParams,
  resolveDashboardTabFromPathname,
} from "./dashboardModel";
import type {
  CurrentUser,
  DashboardProjectItem,
  DashboardStatusFilter,
  NavTab,
  Role,
} from "./types";

type DashboardContextValue = {
  user: CurrentUser & { role: Role };
  projects: DashboardProjectItem[];
  projectsFailed: boolean;
  categories: CategoryView[];
  briefTotal: number;
  setBriefTotal: (total: number) => void;
  filter: DashboardStatusFilter;
  query: string;
  setFilter: (next: DashboardStatusFilter) => void;
  setQuery: (next: string) => void;
  resetSearch: () => void;
  openCreateModal: () => void;
  openBriefModal: () => void;
  briefBanner: string | null;
  clearBriefBanner: () => void;
  briefRefreshNonce: number;
};

const DashboardContext = createContext<DashboardContextValue | null>(null);

export function useDashboardContext(): DashboardContextValue {
  const ctx = useContext(DashboardContext);
  if (!ctx) {
    throw new Error("useDashboardContext harus dipanggil di dalam DashboardShell.");
  }
  return ctx;
}

type DashboardShellProps = {
  user: CurrentUser & { role: Role };
  initialProjects: DashboardProjectItem[];
  projectsFailed: boolean;
  initialBriefTotal: number;
  children: ReactNode;
};

/**
 * Navigation Shell `(dashboard)`: sidebar desktop, header mobile, pintasan ⌘K, CTA utama,
 * dan perutean antar workspace (Ringkasan, Proyek Saya, Papan Brief, Profil Freelancer).
 */
export function DashboardShell({
  user,
  initialProjects,
  projectsFailed,
  initialBriefTotal,
  children,
}: DashboardShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isFreelancer = user.role === "freelancer";
  const projects = initialProjects;

  const [briefTotal, setBriefTotal] = useState(initialBriefTotal);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [briefModalOpen, setBriefModalOpen] = useState(false);
  const [briefBanner, setBriefBanner] = useState<string | null>(null);
  const [briefRefreshNonce, setBriefRefreshNonce] = useState(0);

  const rawTab = resolveDashboardTabFromPathname(pathname);
  const resolvedTab: NavTab = !isFreelancer && rawTab === "profile" ? "overview" : rawTab;

  const urlParams = parseProjectFilterParams({
    status: searchParams.get("status"),
    q: searchParams.get("q"),
  });
  const [filter, setFilterState] = useState<DashboardStatusFilter>(urlParams.filter);
  const [query, setQueryState] = useState(urlParams.query);
  const [categories] = useCategories();

  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setBriefTotal(initialBriefTotal);
  }, [initialBriefTotal]);

  useEffect(() => {
    if (resolvedTab === "overview" || resolvedTab === "projects") {
      const parsed = parseProjectFilterParams({
        status: searchParams.get("status"),
        q: searchParams.get("q"),
      });
      setFilterState(parsed.filter);
      setQueryState(parsed.query);
    } else {
      setFilterState("all");
      setQueryState("");
    }
  }, [resolvedTab, searchParams]);

  // Shortcut ⌘K / Ctrl+K untuk pencarian proyek
  useEffect(() => {
    function onGlobalKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onGlobalKeyDown);
    return () => window.removeEventListener("keydown", onGlobalKeyDown);
  }, []);

  function syncProjectParams(nextFilter: DashboardStatusFilter, nextQuery: string) {
    if (typeof window === "undefined") return;
    if (resolvedTab === "overview" || resolvedTab === "projects") {
      const base = resolvedTab === "projects" ? "/projects" : "/dashboard";
      window.history.replaceState(
        null,
        "",
        buildProjectsRouteHref(base, { filter: nextFilter, query: nextQuery }),
      );
    }
  }

  function setFilter(nextFilter: DashboardStatusFilter) {
    setFilterState(nextFilter);
    syncProjectParams(nextFilter, query);
  }

  function handleSearchChange(value: string) {
    setQueryState(value);
    if (resolvedTab === "overview" || resolvedTab === "projects") {
      syncProjectParams(filter, value);
    } else if (value.trim().length > 0) {
      setFilterState("all");
      router.push(buildProjectsRouteHref("/projects", { filter: "all", query: value }));
    }
  }

  function resetSearch() {
    setQueryState("");
    syncProjectParams(filter, "");
  }

  const openCreateModal = () => setCreateModalOpen(true);
  const openBriefModal = () => setBriefModalOpen(true);
  const handlePrimaryCta = () => {
    if (isFreelancer) {
      openCreateModal();
    } else {
      openBriefModal();
    }
  };

  const navItems: Array<{
    key: NavTab;
    href: string;
    label: string;
    icon: typeof LayoutGrid;
    badge?: number;
    show: boolean;
  }> = [
    {
      key: "overview",
      href: dashboardRouteHref("overview"),
      label: DASHBOARD_COPY.tabs.overview[user.role].navLabel,
      icon: LayoutGrid,
      show: true,
    },
    {
      key: "projects",
      href: dashboardRouteHref("projects"),
      label: DASHBOARD_COPY.tabs.projects[user.role].navLabel,
      icon: FolderKanban,
      badge: projectsFailed ? undefined : projects.length,
      show: true,
    },
    {
      key: "briefs",
      href: dashboardRouteHref("briefs"),
      label: DASHBOARD_COPY.tabs.briefs[user.role].navLabel,
      icon: Briefcase,
      badge: briefTotal,
      show: true,
    },
    {
      key: "profile",
      href: dashboardRouteHref("profile"),
      label: DASHBOARD_COPY.tabs.profile[user.role].navLabel,
      icon: User,
      show: isFreelancer,
    },
  ];

  const visibleNavItems = navItems.filter((item) => item.show);
  const displayName = user.full_name?.trim() || user.email;
  const displaySubtitle = isFreelancer ? user.email : "Klien · Akses via /p/{token}";
  const { heading: pageHeading, subtitle: pageSubtitle } = DASHBOARD_COPY.tabs[resolvedTab][user.role];

  const roleBadge = (
    <span className="inline-flex items-center rounded-[4px] border border-[#d2d2d7] bg-[#f5f5f7] px-[7px] py-[3px] font-mono text-[11px] font-semibold leading-[1.2] tracking-[0.08em] text-[#3a3a3f] uppercase">
      {isFreelancer ? "Freelancer" : "Klien"}
    </span>
  );

  function renderPrimaryCta(compact = false) {
    return (
      <button
        type="button"
        onClick={handlePrimaryCta}
        className={`inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#158477] font-semibold text-white shadow-[0_6px_14px_-6px_rgba(21,132,119,0.52)] transition-colors motion-reduce:transition-none hover:bg-[#11786c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477] ${
          compact ? "px-3.5 text-xs" : "px-4 text-[13.5px]"
        }`}
      >
        <Plus size={16} aria-hidden />
        {isFreelancer ? "Proyek baru" : "Posting Brief"}
      </button>
    );
  }

  return (
    <DashboardContext.Provider
      value={{
        user,
        projects,
        projectsFailed,
        categories,
        briefTotal,
        setBriefTotal,
        filter,
        query,
        setFilter,
        setQuery: handleSearchChange,
        resetSearch,
        openCreateModal,
        openBriefModal,
        briefBanner,
        clearBriefBanner: () => setBriefBanner(null),
        briefRefreshNonce,
      }}
    >
      <div className="min-h-svh bg-[#f5f5f7] pb-12 text-[#1d1d1f] [color-scheme:light] lg:grid lg:grid-cols-[264px_1fr]">
        {/* Header & Navigasi Mobile (< lg) */}
        <header className="border-b border-[#e5e5ea] bg-white lg:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <Link
                href="/"
                className="rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
              >
                <Logo className="text-base text-[#1d1d1f]" />
              </Link>
              {roleBadge}
            </div>
            <div className="flex items-center gap-2">
              {renderPrimaryCta(true)}
              <LogoutButton className="px-3" />
            </div>
          </div>

          <nav aria-label="Menu dashboard" className="flex gap-2 overflow-x-auto px-4 pb-3">
            {visibleNavItems.map((item) => {
              const active = resolvedTab === item.key;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[10px] border px-3.5 text-xs font-medium whitespace-nowrap transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477] ${
                    active
                      ? "border-[#158477] bg-[#158477] font-semibold text-white"
                      : "border-[#d2d2d7] bg-white text-[#1d1d1f] hover:bg-[#f5f5f7]"
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                        active ? "bg-white text-[#0e6359]" : "bg-[#f5f5f7] text-[#6e6e73]"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </header>

        {/* Sidebar Desktop */}
        <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:w-[264px] lg:flex lg:h-svh lg:flex-col lg:justify-between lg:overflow-y-auto lg:border-r lg:border-[#e5e5ea] lg:bg-white lg:p-5">
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2">
              <Link
                href="/"
                className="rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
              >
                <Logo className="text-lg text-[#1d1d1f]" />
              </Link>
              {roleBadge}
            </div>

            <div className="relative">
              <Search
                size={15}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#6e6e73]"
                aria-hidden
              />
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Cari proyek..."
                aria-label="Cari proyek"
                className="h-10 w-full rounded-[10px] border border-[#e5e5ea] bg-[#fbfbfd] pr-11 pl-9 text-xs text-[#1d1d1f] placeholder:text-[#6e6e73] focus:border-[#158477] focus:bg-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#158477]"
              />
              <kbd className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded border border-[#d2d2d7] bg-white px-1.5 py-0.5 font-sans text-[11px] font-medium text-[#6e6e73]">
                ⌘K
              </kbd>
            </div>

            <nav aria-label="Menu dashboard" className="space-y-1.5">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = resolvedTab === item.key;
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-11 w-full items-center justify-between rounded-[10px] px-3.5 py-2 text-left text-sm transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477] ${
                      active
                        ? "bg-[#158477] font-semibold text-white shadow-[0_6px_14px_-6px_rgba(21,132,119,0.55)] hover:bg-[#11786c]"
                        : "font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon
                        size={16}
                        className={active ? "text-white" : "text-[#6e6e73]"}
                        aria-hidden
                      />
                      {item.label}
                    </span>
                    {item.badge !== undefined && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                          active ? "bg-white text-[#0e6359]" : "bg-[#f5f5f7] text-[#6e6e73]"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="mt-6 space-y-3 border-t border-[#e5e5ea] pt-4">
            <div className="flex items-center gap-3" data-testid="me">
              <div
                className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#158477] text-xs font-semibold text-white"
                aria-hidden
              >
                {getInitials(displayName)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[#1d1d1f]">{displayName}</p>
                <p className="truncate text-xs text-[#6e6e73]">{displaySubtitle}</p>
              </div>
            </div>

            <LogoutButton className="w-full" />
          </div>
        </aside>

        {/* Kanvas Utama */}
        <main className="lg:col-start-2 dashboard-arrive dashboard-ink dashboard-type dashboard-rhythm dashboard-wide px-4 py-6 sm:px-8 lg:py-8">
          <div className="mx-auto max-w-[1220px] space-y-6">
            <div
              className={`dashboard-main-header flex flex-col gap-3.5 border-b border-[#e5e5ea] pb-[18px] sm:flex-row sm:items-end sm:justify-between ${
                resolvedTab === "projects" ? "dashboard-projects-header" : ""
              }`}
            >
              <div>
                <h1 className="text-[32px] font-bold leading-[1.08] tracking-[-0.03em] text-[#1d1d1f]">
                  {pageHeading}
                </h1>
                <p className="mt-1.5 text-[14px] leading-[1.45] text-[#48484d]">{pageSubtitle}</p>
              </div>
              <div className="hidden shrink-0 lg:block">{renderPrimaryCta()}</div>
            </div>

            {children}
          </div>
        </main>

        <CreateProjectModal open={createModalOpen} onClose={() => setCreateModalOpen(false)} />

        {!isFreelancer && (
          <CreateBriefModal
            open={briefModalOpen}
            onClose={() => setBriefModalOpen(false)}
            onCreated={(item) => {
              setBriefBanner(`Brief "${item.title}" berhasil diposting ke Papan Brief.`);
              setBriefTotal((total) => total + 1);
              setBriefRefreshNonce((n) => n + 1);
              if (resolvedTab !== "briefs") {
                router.push("/briefs");
              }
              router.refresh();
            }}
          />
        )}
      </div>
    </DashboardContext.Provider>
  );
}
