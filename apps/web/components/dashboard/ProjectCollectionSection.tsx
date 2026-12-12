"use client";

import { useRouter } from "next/navigation";
import { ChevronRight, Plus, RefreshCw, Search } from "lucide-react";
import type { CategoryView } from "../category/categoryModel";
import { ProjectCard } from "./ProjectCard";
import {
  DASHBOARD_COPY,
  STATUS_FILTER_OPTIONS,
  filterDashboardProjects,
} from "./dashboardModel";
import type { DashboardProjectItem, DashboardStatusFilter, Role } from "./types";

type ProjectCollectionSectionProps = {
  projects: DashboardProjectItem[];
  projectsFailed: boolean;
  role: Role;
  categories: CategoryView[];
  layoutMode: "overview" | "grid";
  filter: DashboardStatusFilter;
  query: string;
  onFilterChange: (filter: DashboardStatusFilter) => void;
  onSearchChange: (value: string) => void;
  onResetSearch: () => void;
  onCreateProject: () => void;
  onOpenAllProjects?: () => void;
};

/**
 * Modul daftar Proyek terpadu untuk Ringkasan (mode baris) dan tab Proyek Saya (mode grid).
 * Menjaga keselarasan filter status, pencarian mobile, reset kata kunci, status error, dan empty state.
 */
export function ProjectCollectionSection({
  projects,
  projectsFailed,
  role,
  categories,
  layoutMode,
  filter,
  query,
  onFilterChange,
  onSearchChange,
  onResetSearch,
  onCreateProject,
  onOpenAllProjects,
}: ProjectCollectionSectionProps) {
  const router = useRouter();
  const isFreelancer = role === "freelancer";
  const isOverview = layoutMode === "overview";
  const visibleProjects = filterDashboardProjects(projects, {
    filter,
    query,
    role,
    categories,
  });

  const controls = projects.length > 0 && (
    <div className={isOverview ? "flex flex-col gap-2.5" : "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTER_OPTIONS.map((option) => {
            const active = filter === option.id;
            const pillClass = isOverview
              ? `h-11 cursor-pointer rounded-lg border px-3 text-xs transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477] ${
                  active
                    ? "border-[#19514b] bg-[#19514b] font-semibold text-white"
                    : "border-[#d2d2d7] bg-white font-medium text-[#48484d] hover:bg-[#f5f5f7]"
                }`
              : `h-11 cursor-pointer rounded-full border px-3.5 text-xs font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0051a8] ${
                  active ? "dashboard-projects-pill-active" : "dashboard-projects-pill-idle bg-white"
                }`;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onFilterChange(option.id)}
                className={pillClass}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {query.trim() && (
          <button
            type="button"
            onClick={onResetSearch}
            className={`cursor-pointer text-xs font-medium hover:underline ${
              isOverview ? "text-[#11786c]" : "text-[#0051a8]"
            }`}
          >
            Reset pencarian
          </button>
        )}
      </div>

      <div className={isOverview ? "relative lg:hidden" : "relative w-full sm:w-64 lg:hidden"}>
        <Search
          size={15}
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#6e6e73]"
          aria-hidden
        />
        <input
          type="search"
          value={query}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Cari proyek..."
          aria-label="Cari proyek"
          className={
            isOverview
              ? "h-11 w-full rounded-lg border border-[#e5e5ea] bg-[#fbfbfd] pr-3 pl-9 text-xs text-[#1d1d1f] placeholder:text-[#6e6e73] focus:border-[#158477] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
              : "h-11 w-full rounded-lg border border-[#d2d2d7] bg-white pr-3 pl-9 text-xs text-[#1d1d1f] focus-visible:outline-2 focus-visible:outline-[#0051a8]"
          }
        />
      </div>
    </div>
  );

  const body = projectsFailed ? (
    <div role="alert" className="mt-4 rounded-xl border border-[#b91c1c]/30 bg-[#fef2f2] p-6 text-center">
      <p className="text-sm font-semibold text-[#b91c1c]">{DASHBOARD_COPY.projectsErrorTitle}</p>
      <p className="mx-auto mt-1 max-w-sm text-xs text-[#6e6e73]">{DASHBOARD_COPY.projectsErrorBody}</p>
      <button
        type="button"
        onClick={() => router.refresh()}
        className="mt-4 inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-[#d2d2d7] bg-white px-4 text-xs font-medium text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477]"
      >
        <RefreshCw size={14} aria-hidden />
        {DASHBOARD_COPY.projectsErrorRetry}
      </button>
    </div>
  ) : visibleProjects.length > 0 ? (
    isOverview ? (
      <div className="mt-3.5 divide-y divide-[#f0f0f3] border-t border-[#f0f0f3]">
        {visibleProjects.map((project) => (
          <ProjectCard
            key={project.id}
            project={project}
            role={role}
            categories={categories}
            variant="row"
          />
        ))}
      </div>
    ) : (
      <div className="grid gap-4 md:grid-cols-2">
        {visibleProjects.map((project) => (
          <ProjectCard
            key={project.id}
            project={project}
            role={role}
            categories={categories}
            variant="card"
          />
        ))}
      </div>
    )
  ) : (
    <div
      className={
        isOverview
          ? "mt-4 rounded-xl border border-dashed border-[#d2d2d7] bg-[#fbfbfd] p-8 text-center"
          : "rounded-2xl border border-dashed border-[#d2d2d7] bg-white p-10 text-center"
      }
    >
      <p className={isOverview ? "text-sm font-semibold text-[#1d1d1f]" : "text-base font-semibold text-[#1d1d1f]"}>
        {projects.length === 0
          ? isFreelancer
            ? "Belum ada proyek."
            : "Belum ada proyek aktif."
          : "Tidak ada proyek yang cocok dengan filter."}
      </p>
      <p className={isOverview ? "mx-auto mt-1 max-w-sm text-xs text-[#6e6e73]" : "mx-auto mt-1.5 max-w-md text-xs text-[#6e6e73]"}>
        {projects.length === 0
          ? isFreelancer
            ? "Buat proyek baru langsung untuk Klien WhatsApp agar Kontrak 8 butir dan link /p/{token} langsung siap."
            : "Proyek akan muncul di sini setelah kamu memilih Penawaran pada Brief yang kamu posting."
          : "Coba pilih filter Semua atau hapus kata kunci pencarian."}
      </p>
      {projects.length === 0 && isFreelancer && (
        <button
          type="button"
          onClick={onCreateProject}
          className="mt-4 inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#158477] px-5 text-sm font-medium text-white hover:bg-[#11786c]"
        >
          <Plus size={16} aria-hidden />
          Proyek baru
        </button>
      )}
    </div>
  );

  if (!isOverview) {
    return (
      <>
        {controls}
        {body}
      </>
    );
  }

  return (
    <section
      aria-labelledby="card-active-projects-heading"
      className="dashboard-card dashboard-projects-panel overflow-hidden rounded-2xl border border-[#cad8d9] bg-white"
    >
      <div className="dashboard-projects-panel-head flex flex-wrap items-start justify-between gap-3 border-b border-[#dce6e7] bg-[#f7fcfb] px-5 pt-[18px] pb-3.5">
        <div>
          <h2
            id="card-active-projects-heading"
            className="dashboard-card-title text-base font-semibold text-[#1d1d1f]"
          >
            {DASHBOARD_COPY.activeProjectsHeading}
          </h2>
          <p className="dashboard-card-sub mt-0.5 text-xs text-[#48484d]">
            {isFreelancer
              ? DASHBOARD_COPY.activeProjectsFreelancerSub
              : DASHBOARD_COPY.activeProjectsClientSub}
          </p>
        </div>
        {onOpenAllProjects && (
          <button
            type="button"
            onClick={onOpenAllProjects}
            className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-[#11786c] transition-colors hover:bg-white/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477]"
          >
            Proyek Saya
            <ChevronRight size={14} aria-hidden />
          </button>
        )}
      </div>

      <div className="dashboard-projects-panel-body px-5 pt-3.5 pb-5">
        {controls}
        {body}

        <div className="mt-4 rounded-xl border border-[#c8d7d8] bg-[#f2f7f7] px-3.5 py-3">
          <p className="text-xs font-semibold text-[#163b37]">
            {DASHBOARD_COPY.sealedFilesNoteTitle}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-[#536364]">
            {DASHBOARD_COPY.sealedFilesNoteBody}
          </p>
        </div>
      </div>
    </section>
  );
}
