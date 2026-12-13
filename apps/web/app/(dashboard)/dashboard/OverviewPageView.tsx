"use client";

import { useDashboardContext } from "@/components/dashboard/DashboardShell";
import { OverviewWorkspace } from "@/components/dashboard/OverviewWorkspace";
import { ProjectCollectionSection } from "@/components/dashboard/ProjectCollectionSection";

export function OverviewPageView({ referenceDateIso }: { referenceDateIso: string }) {
  const {
    user,
    projects,
    projectsFailed,
    categories,
    briefTotal,
    filter,
    query,
    setFilter,
    setQuery,
    resetSearch,
    openCreateModal,
  } = useDashboardContext();

  return (
    <OverviewWorkspace
      user={user}
      projects={projects}
      projectsFailed={projectsFailed}
      briefTotal={briefTotal}
      referenceDateIso={referenceDateIso}
      projectsSlot={
        <ProjectCollectionSection
          projects={projects}
          projectsFailed={projectsFailed}
          role={user.role}
          categories={categories}
          layoutMode="overview"
          filter={filter}
          query={query}
          onFilterChange={setFilter}
          onSearchChange={setQuery}
          onResetSearch={resetSearch}
          onCreateProject={openCreateModal}
          allProjectsHref="/projects"
        />
      }
      onSelectFilter={setFilter}
      onCreateProject={openCreateModal}
    />
  );
}
