"use client";

import { useDashboardContext } from "@/components/dashboard/DashboardShell";
import { ProjectCollectionSection } from "@/components/dashboard/ProjectCollectionSection";

export function ProjectsPageView() {
  const {
    user,
    projects,
    projectsFailed,
    categories,
    filter,
    query,
    setFilter,
    setQuery,
    resetSearch,
    openCreateModal,
  } = useDashboardContext();

  return (
    <ProjectCollectionSection
      projects={projects}
      projectsFailed={projectsFailed}
      role={user.role}
      categories={categories}
      layoutMode="grid"
      filter={filter}
      query={query}
      onFilterChange={setFilter}
      onSearchChange={setQuery}
      onResetSearch={resetSearch}
      onCreateProject={openCreateModal}
    />
  );
}
