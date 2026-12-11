"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Briefcase,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  FileCheck,
  FileText,
  FolderKanban,
  Info,
  LayoutGrid,
  PenLine,
  Plus,
  QrCode,
  Search,
  Sparkles,
  Upload,
  User,
  X,
} from "lucide-react";
import LogoutButton from "@/app/LogoutButton";
import { Logo } from "@/components/Logo";
import { CreateBriefModal } from "@/components/brief/CreateBriefModal";
import { FreelancerProfileEditor } from "@/components/profile/FreelancerProfileEditor";
import type { FreelancerProfile } from "@/components/profile/profileModel";
import {
  buildBriefsBoardUrl,
  filterBriefsClientSide,
  normalizeBriefApiToItem,
  type BriefApiResponse,
} from "@/components/brief/briefModel";
import { STAGE_ACCENTS, getBillingStageTone } from "@/components/stageAccent";
import {
  CATEGORY_LABELS,
  CONTRACT_STATUS_META,
  DASHBOARD_COPY,
  SCOPE_LABELS,
  classifyRevisionQuota,
  deriveActionQueue,
  extractApiErrorMessage,
  filterDashboardProjects,
  formatPercentId,
  formatRupiah,
  getInitials,
  normalizeProjectToItem,
  summarizeDashboard,
  validateCreateProjectInput,
} from "./dashboardModel";
import type {
  ActionQueueItem,
  Category,
  CreateProjectField,
  CurrentUser,
  DashboardApiAvailability,
  DashboardBriefItem,
  DashboardProjectItem,
  DashboardStatusFilter,
  MilestoneStatus,
  ProjectApiResponse,
  Role,
} from "./types";

type NavTab = "overview" | "projects" | "briefs" | "profile";

type DashboardShellProps = {
  user: CurrentUser & { role: Role };
  initialProjects: DashboardProjectItem[];
  initialBriefs: DashboardBriefItem[];
  apiAvailability: DashboardApiAvailability;
  initialProfile: FreelancerProfile | null;
  initialTab?: string;
};

type CreatedBannerState = {
  projectId: number;
  name: string;
  clientLink: string;
};

type DetailModalState = {
  open: boolean;
  loading: boolean;
  error: string | null;
  item: DashboardProjectItem | null;
};

const MILESTONE_STATUS_META: Record<
  MilestoneStatus,
  { label: string; toneClass: string }
> = {
  in_progress: {
    label: "Dikerjakan",
    toneClass: "border-[#d2d2d7] bg-[#f5f5f7] text-[#48484d]",
  },
  submitted: {
    label: "Menunggu Tinjauan Klien",
    toneClass: "border-pending-amber-border bg-pending-amber-bg text-pending-amber-text",
  },
  approved: {
    label: "Disetujui & Terkunci",
    toneClass: "border-[#27500a]/25 bg-[#eef6e7] text-[#27500a]",
  },
};

function readStoredProjectIds(storageKey: string): number[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const unique = new Set<number>();
    for (const val of parsed) {
      if (typeof val === "number" && Number.isSafeInteger(val) && val > 0) {
        unique.add(val);
      }
    }
    return Array.from(unique);
  } catch {
    return [];
  }
}

function writeStoredProjectIds(storageKey: string, ids: number[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(ids));
  } catch {
    // Abaikan kuota penuh atau mode privat
  }
}

function actionItemAppearance(kind: ActionQueueItem["kind"]): {
  icon: typeof Sparkles;
  wrapClass: string;
} {
  switch (kind) {
    case "ai_suggestion":
      return { icon: Sparkles, wrapClass: "bg-[#eefaf8] text-[#11786c]" };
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
 * Shell produksi `/dashboard` mengikuti desain Sidebar Selaras + Bento Ringkasan 3 Kolom.
 */
export function DashboardShell({
  user,
  initialProjects,
  initialBriefs,
  apiAvailability,
  initialProfile,
  initialTab,
}: DashboardShellProps) {
  const router = useRouter();
  const isFreelancer = user.role === "freelancer";
  const storageKey = `sealed.dashboard.projectIds.${user.id}`;

  const [projects, setProjects] = useState<DashboardProjectItem[]>(initialProjects);
  const [briefs, setBriefs] = useState<DashboardBriefItem[]>(initialBriefs);
  const [briefCategory, setBriefCategory] = useState<Category | "all">("all");
  const [briefCity, setBriefCity] = useState("");
  const [loadingBriefs, setLoadingBriefs] = useState(false);
  const [briefFilterError, setBriefFilterError] = useState<string | null>(null);
  const [briefModalOpen, setBriefModalOpen] = useState(false);
  const [briefBanner, setBriefBanner] = useState<string | null>(null);
  const [hydratingProjects, setHydratingProjects] = useState<boolean>(
    isFreelancer && !apiAvailability.projectsList && initialProjects.length === 0,
  );

  const resolvedInitialTab: NavTab =
    initialTab === "projects" ||
    initialTab === "briefs" ||
    (initialTab === "profile" && isFreelancer)
      ? initialTab
      : "overview";
  const [activeTab, setActiveTab] = useState<NavTab>(resolvedInitialTab);
  const [filter, setFilter] = useState<DashboardStatusFilter>("all");
  const [query, setQuery] = useState("");
  const [origin, setOrigin] = useState("");
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [createdBanner, setCreatedBanner] = useState<CreatedBannerState | null>(null);

  // State modal Buat Proyek Baru
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [projectCategory, setProjectCategory] = useState<Category>("graphic_design");
  const [clientName, setClientName] = useState("");
  const [clientWhatsapp, setClientWhatsapp] = useState("");
  const [projectPrice, setProjectPrice] = useState("1500000");
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<CreateProjectField, string>>
  >({});
  const [formError, setFormError] = useState<string | null>(null);

  // State modal Detail Ringkas Proyek (Freelancer)
  const [detailModal, setDetailModal] = useState<DetailModalState>({
    open: false,
    loading: false,
    error: null,
    item: null,
  });

  const searchInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const detailCloseRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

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

  // Hidrasi proyek yang dibuat Freelancer dari GET /api/projects/{id} saat endpoint list (#16) belum ada
  useEffect(() => {
    if (!isFreelancer || apiAvailability.projectsList || initialProjects.length > 0) {
      setHydratingProjects(false);
      return;
    }

    const storedIds = readStoredProjectIds(storageKey);
    if (storedIds.length === 0) {
      setHydratingProjects(false);
      return;
    }

    let cancelled = false;
    async function hydrateFromIds() {
      try {
        const fetched = await Promise.all(
          storedIds.map(async (id) => {
            try {
              const res = await fetch(`/api/projects/${id}`, { cache: "no-store" });
              if (res.status === 401) {
                return { status: 401 as const, id, item: null };
              }
              if (res.status === 404) {
                return { status: 404 as const, id, item: null };
              }
              if (!res.ok) {
                return { status: res.status, id, item: null };
              }
              const body = (await res.json()) as ProjectApiResponse;
              return {
                status: 200 as const,
                id,
                item: normalizeProjectToItem({
                  ...body,
                  freelancer_name: user.full_name || user.email,
                }),
              };
            } catch {
              return { status: 0, id, item: null };
            }
          }),
        );

        if (cancelled) return;

        if (fetched.some((entry) => entry.status === 401)) {
          router.replace("/login");
          return;
        }

        const survivedIds = fetched
          .filter((entry) => entry.status !== 404)
          .map((entry) => entry.id);
        if (survivedIds.length !== storedIds.length) {
          writeStoredProjectIds(storageKey, survivedIds);
        }

        const loadedItems = fetched
          .map((entry) => entry.item)
          .filter((item): item is DashboardProjectItem => item !== null);
        setProjects(loadedItems);
      } finally {
        if (!cancelled) {
          setHydratingProjects(false);
        }
      }
    }

    void hydrateFromIds();
    return () => {
      cancelled = true;
    };
  }, [
    apiAvailability.projectsList,
    initialProjects.length,
    isFreelancer,
    router,
    storageKey,
    user.email,
    user.full_name,
  ]);

  // Fokus & tombol Escape modal Buat Proyek
  useEffect(() => {
    if (!createModalOpen) return;
    nameInputRef.current?.focus();
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setCreateModalOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [createModalOpen]);

  // Fokus & tombol Escape modal Detail Ringkas
  useEffect(() => {
    if (!detailModal.open) return;
    detailCloseRef.current?.focus();
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setDetailModal((prev) => ({ ...prev, open: false }));
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [detailModal.open]);

  const resolvedTab: NavTab =
    !isFreelancer && activeTab === "profile" ? "overview" : activeTab;

  const metrics = summarizeDashboard(projects);
  const visibleProjects = filterDashboardProjects(projects, {
    filter,
    query,
    role: user.role,
  });
  const actionItems = deriveActionQueue(projects, briefs, user.role);
  const aiFeaturedProject = isFreelancer
    ? projects.find((p) => p.aiSuggestion && p.aiSuggestion.outOfScopeCount > 0) ?? null
    : null;

  const copyClientLink = useCallback(
    async (projectId: number, clientLink: string) => {
      const fullUrl =
        origin && clientLink.startsWith("/") ? `${origin}${clientLink}` : clientLink;
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        try {
          await navigator.clipboard.writeText(fullUrl);
        } catch {
          // Abaikan bila clipboard ditolak browser
        }
      }
      setCopiedId(projectId);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === projectId ? null : cur));
      }, 1800);
    },
    [origin],
  );

  const openProjectDetail = useCallback(
    async (project: DashboardProjectItem) => {
      setDetailModal({
        open: true,
        loading: true,
        error: null,
        item: project,
      });

      try {
        const res = await fetch(`/api/projects/${project.id}`, {
          cache: "no-store",
        });
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const body = await res.json().catch(() => null);
        if (!res.ok || !body) {
          setDetailModal((prev) => ({
            ...prev,
            loading: false,
            error: extractApiErrorMessage(body, "Gagal memuat detail proyek terbaru."),
          }));
          return;
        }

        const freshItem = normalizeProjectToItem({
          ...(body as ProjectApiResponse),
          freelancer_name: user.full_name || user.email,
        });

        setProjects((prev) =>
          prev.map((p) => (p.id === freshItem.id ? freshItem : p)),
        );
        setDetailModal({
          open: true,
          loading: false,
          error: null,
          item: freshItem,
        });
      } catch {
        setDetailModal((prev) => ({
          ...prev,
          loading: false,
          error: "Tidak dapat terhubung ke server API.",
        }));
      }
    },
    [router, user.email, user.full_name],
  );

  function openCreateModal() {
    setFormError(null);
    setFieldErrors({});
    setCreateModalOpen(true);
  }

  function handleSearchChange(value: string) {
    setQuery(value);
    if (resolvedTab !== "overview" && resolvedTab !== "projects") {
      setActiveTab("projects");
    }
  }

  const refreshBriefsBoard = useCallback(
    async (nextCategory: Category | "all", nextCity: string) => {
      if (!apiAvailability.briefsList) return;
      setLoadingBriefs(true);
      setBriefFilterError(null);
      try {
        const res = await fetch(
          buildBriefsBoardUrl({ category: nextCategory, city: nextCity }),
          { cache: "no-store" },
        );
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const body = (await res.json().catch(() => null)) as
          | BriefApiResponse[]
          | { message?: string }
          | null;
        if (!res.ok || !Array.isArray(body)) {
          setBriefFilterError(
            extractApiErrorMessage(body, "Gagal memuat Papan Brief."),
          );
          return;
        }
        setBriefs(body.map(normalizeBriefApiToItem));
      } catch {
        setBriefFilterError("Gagal terhubung ke server API.");
      } finally {
        setLoadingBriefs(false);
      }
    },
    [apiAvailability.briefsList, router],
  );

  async function handleSubmitNewProject(e: React.FormEvent) {
    e.preventDefault();
    if (creating) return;

    const validation = validateCreateProjectInput({
      name: projectName,
      category: projectCategory,
      client_name: clientName,
      client_whatsapp: clientWhatsapp,
      price: Number(projectPrice),
    });

    if (!validation.ok) {
      setFieldErrors(validation.fieldErrors);
      setFormError(validation.message);
      return;
    }

    setFieldErrors({});
    setFormError(null);
    setCreating(true);

    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validation.payload),
      });

      if (res.status === 401) {
        router.replace("/login");
        return;
      }

      const body = await res.json().catch(() => null);
      if (!res.ok || !body) {
        setFormError(extractApiErrorMessage(body, "Gagal membuat proyek. Coba lagi."));
        return;
      }

      const createdRaw = body as ProjectApiResponse;

      // Segera ambil GET /api/projects/{id} untuk mendapatkan MilestoneView lengkap bila tersedia
      let finalRaw = createdRaw;
      try {
        const detailRes = await fetch(`/api/projects/${createdRaw.id}`, {
          cache: "no-store",
        });
        if (detailRes.ok) {
          const detailBody = (await detailRes.json().catch(() => null)) as
            | ProjectApiResponse
            | null;
          if (detailBody) finalRaw = detailBody;
        }
      } catch {
        // Tetap gunakan respons POST jika GET lanjutan gagal sementara
      }

      const newItem = normalizeProjectToItem({
        ...finalRaw,
        freelancer_name: user.full_name || user.email,
      });

      setProjects((prev) => [newItem, ...prev.filter((p) => p.id !== newItem.id)]);

      if (!apiAvailability.projectsList) {
        const currentIds = readStoredProjectIds(storageKey);
        const nextIds = [
          newItem.id,
          ...currentIds.filter((existing) => existing !== newItem.id),
        ];
        writeStoredProjectIds(storageKey, nextIds);
      }

      setCreatedBanner({
        projectId: newItem.id,
        name: newItem.name,
        clientLink: newItem.clientLink,
      });
      setProjectName("");
      setProjectCategory("graphic_design");
      setClientName("");
      setClientWhatsapp("");
      setProjectPrice("1500000");
      setCreateModalOpen(false);
      router.refresh();
    } catch {
      setFormError("Gagal terhubung ke server. Periksa koneksimu lalu coba lagi.");
    } finally {
      setCreating(false);
    }
  }

  const navItems: Array<{
    key: NavTab;
    label: string;
    icon: typeof LayoutGrid;
    badge?: number;
    show: boolean;
  }> = [
    { key: "overview", label: "Ringkasan", icon: LayoutGrid, show: true },
    { key: "projects", label: "Proyek Saya", icon: FolderKanban, badge: projects.length, show: true },
    {
      key: "briefs",
      label: isFreelancer ? "Papan Brief" : "Brief Saya",
      icon: Briefcase,
      badge: briefs.length,
      show: true,
    },
    { key: "profile", label: "Profil Freelancer", icon: User, show: isFreelancer },
  ];

  const displayName = user.full_name?.trim() || user.email;
  const displaySubtitle = isFreelancer ? user.email : "Klien · Akses via /p/{token}";

  const pageHeading =
    resolvedTab === "overview"
      ? DASHBOARD_COPY.overviewHeading
      : resolvedTab === "projects"
      ? isFreelancer
        ? "Proyek Saya"
        : "Proyek Klien"
      : resolvedTab === "briefs"
      ? isFreelancer
        ? "Papan Brief Terbuka"
        : "Brief yang Kamu Posting"
      : "Profil Freelancer";

  const pageSubtitle =
    resolvedTab === "overview"
      ? isFreelancer
        ? DASHBOARD_COPY.freelancerSubtitle
        : DASHBOARD_COPY.clientSubtitle
      : resolvedTab === "projects"
      ? isFreelancer
        ? "Kelola Kontrak, link Klien, Milestone, dan Tagihan proyekmu di satu tempat."
        : "Seluruh aksi persetujuan Kontrak dan Milestone berlangsung lewat link proyek /p/{token}."
      : resolvedTab === "briefs"
      ? isFreelancer
        ? "Ajukan Penawaran harga, durasi, dan kuota Putaran pada Brief yang cocok."
        : "Brief otomatis tertutup begitu kamu memilih satu Penawaran Freelancer."
      : "Informasi akun Freelancer yang terdaftar di sesi Sealed saat ini.";

  const statusBreakdownRows: Array<{
    key: string;
    label: string;
    count: number;
    dotClass: string;
    targetFilter: DashboardStatusFilter;
  }> = [
    {
      key: "draft",
      label: "Draft Kontrak",
      count: metrics.draftCount,
      dotClass: "bg-[#8e8e93]",
      targetFilter: isFreelancer ? "action" : "waiting",
    },
    {
      key: "sent",
      label: "Menunggu Klien",
      count: metrics.sentCount,
      dotClass: "bg-pending-amber-border",
      targetFilter: isFreelancer ? "waiting" : "action",
    },
    {
      key: "in_progress",
      label: "Milestone Berjalan",
      count: metrics.inProgressCount,
      dotClass: "bg-[#0051a8]",
      targetFilter: "action",
    },
    {
      key: "done",
      label: "Selesai & Lunas",
      count: metrics.unlockedCount,
      dotClass: "bg-[#3b6d11]",
      targetFilter: "done",
    },
  ];

  function renderPrimaryCta(compact = false) {
    if (!isFreelancer) {
      return (
        <button
          type="button"
          onClick={() => setBriefModalOpen(true)}
          className={`inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#158477] font-semibold text-white shadow-[0_6px_14px_-6px_rgba(21,132,119,0.52)] transition-colors motion-reduce:transition-none hover:bg-[#11786c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477] ${
            compact ? "px-3.5 text-xs" : "px-4 text-[13.5px]"
          }`}
        >
          <Plus size={16} aria-hidden />
          Posting Brief
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={openCreateModal}
        className={`inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#158477] font-semibold text-white shadow-[0_6px_14px_-6px_rgba(21,132,119,0.52)] transition-colors motion-reduce:transition-none hover:bg-[#11786c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477] ${
          compact ? "px-3.5 text-xs" : "px-4 text-[13.5px]"
        }`}
      >
        <Plus size={16} aria-hidden />
        Buat proyek baru
      </button>
    );
  }

  function renderFullClientUrl(link: string): string {
    return origin && link.startsWith("/") ? `${origin}${link}` : link;
  }

  function handleActionItemClick(item: ActionQueueItem) {
    if (item.kind === "open_briefs") {
      setActiveTab("briefs");
      return;
    }
    const targetProject = projects.find((p) => p.id === item.projectId);
    if (targetProject && isFreelancer) {
      void openProjectDetail(targetProject);
    }
  }

  return (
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
            <span className="inline-flex items-center rounded-[4px] border border-[#d2d2d7] bg-[#f5f5f7] px-[7px] py-[3px] font-mono text-[10px] font-semibold leading-[1.2] tracking-[0.08em] text-[#3a3a3f] uppercase">
              {isFreelancer ? "Freelancer" : "Klien"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {renderPrimaryCta(true)}
            <LogoutButton className="px-3" />
          </div>
        </div>

        <nav aria-label="Menu dashboard" className="flex gap-2 overflow-x-auto px-4 pb-3">
          {navItems
            .filter((i) => i.show)
            .map((item) => {
              const active = resolvedTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => setActiveTab(item.key)}
                  className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-[10px] border px-3.5 text-xs font-medium whitespace-nowrap transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477] ${
                    active
                      ? "border-[#158477] bg-[#158477] font-semibold text-white"
                      : "border-[#d2d2d7] bg-white text-[#1d1d1f] hover:bg-[#f5f5f7]"
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                        active ? "bg-white/20 text-white" : "bg-[#f5f5f7] text-[#6e6e73]"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
        </nav>
      </header>

      {/* Sidebar Desktop */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col lg:justify-between lg:overflow-y-auto lg:border-r lg:border-[#e5e5ea] lg:bg-white lg:p-5">
        <div className="space-y-5">
          {/* Brand + Role */}
          <div className="flex items-center justify-between gap-2">
            <Link
              href="/"
              className="rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
            >
              <Logo className="text-lg text-[#1d1d1f]" />
            </Link>
            <span className="inline-flex items-center rounded-[4px] border border-[#d2d2d7] bg-[#f5f5f7] px-[7px] py-[3px] font-mono text-[10px] font-semibold leading-[1.2] tracking-[0.08em] text-[#3a3a3f] uppercase">
              {isFreelancer ? "Freelancer" : "Klien"}
            </span>
          </div>

          {/* Search ⌘K */}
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
            <kbd className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded border border-[#d2d2d7] bg-white px-1.5 py-0.5 font-sans text-[10px] font-medium text-[#6e6e73]">
              ⌘K
            </kbd>
          </div>

          {/* Navigasi Utama */}
          <nav aria-label="Menu dashboard" className="space-y-1.5">
            {navItems
              .filter((i) => i.show)
              .map((item) => {
                const Icon = item.icon;
                const active = resolvedTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => setActiveTab(item.key)}
                    className={`flex min-h-11 w-full cursor-pointer items-center justify-between rounded-[10px] px-3.5 py-2 text-left text-sm transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477] ${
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
                          active ? "bg-white/20 text-white" : "bg-[#f5f5f7] text-[#6e6e73]"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
          </nav>
        </div>

        {/* Bagian Bawah: Profil Akun Nyata + Tombol Keluar */}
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
      <main className="dashboard-arrive dashboard-ink dashboard-type dashboard-rhythm dashboard-wide px-4 py-6 sm:px-8 lg:py-8">
        <div className="mx-auto max-w-[1220px] space-y-6">
          {/* Header Halaman (Satu CTA Utama) */}
          <div className="flex flex-col gap-3.5 border-b border-[#e5e5ea] pb-[18px] sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-[36px] font-extrabold leading-[1.05] tracking-[-0.04em] text-[#1d1d1f]">
                {pageHeading}
              </h1>
              <p className="mt-[5px] text-[13.5px] leading-[1.45] text-[#6e6e73]">{pageSubtitle}</p>
            </div>
            <div className="hidden shrink-0 lg:block">{renderPrimaryCta()}</div>
          </div>

          {/* Banner Sukses Buat Proyek Baru */}
          {createdBanner && (
            <section
              aria-live="polite"
              className="flex flex-col justify-between gap-4 rounded-2xl border border-[#4ad0be] bg-white p-5 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="inline-flex size-5 items-center justify-center rounded-full bg-[#eef6e7] text-[#3b6d11]">
                    <Check size={12} aria-hidden />
                  </span>
                  <p className="text-sm font-semibold text-[#1d1d1f]">
                    Proyek &ldquo;{createdBanner.name}&rdquo; berhasil dibuat
                  </p>
                </div>
                <p className="text-xs text-[#6e6e73]">
                  Draft Kontrak 8 butir dan tautan Klien siap disalin:
                </p>
                <p className="truncate font-mono text-xs text-[#11786c]">
                  {renderFullClientUrl(createdBanner.clientLink)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void copyClientLink(createdBanner.projectId, createdBanner.clientLink)
                  }
                  className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-lg bg-[#158477] px-4 text-xs font-medium text-white hover:bg-[#11786c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                >
                  {copiedId === createdBanner.projectId ? (
                    <>
                      <Check size={14} aria-hidden />
                      Tersalin
                    </>
                  ) : (
                    <>
                      <Copy size={14} aria-hidden />
                      Salin link Klien
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = projects.find((p) => p.id === createdBanner.projectId);
                    if (target) void openProjectDetail(target);
                  }}
                  className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-4 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                >
                  Lihat detail
                </button>
                <button
                  type="button"
                  aria-label="Tutup pemberitahuan"
                  onClick={() => setCreatedBanner(null)}
                  className="inline-flex size-11 cursor-pointer items-center justify-center rounded-lg border border-[#e5e5ea] text-[#6e6e73] hover:bg-[#f5f5f7] hover:text-[#1d1d1f]"
                >
                  <X size={16} aria-hidden />
                </button>
              </div>
            </section>
          )}

          {/* TAB 1: RINGKASAN */}
          {resolvedTab === "overview" && (() => {
            const overviewBillingTone = getBillingStageTone(
              metrics.issuedInvoiceTotal === 0
                ? "none"
                : metrics.unpaidTotal === 0
                ? "paid"
                : "unpaid",
            );
            const clampedPaidPct = Math.min(100, Math.max(0, metrics.paidPercent));
            const barColor =
              metrics.issuedInvoiceTotal > 0 && metrics.unpaidTotal === 0
                ? "#3b6d11"
                : "#158477";

            const aggRev = classifyRevisionQuota(
              metrics.usedRevisions,
              metrics.totalRevisionQuota,
              metrics.projectCount > 0 && metrics.unlockedCount === metrics.projectCount,
            );
            const clampedRevPct = Math.min(100, Math.max(0, metrics.revisionPercent));
            const totalStatusCount = statusBreakdownRows.reduce((sum, r) => sum + r.count, 0);
            const statusHexByKey: Record<string, string> = {
              draft: "#8e8e93",
              sent: "#d97706",
              in_progress: "#0051a8",
              done: "#3b6d11",
            };

            const statusCard = (
              <section
                aria-labelledby="card-status-heading"
                className="flex flex-col gap-[14px] rounded-2xl border border-[#e5e5ea] bg-white p-[18px]"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 id="card-status-heading" className="text-sm font-semibold text-[#1d1d1f]">
                      {DASHBOARD_COPY.statusHeading}
                    </h2>
                    <span className="font-mono text-[11px] font-semibold tabular-nums text-[#6e6e73]">
                      {totalStatusCount} proyek
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-[#6e6e73]">
                    {DASHBOARD_COPY.statusSubLabel}
                  </p>
                </div>

                <div
                  className="flex h-[5px] w-full gap-0.5 overflow-hidden rounded-[2px] bg-[#ececf0]"
                  aria-hidden
                >
                  {totalStatusCount > 0 &&
                    statusBreakdownRows
                      .filter((r) => r.count > 0)
                      .map((r) => (
                        <span
                          key={r.key}
                          className="h-full"
                          style={{
                            flexGrow: r.count,
                            backgroundColor: statusHexByKey[r.key] ?? "#8e8e93",
                          }}
                        />
                      ))}
                </div>

                <div className="flex flex-col gap-0.5">
                  {statusBreakdownRows.map((row) => (
                    <button
                      key={row.key}
                      type="button"
                      onClick={() => setFilter(row.targetFilter)}
                      className="flex min-h-9 w-full cursor-pointer items-center justify-between gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#158477]"
                    >
                      <span
                        className={`inline-flex items-center gap-[9px] text-[12.5px] ${
                          row.count === 0 ? "font-normal text-[#6e6e73]" : "text-[#1d1d1f]"
                        }`}
                      >
                        <span
                          className="size-[7px] shrink-0 rounded-[2px]"
                          style={{ backgroundColor: statusHexByKey[row.key] ?? "#8e8e93" }}
                          aria-hidden
                        />
                        {row.label}
                      </span>
                      <span
                        className={`text-[12.5px] tabular-nums ${
                          row.count === 0
                            ? "font-normal text-[#6e6e73]"
                            : "font-semibold text-[#1d1d1f]"
                        }`}
                      >
                        {row.count}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="flex flex-col gap-1.5 border-t border-[#ececf0] pt-3">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="text-[#6e6e73]">Kuota Putaran</span>
                    <span className="font-semibold tabular-nums text-[#1d1d1f]">
                      {metrics.usedRevisions} / {metrics.totalRevisionQuota} Putaran
                    </span>
                  </div>
                  <div
                    className="h-[3px] w-full overflow-hidden rounded-[2px] bg-[#ececf0]"
                    aria-hidden
                  >
                    <div
                      className="h-full bg-[#158477] transition-all motion-reduce:transition-none"
                      style={{ width: `${clampedRevPct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#6e6e73]">
                    {aggRev.label ? (
                      <span className="font-semibold text-[#92400e]">{aggRev.label} · </span>
                    ) : null}
                    {DASHBOARD_COPY.revisionFootnote}
                  </p>
                </div>
              </section>
            );

            const projectsCard = (
              <section
                aria-labelledby="card-active-projects-heading"
                className="overflow-hidden rounded-2xl border border-[#cad8d9] bg-white"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#dce6e7] bg-[#f7fcfb] px-5 pt-[18px] pb-3.5">
                  <div>
                    <h2
                      id="card-active-projects-heading"
                      className="text-base font-semibold text-[#1d1d1f]"
                    >
                      {DASHBOARD_COPY.activeProjectsHeading}
                    </h2>
                    <p className="mt-0.5 text-xs text-[#48484d]">
                      {isFreelancer
                        ? DASHBOARD_COPY.activeProjectsFreelancerSub
                        : DASHBOARD_COPY.activeProjectsClientSub}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("projects")}
                    className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-[#11786c] transition-colors hover:bg-white/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477]"
                  >
                    Proyek Saya
                    <ChevronRight size={14} aria-hidden />
                  </button>
                </div>

                <div className="px-5 pt-3.5 pb-5">
                  {projects.length > 0 && (
                    <div className="flex flex-col gap-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          {(
                            [
                              { id: "all", label: "Semua" },
                              { id: "action", label: "Perlu aksi" },
                              { id: "waiting", label: "Menunggu" },
                              { id: "done", label: "Selesai" },
                            ] as const
                          ).map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => setFilter(f.id)}
                              className={`h-[34px] cursor-pointer rounded-lg border px-3 text-xs transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477] ${
                                filter === f.id
                                  ? "border-[#19514b] bg-[#19514b] font-semibold text-white"
                                  : "border-[#d2d2d7] bg-white font-medium text-[#48484d] hover:bg-[#f5f5f7]"
                              }`}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>

                        {query.trim() && (
                          <button
                            type="button"
                            onClick={() => setQuery("")}
                            className="cursor-pointer text-xs font-medium text-[#11786c] hover:underline"
                          >
                            Reset pencarian
                          </button>
                        )}
                      </div>

                      <div className="relative lg:hidden">
                        <Search
                          size={15}
                          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#6e6e73]"
                          aria-hidden
                        />
                        <input
                          type="search"
                          value={query}
                          onChange={(e) => handleSearchChange(e.target.value)}
                          placeholder="Cari proyek..."
                          aria-label="Cari proyek di mobile"
                          className="h-10 w-full rounded-lg border border-[#e5e5ea] bg-[#fbfbfd] pr-3 pl-9 text-xs text-[#1d1d1f] placeholder:text-[#6e6e73] focus:border-[#158477] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
                        />
                      </div>
                    </div>
                  )}

                  {hydratingProjects ? (
                    <div className="mt-4 space-y-3 border-t border-[#f0f0f3] pt-4" aria-busy="true">
                      <div className="h-20 animate-pulse rounded-xl bg-[#f5f5f7] motion-reduce:animate-none" />
                      <div className="h-20 animate-pulse rounded-xl bg-[#f5f5f7] motion-reduce:animate-none" />
                    </div>
                  ) : visibleProjects.length > 0 ? (
                    <div className="mt-3.5 divide-y divide-[#f0f0f3] border-t border-[#f0f0f3]">
                      {visibleProjects.map((project: DashboardProjectItem) => {
                        const meta = CONTRACT_STATUS_META[project.contractStatus];
                        const progress =
                          project.totalMilestones > 0
                            ? Math.round(
                                (project.completedMilestones / project.totalMilestones) * 100,
                              )
                            : 0;
                        const hint = isFreelancer
                          ? project.actionHintFreelancer
                          : project.actionHintClient;
                        const needsAttention = isFreelancer
                          ? project.needsFreelancerAction
                          : project.needsClientAction;
                        const revisionState = classifyRevisionQuota(
                          project.revisionsUsed,
                          project.revisionQuota,
                          project.isUnlocked,
                        );

                        return (
                          <article key={project.id} className="py-4 last:pb-1.5">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs text-[#6e6e73]">
                                  {CATEGORY_LABELS[project.category] ?? project.category} ·{" "}
                                  {isFreelancer
                                    ? project.clientName
                                    : `Oleh ${project.freelancerName}`}
                                </p>
                                <h3 className="mt-0.5 text-sm font-semibold text-[#1d1d1f]">
                                  {project.name}
                                </h3>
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
                                {revisionState.label && (
                                  <span className="rounded-[4px] border border-pending-amber-border bg-pending-amber-bg px-2 py-0.5 text-[11px] font-medium text-pending-amber-text">
                                    {revisionState.label}
                                  </span>
                                )}
                                {project.unpaidAmount > 0 && (
                                  <>
                                    <span aria-hidden>·</span>
                                    <span className="rounded-[4px] border border-pending-amber-border bg-pending-amber-bg px-2 py-0.5 text-[11px] font-medium text-pending-amber-text">
                                      Tagihan belum lunas · {formatRupiah(project.unpaidAmount)}
                                    </span>
                                  </>
                                )}
                              </div>
                              <span className="font-semibold text-[#1d1d1f]">
                                {formatRupiah(project.price)}
                              </span>
                            </div>

                            <div className="mt-2 h-[3px] w-full overflow-hidden rounded-[2px] bg-[#d9e3e4]">
                              <div
                                className="h-full bg-[#158477]"
                                style={{ width: `${progress}%` }}
                              />
                            </div>

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                              <p
                                className={`text-xs font-medium ${
                                  isFreelancer && project.aiSuggestion
                                    ? "text-[#11786c]"
                                    : needsAttention
                                    ? "text-pending-amber-text"
                                    : "text-[#6e6e73]"
                                }`}
                              >
                                {hint}
                              </p>

                              <div className="flex flex-wrap items-center gap-2">
                                {isFreelancer ? (
                                  <button
                                    type="button"
                                    onClick={() => void openProjectDetail(project)}
                                    className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#19514b] px-[13px] text-xs font-semibold text-white transition-colors hover:bg-[#11786c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477]"
                                  >
                                    <ExternalLink size={13} aria-hidden />
                                    Buka
                                  </button>
                                ) : (
                                  <Link
                                    href={project.clientLink}
                                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#19514b] px-[13px] text-xs font-semibold text-white transition-colors hover:bg-[#11786c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477]"
                                  >
                                    <ExternalLink size={13} aria-hidden />
                                    Buka link
                                  </Link>
                                )}

                                {isFreelancer && project.clientLink && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void copyClientLink(project.id, project.clientLink)
                                    }
                                    className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-3 text-xs font-medium text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477]"
                                  >
                                    {copiedId === project.id ? (
                                      <>
                                        <Check size={13} className="text-[#3b6d11]" aria-hidden />
                                        Tersalin
                                      </>
                                    ) : (
                                      <>
                                        <Copy size={13} aria-hidden />
                                        Salin link
                                      </>
                                    )}
                                  </button>
                                )}
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="mt-4 rounded-xl border border-dashed border-[#d2d2d7] bg-[#fbfbfd] p-8 text-center">
                      <p className="text-sm font-semibold text-[#1d1d1f]">
                        {projects.length === 0
                          ? isFreelancer
                            ? "Belum ada proyek."
                            : "Belum ada proyek aktif."
                          : "Tidak ada proyek yang cocok dengan filter."}
                      </p>
                      <p className="mx-auto mt-1 max-w-sm text-xs text-[#6e6e73]">
                        {projects.length === 0
                          ? isFreelancer
                            ? "Buat proyek baru langsung untuk Klien WhatsApp agar Kontrak 8 butir dan link /p/{token} langsung siap."
                            : "Proyek akan muncul di sini setelah kamu memilih Penawaran pada Brief yang kamu posting."
                          : "Coba ubah filter status atau kata kunci pencarian proyekmu."}
                      </p>
                      {projects.length === 0 && isFreelancer && (
                        <button
                          type="button"
                          onClick={openCreateModal}
                          className="mt-4 inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#158477] px-5 text-sm font-medium text-white hover:bg-[#11786c]"
                        >
                          <Plus size={16} aria-hidden />
                          Buat proyek pertama
                        </button>
                      )}
                    </div>
                  )}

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

            const aiCard = isFreelancer && aiFeaturedProject?.aiSuggestion ? (
              <section
                aria-labelledby="card-ai-scope-heading"
                className="rounded-2xl border-[1.5px] border-dashed border-[#4ad0be] bg-white p-5"
              >
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-[#4ad0be] bg-[#eefaf8] px-2.5 py-1 text-[11px] font-medium text-[#11786c]">
                      <Sparkles size={12} aria-hidden />
                      Saran AI · Menunggu konfirmasi
                    </span>

                    <h2
                      id="card-ai-scope-heading"
                      className="mt-3 text-lg font-semibold leading-snug text-[#1d1d1f]"
                    >
                      {aiFeaturedProject.aiSuggestion.outOfScopeCount} Permintaan ditandai Di luar
                      scope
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

                    <button
                      type="button"
                      onClick={() => void openProjectDetail(aiFeaturedProject)}
                      className="mt-4 inline-flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#158477] px-4 text-sm font-medium text-white transition-colors hover:bg-[#11786c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                    >
                      Tinjau & konfirmasi
                      <ChevronRight size={16} aria-hidden />
                    </button>
                  </section>
                ) : (
                  <section
                    aria-labelledby="card-ai-fallback-heading"
                    className="flex flex-col gap-3 rounded-2xl border border-[#e5e5ea] bg-white p-[18px]"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <h2
                        id="card-ai-fallback-heading"
                        className="text-sm font-semibold text-[#1d1d1f]"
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
                        onClick={openCreateModal}
                        className="inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-3 text-xs font-semibold text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477]"
                      >
                        <Plus size={14} aria-hidden />
                        Buat proyek baru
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
                className="rounded-2xl border border-[#e5e5ea] bg-white p-5"
              >
                  <div>
                    <h2
                      id="card-action-queue-heading"
                      className="text-sm font-semibold text-[#1d1d1f]"
                    >
                      {DASHBOARD_COPY.actionQueueHeading}
                    </h2>
                    <p className="mt-0.5 text-xs text-[#6e6e73] tabular-nums">
                      {actionItems.length} hal perlu ditindaklanjuti
                    </p>
                  </div>

                  {actionItems.length > 0 ? (
                    <div className="mt-3 space-y-1">
                      {actionItems.map((item) => {
                        const { icon: Icon, wrapClass } = actionItemAppearance(item.kind);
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
                            <ChevronRight
                              size={16}
                              className="shrink-0 text-[#6e6e73]"
                              aria-hidden
                            />
                          </>
                        );

                        const rowClass =
                          "flex min-h-[56px] w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]";

                        if (!isFreelancer && item.clientLink) {
                          return (
                            <Link key={item.key} href={item.clientLink} className={rowClass}>
                              {content}
                            </Link>
                          );
                        }

                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => handleActionItemClick(item)}
                            className={`cursor-pointer ${rowClass}`}
                          >
                            {content}
                          </button>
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
              <div className="flex flex-col gap-5">
                <section
                  aria-label="Ringkasan angka utama"
                  className="grid grid-cols-2 gap-[11px] lg:grid-cols-4"
                >
                  <div className="flex min-w-0 flex-col justify-between gap-2 rounded-2xl border border-[#e5e5ea] bg-white px-[14px] py-[13px]">
                    <span className="font-mono text-[10px] font-semibold tracking-[0.06em] text-[#6e6e73] uppercase">
                      {DASHBOARD_COPY.billingHeading}
                    </span>
                    <p className="text-2xl font-bold leading-[1.1] tracking-[-0.03em] tabular-nums text-[#1d1d1f]">
                      {formatPercentId(metrics.paidPercent)}
                    </p>
                    <div className="space-y-1.5">
                      <div
                        className="h-[3px] w-full overflow-hidden rounded-[2px] bg-[#ececf0]"
                        aria-hidden
                      >
                        <div
                          className="h-full transition-all motion-reduce:transition-none"
                          style={{ width: `${clampedPaidPct}%`, backgroundColor: barColor }}
                        />
                      </div>
                      <p className="text-[11.5px] text-[#6e6e73]">
                        {overviewBillingTone.statusLabel}
                      </p>
                    </div>
                  </div>
                  <div className="flex min-w-0 flex-col justify-between gap-2 rounded-2xl border border-[#e5e5ea] bg-white px-[14px] py-[13px]">
                    <span className="font-mono text-[10px] font-semibold tracking-[0.06em] text-[#6e6e73] uppercase">
                      Total Kontrak
                    </span>
                    <p className="text-2xl font-bold leading-[1.1] tracking-[-0.03em] tabular-nums text-[#1d1d1f]">
                      {formatRupiah(metrics.totalContractValue)}
                    </p>
                    <p className="text-[11.5px] text-[#6e6e73]">
                      {metrics.projectCount} proyek terdaftar
                    </p>
                  </div>
                  <div className="flex min-w-0 flex-col justify-between gap-2 rounded-2xl border border-[#e5e5ea] bg-white px-[14px] py-[13px]">
                    <span className="font-mono text-[10px] font-semibold tracking-[0.06em] text-[#6e6e73] uppercase">
                      Tagihan Lunas
                    </span>
                    <p className="text-2xl font-bold leading-[1.1] tracking-[-0.03em] tabular-nums text-[#1d1d1f]">
                      {formatRupiah(metrics.paidTotal)}
                    </p>
                    <p
                      className={`text-[11.5px] font-medium ${
                        metrics.unpaidTotal > 0 ? "text-[#92400e]" : "text-[#27500a]"
                      }`}
                    >
                      {metrics.unpaidTotal > 0
                        ? `${formatRupiah(metrics.unpaidTotal)} belum lunas`
                        : `${metrics.paidInvoicesCount} Tagihan lunas`}
                    </p>
                  </div>
                  <div className="flex min-w-0 flex-col justify-between gap-2 rounded-2xl border border-[#e5e5ea] bg-white px-[14px] py-[13px]">
                    <span className="font-mono text-[10px] font-semibold tracking-[0.06em] text-[#6e6e73] uppercase">
                      File Asli Terbuka
                    </span>
                    <p className="text-2xl font-bold leading-[1.1] tracking-[-0.03em] tabular-nums text-[#1d1d1f]">
                      {metrics.unlockedCount} / {metrics.projectCount}
                    </p>
                    <p className="text-[11.5px] text-[#6e6e73]">
                      Putaran {metrics.usedRevisions}/{metrics.totalRevisionQuota}
                    </p>
                  </div>
                </section>

                <div className="dashboard-accent grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
                  <div className="flex min-w-0 flex-col gap-5">{projectsCard}</div>
                  <div className="flex min-w-0 flex-col gap-5">
                    {actionQueueCard}
                    {aiCard}
                    {statusCard}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* TAB 2: PROYEK SAYA */}
          {resolvedTab === "projects" && (
            <>
              {projects.length > 0 && (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: "all", label: "Semua" },
                        { id: "action", label: "Perlu aksi" },
                        { id: "waiting", label: "Menunggu" },
                        { id: "done", label: "Selesai" },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFilter(f.id)}
                        className={`h-9 cursor-pointer rounded-full border px-3.5 text-xs font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] ${
                          filter === f.id
                            ? "border-[#1d1d1f] bg-[#1d1d1f] text-white"
                            : "border-[#d2d2d7] bg-white text-[#48484d] hover:bg-[#fbfbfd]"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-64 lg:hidden">
                    <Search
                      size={15}
                      className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#6e6e73]"
                      aria-hidden
                    />
                    <input
                      type="search"
                      value={query}
                      onChange={(e) => handleSearchChange(e.target.value)}
                      placeholder="Cari proyek..."
                      aria-label="Cari proyek di tab proyek"
                      className="h-10 w-full rounded-lg border border-[#d2d2d7] bg-white pr-3 pl-9 text-xs text-[#1d1d1f] focus-visible:outline-2 focus-visible:outline-[#158477]"
                    />
                  </div>
                </div>
              )}

              {hydratingProjects ? (
                <div className="grid gap-4 md:grid-cols-2" aria-busy="true">
                  <div className="h-44 animate-pulse rounded-2xl border border-[#e5e5ea] bg-white p-5 motion-reduce:animate-none" />
                  <div className="h-44 animate-pulse rounded-2xl border border-[#e5e5ea] bg-white p-5 motion-reduce:animate-none" />
                </div>
              ) : visibleProjects.length > 0 ? (
                <div className="grid gap-4 md:grid-cols-2">
                  {visibleProjects.map((project: DashboardProjectItem) => {
                    const meta = CONTRACT_STATUS_META[project.contractStatus];
                    const progress =
                      project.totalMilestones > 0
                        ? Math.round(
                            (project.completedMilestones / project.totalMilestones) * 100,
                          )
                        : 0;
                    const hint = isFreelancer
                      ? project.actionHintFreelancer
                      : project.actionHintClient;
                    const needsAttention = isFreelancer
                      ? project.needsFreelancerAction
                      : project.needsClientAction;
                    const revisionState = classifyRevisionQuota(
                      project.revisionsUsed,
                      project.revisionQuota,
                      project.isUnlocked,
                    );

                    return (
                      <article
                        key={project.id}
                        className="flex flex-col justify-between rounded-2xl border border-[#e5e5ea] bg-white p-5"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-xs text-[#6e6e73]">
                                {CATEGORY_LABELS[project.category] ?? project.category} ·{" "}
                                {isFreelancer
                                  ? project.clientName
                                  : `Oleh ${project.freelancerName}`}
                              </p>
                              <h2 className="mt-1 text-base font-semibold text-[#1d1d1f]">
                                {project.name}
                              </h2>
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
                              <span className="font-semibold tabular-nums text-[#1d1d1f]">
                                {formatRupiah(project.price)}
                              </span>
                            </div>
                            {(revisionState.label || project.unpaidAmount > 0) && (
                              <div className="flex flex-wrap gap-1.5">
                                {revisionState.label && (
                                  <span className="rounded-full border border-pending-amber-border bg-pending-amber-bg px-2 py-0.5 text-[11px] font-medium text-pending-amber-text">
                                    {revisionState.label}
                                  </span>
                                )}
                                {project.unpaidAmount > 0 && (
                                  <span className="rounded-full border border-pending-amber-border bg-pending-amber-bg px-2 py-0.5 text-[11px] font-medium text-pending-amber-text tabular-nums">
                                    Tagihan belum lunas · {formatRupiah(project.unpaidAmount)}
                                  </span>
                                )}
                              </div>
                            )}
                            <div className="h-[3px] w-full overflow-hidden rounded-full bg-[#1d1d1f]/15">
                              <div
                                className="h-full rounded-full bg-stage-preview-accent"
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                          </div>

                          <p
                            className={`mt-3 text-xs font-medium ${
                              isFreelancer && project.aiSuggestion
                                ? "text-[#11786c]"
                                : needsAttention
                                ? "text-pending-amber-text"
                                : "text-[#6e6e73]"
                            }`}
                          >
                            {hint}
                          </p>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#f0f0f3] pt-3.5">
                          {isFreelancer ? (
                            <button
                              type="button"
                              onClick={() => void openProjectDetail(project)}
                              className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-lg bg-[#1d1d1f] px-4 text-xs font-medium text-[#f5f5f7] transition-colors hover:bg-[#48484d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                            >
                              <ExternalLink size={13} aria-hidden />
                              Buka proyek
                            </button>
                          ) : (
                            <Link
                              href={project.clientLink}
                              className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-[#1d1d1f] px-4 text-xs font-medium text-[#f5f5f7] transition-colors hover:bg-[#48484d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                            >
                              <ExternalLink size={13} aria-hidden />
                              Buka link proyek
                            </Link>
                          )}

                          {isFreelancer && project.clientLink && (
                            <button
                              type="button"
                              onClick={() =>
                                void copyClientLink(project.id, project.clientLink)
                              }
                              className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-3.5 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                            >
                              {copiedId === project.id ? (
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
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-[#d2d2d7] bg-white p-10 text-center">
                  <p className="text-base font-semibold text-[#1d1d1f]">
                    {projects.length === 0
                      ? isFreelancer
                        ? "Belum ada proyek."
                        : "Belum ada proyek aktif."
                      : "Tidak ada proyek yang cocok dengan filter."}
                  </p>
                  <p className="mx-auto mt-1.5 max-w-md text-xs text-[#6e6e73]">
                    {projects.length === 0
                      ? isFreelancer
                        ? "Buat proyek baru langsung untuk Klien WhatsApp agar draft Kontrak 8 butir langsung terbentuk."
                        : "Proyek akan muncul di sini begitu kamu memilih Penawaran di Papan Brief."
                      : "Coba pilih filter Semua atau hapus kata kunci pencarian."}
                  </p>
                  {projects.length === 0 && isFreelancer && (
                    <button
                      type="button"
                      onClick={openCreateModal}
                      className="mt-4 inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#158477] px-5 text-sm font-medium text-white hover:bg-[#11786c]"
                    >
                      <Plus size={16} aria-hidden />
                      Buat proyek pertama
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {/* TAB 3: PAPAN BRIEF */}
          {resolvedTab === "briefs" && (() => {
            const visibleBriefs = filterBriefsClientSide(briefs, {
              category: briefCategory,
              city: briefCity,
              onlyOpen: isFreelancer,
            });
            const hasBriefFilter = briefCategory !== "all" || briefCity.trim().length > 0;

            return (
              <section className="space-y-4">
                {briefBanner && (
                  <div
                    role="status"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#27500a]/25 bg-[#eef6e7] px-4 py-3 text-xs font-medium text-[#27500a]"
                  >
                    <span>{briefBanner}</span>
                    <button
                      type="button"
                      onClick={() => setBriefBanner(null)}
                      className="cursor-pointer underline hover:no-underline"
                    >
                      Tutup
                    </button>
                  </div>
                )}

                {apiAvailability.briefsList && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void refreshBriefsBoard(briefCategory, briefCity);
                    }}
                    className="flex flex-col gap-3 rounded-2xl border border-[#e5e5ea] bg-white p-4 sm:flex-row sm:items-end sm:justify-between"
                  >
                    <div className="grid flex-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="board-filter-category"
                          className="block text-xs font-semibold text-[#1d1d1f]"
                        >
                          Kategori
                        </label>
                        <select
                          id="board-filter-category"
                          value={briefCategory}
                          onChange={(e) => {
                            const next = e.target.value as Category | "all";
                            setBriefCategory(next);
                            void refreshBriefsBoard(next, briefCity);
                          }}
                          className="mt-1 h-10 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-xs text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
                        >
                          <option value="all">Semua kategori</option>
                          {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="board-filter-city"
                          className="block text-xs font-semibold text-[#1d1d1f]"
                        >
                          Kota
                        </label>
                        <input
                          id="board-filter-city"
                          type="search"
                          value={briefCity}
                          onChange={(e) => setBriefCity(e.target.value)}
                          placeholder="Cari kota (mis. Malang)"
                          className="mt-1 h-10 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-xs text-[#1d1d1f] placeholder:text-[#6e6e73] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="submit"
                        disabled={loadingBriefs}
                        className="inline-flex h-10 cursor-pointer items-center justify-center rounded-lg border border-[#d2d2d7] bg-white px-4 text-xs font-semibold text-[#1d1d1f] hover:bg-[#f5f5f7] disabled:opacity-50"
                      >
                        {loadingBriefs ? "Memuat..." : "Terapkan filter"}
                      </button>
                      {hasBriefFilter && (
                        <button
                          type="button"
                          disabled={loadingBriefs}
                          onClick={() => {
                            setBriefCategory("all");
                            setBriefCity("");
                            void refreshBriefsBoard("all", "");
                          }}
                          className="inline-flex h-10 cursor-pointer items-center justify-center rounded-lg px-3 text-xs font-medium text-[#11786c] hover:underline"
                        >
                          Reset
                        </button>
                      )}
                      {!isFreelancer && (
                        <button
                          type="button"
                          onClick={() => setBriefModalOpen(true)}
                          className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-[#158477] px-4 text-xs font-semibold text-white hover:bg-[#11786c]"
                        >
                          <Plus size={15} aria-hidden />
                          Posting Brief baru
                        </button>
                      )}
                    </div>
                  </form>
                )}

                {briefFilterError && (
                  <p
                    role="alert"
                    className="rounded-xl border border-[#b91c1c]/30 bg-[#fef2f2] px-4 py-2.5 text-xs font-medium text-[#b91c1c]"
                  >
                    {briefFilterError}
                  </p>
                )}

                {visibleBriefs.length > 0 ? (
                  <div className="space-y-3">
                    {visibleBriefs.map((b) => (
                      <article
                        key={b.id}
                        className={`overflow-hidden rounded-2xl border border-[#e5e5ea] bg-white ${STAGE_ACCENTS.brief.accentBorderClass}`}
                      >
                        <div
                          className={`flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e5ea] px-5 py-2.5 ${STAGE_ACCENTS.brief.headerTintClass}`}
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${STAGE_ACCENTS.brief.badgeClass}`}
                            >
                              {STAGE_ACCENTS.brief.label}
                            </span>
                            <p className="text-xs text-[#6e6e73]">
                              {CATEGORY_LABELS[b.category] ?? b.category} · {b.city} ·{" "}
                              {b.deadlineLabel}
                            </p>
                          </div>
                          <span
                            className={`rounded-full border px-3 py-0.5 text-xs font-medium ${
                              b.status === "open"
                                ? "border-[#27500a]/25 bg-[#eef6e7] text-[#27500a]"
                                : "border-[#d2d2d7] bg-white text-[#48484d]"
                            }`}
                          >
                            {b.status === "open" ? "Terbuka" : "Tertutup"}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                          <div>
                            <Link
                              href={`/briefs/${b.id}`}
                              className="text-base font-semibold text-[#1d1d1f] hover:text-[#11786c] hover:underline"
                            >
                              {b.title}
                            </Link>
                            <p className="mt-1 text-xs tabular-nums text-[#6e6e73]">
                              Anggaran {formatRupiah(b.budget)} · Oleh {b.clientName}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span
                              className={`rounded-full px-3 py-1 text-xs font-medium tabular-nums ${STAGE_ACCENTS.offer.badgeClass}`}
                            >
                              {b.offerCount} {STAGE_ACCENTS.offer.label}
                            </span>
                            <Link
                              href={`/briefs/${b.id}`}
                              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#19514b] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#11786c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477]"
                            >
                              {isFreelancer
                                ? "Lihat detail & ajukan penawaran"
                                : b.offerCount > 0 && b.status === "open"
                                ? "Bandingkan Penawaran"
                                : "Lihat detail"}
                              <ChevronRight size={14} aria-hidden />
                            </Link>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-[#d2d2d7] bg-white p-10 text-center">
                    <p className="text-base font-semibold text-[#1d1d1f]">
                      {apiAvailability.briefsList
                        ? hasBriefFilter
                          ? "Tidak ada Brief yang cocok dengan filter."
                          : isFreelancer
                          ? "Belum ada Brief terbuka saat ini."
                          : "Belum ada Brief yang diposting."
                        : "Papan Brief belum aktif di server API ini."}
                    </p>
                    <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#6e6e73]">
                      {apiAvailability.briefsList
                        ? hasBriefFilter
                          ? "Coba pilih kategori lain atau hapus kata kunci kota."
                          : isFreelancer
                          ? "Brief yang diposting Klien akan tampil di sini agar kamu dapat mengajukan Penawaran."
                          : "Posting Brief pertamamu untuk diperiksa otomatis dan ditawarkan ke Freelancer."
                        : isFreelancer
                        ? "Endpoint Papan Brief & Penawaran (#14/#15) sedang disiapkan backend. Sementara itu, kamu sudah bisa membuat proyek langsung untuk Klien WhatsApp."
                        : "Endpoint daftar Brief belum aktif di server API ini."}
                    </p>
                    {hasBriefFilter ? (
                      <button
                        type="button"
                        onClick={() => {
                          setBriefCategory("all");
                          setBriefCity("");
                          void refreshBriefsBoard("all", "");
                        }}
                        className="mt-4 inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-[#d2d2d7] bg-white px-5 text-sm font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                      >
                        Reset filter
                      </button>
                    ) : isFreelancer ? (
                      <button
                        type="button"
                        onClick={openCreateModal}
                        className="mt-4 inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#158477] px-5 text-sm font-medium text-white hover:bg-[#11786c]"
                      >
                        <Plus size={16} aria-hidden />
                        Buat proyek baru
                      </button>
                    ) : (
                      apiAvailability.briefsList && (
                        <button
                          type="button"
                          onClick={() => setBriefModalOpen(true)}
                          className="mt-4 inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#158477] px-5 text-sm font-medium text-white hover:bg-[#11786c]"
                        >
                          <Plus size={16} aria-hidden />
                          Posting Brief pertama
                        </button>
                      )
                    )}
                  </div>
                )}
              </section>
            );
          })()}

          {/* TAB 4: PROFIL FREELANCER */}
          {resolvedTab === "profile" && isFreelancer && (
            <section className="space-y-4">
              <div className="rounded-2xl border border-[#e5e5ea] bg-white p-6">
                <div className="flex flex-wrap items-center gap-4 border-b border-[#f0f0f3] pb-5">
                  <div
                    className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#158477] text-sm font-semibold text-white"
                    aria-hidden
                  >
                    {getInitials(displayName)}
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-[#1d1d1f]">{displayName}</h2>
                    <p className="text-xs text-[#6e6e73]">
                      Akun Freelancer terdaftar
                    </p>
                  </div>
                </div>

                <dl className="mt-5 grid gap-4 sm:grid-cols-3">
                  <div className="rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] p-4">
                    <dt className="text-xs font-medium text-[#6e6e73]">Nama lengkap</dt>
                    <dd className="mt-1 text-sm font-semibold text-[#1d1d1f]">
                      {user.full_name?.trim() || "Belum diisi"}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] p-4">
                    <dt className="text-xs font-medium text-[#6e6e73]">Email</dt>
                    <dd className="mt-1 text-sm font-semibold text-[#1d1d1f]">{user.email}</dd>
                  </div>
                  <div className="rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] p-4">
                    <dt className="text-xs font-medium text-[#6e6e73]">Nomor telepon</dt>
                    <dd className="mt-1 text-sm font-semibold tabular-nums text-[#1d1d1f]">
                      {user.phone?.trim() || "Belum diisi"}
                    </dd>
                  </div>
                </dl>

                {!(apiAvailability.profileEdit && initialProfile) && (
                  <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#e5e5ea] bg-[#f5f5f7] p-4 text-xs text-[#48484d]">
                    <Info size={16} className="mt-0.5 shrink-0 text-[#11786c]" aria-hidden />
                    <p className="leading-relaxed">
                      Profil Freelancer belum dapat dimuat dari server API. Muat ulang halaman untuk
                      menyunting kota, kategori, dan portofolio.
                    </p>
                  </div>
                )}
              </div>
              {apiAvailability.profileEdit && initialProfile && (
                <FreelancerProfileEditor initialProfile={initialProfile} />
              )}
            </section>
          )}
        </div>
      </main>

      {/* Modal Buat Proyek Baru (POST /api/projects) */}
      {createModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="dash-create-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1d1d1f]/65 p-4 backdrop-blur-xs"
          onClick={() => !creating && setCreateModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-[#d2d2d7] bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#e5e5ea] pb-3.5">
              <div>
                <h2 id="dash-create-title" className="text-lg font-semibold text-[#1d1d1f]">
                  Buat proyek baru
                </h2>
                <p className="text-xs text-[#6e6e73]">
                  Otomatis menyiapkan draft Kontrak 8 butir & link proyek Klien.
                </p>
              </div>
              <button
                type="button"
                disabled={creating}
                onClick={() => setCreateModalOpen(false)}
                aria-label="Tutup modal"
                className="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg border border-[#e5e5ea] text-[#1d1d1f] hover:bg-[#f5f5f7] disabled:opacity-50"
              >
                <X size={18} aria-hidden />
              </button>
            </div>

            <form onSubmit={handleSubmitNewProject} className="mt-4 space-y-4">
              <div>
                <label htmlFor="dash-proj-name" className="block text-xs font-semibold text-[#1d1d1f]">
                  Nama proyek
                </label>
                <input
                  ref={nameInputRef}
                  id="dash-proj-name"
                  type="text"
                  required
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="Contoh: Logo Kopi Senja"
                  className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
                />
                {fieldErrors.name && (
                  <p className="mt-1 text-xs text-[#b91c1c]">{fieldErrors.name}</p>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="dash-proj-cat" className="block text-xs font-semibold text-[#1d1d1f]">
                    Kategori
                  </label>
                  <select
                    id="dash-proj-cat"
                    value={projectCategory}
                    onChange={(e) => setProjectCategory(e.target.value as Category)}
                    className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
                  >
                    {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.category && (
                    <p className="mt-1 text-xs text-[#b91c1c]">{fieldErrors.category}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="dash-proj-price"
                    className="block text-xs font-semibold text-[#1d1d1f]"
                  >
                    Harga disepakati (Rp)
                  </label>
                  <input
                    id="dash-proj-price"
                    type="number"
                    min={1}
                    required
                    value={projectPrice}
                    onChange={(e) => setProjectPrice(e.target.value)}
                    className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm tabular-nums text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
                  />
                  {fieldErrors.price && (
                    <p className="mt-1 text-xs text-[#b91c1c]">{fieldErrors.price}</p>
                  )}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="dash-client-name"
                    className="block text-xs font-semibold text-[#1d1d1f]"
                  >
                    Nama Klien
                  </label>
                  <input
                    id="dash-client-name"
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Sari · Warung Mbak Sari"
                    className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
                  />
                  {fieldErrors.client_name && (
                    <p className="mt-1 text-xs text-[#b91c1c]">{fieldErrors.client_name}</p>
                  )}
                </div>
                <div>
                  <label
                    htmlFor="dash-client-wa"
                    className="block text-xs font-semibold text-[#1d1d1f]"
                  >
                    WhatsApp Klien (opsional)
                  </label>
                  <input
                    id="dash-client-wa"
                    type="tel"
                    value={clientWhatsapp}
                    onChange={(e) => setClientWhatsapp(e.target.value)}
                    placeholder="081234567890"
                    className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
                  />
                  {fieldErrors.client_whatsapp && (
                    <p className="mt-1 text-xs text-[#b91c1c]">{fieldErrors.client_whatsapp}</p>
                  )}
                </div>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="rounded-lg border border-[#b91c1c]/30 bg-[#fef2f2] px-3 py-2 text-xs font-medium text-[#b91c1c]"
                >
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-[#e5e5ea] pt-4">
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => setCreateModalOpen(false)}
                  className="inline-flex h-11 cursor-pointer items-center rounded-lg border border-[#d2d2d7] bg-white px-4 text-sm font-medium text-[#1d1d1f] hover:bg-[#f5f5f7] disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex h-11 cursor-pointer items-center rounded-lg bg-[#158477] px-5 text-sm font-medium text-white hover:bg-[#11786c] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {creating ? "Membuat proyek..." : "Buat proyek"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Detail Ringkas Proyek (Freelancer) */}
      {detailModal.open && detailModal.item && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="dash-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-end bg-[#1d1d1f]/60 backdrop-blur-xs"
          onClick={() => setDetailModal((prev) => ({ ...prev, open: false }))}
        >
          <div
            className="flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-[#d2d2d7] bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#e5e5ea] pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-[#6e6e73]">
                    {CATEGORY_LABELS[detailModal.item.category] ?? detailModal.item.category} ·{" "}
                    {detailModal.item.clientName}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                      CONTRACT_STATUS_META[detailModal.item.contractStatus].toneClass
                    }`}
                  >
                    {CONTRACT_STATUS_META[detailModal.item.contractStatus].label}
                  </span>
                </div>
                <h2 id="dash-detail-title" className="mt-1 text-lg font-semibold text-[#1d1d1f]">
                  {detailModal.item.name}
                </h2>
                {detailModal.item.clientWhatsapp && (
                  <p className="mt-0.5 text-xs tabular-nums text-[#6e6e73]">
                    WhatsApp Klien: {detailModal.item.clientWhatsapp}
                  </p>
                )}
              </div>

              <button
                ref={detailCloseRef}
                type="button"
                aria-label="Tutup detail proyek"
                onClick={() => setDetailModal((prev) => ({ ...prev, open: false }))}
                className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#e5e5ea] text-[#1d1d1f] hover:bg-[#f5f5f7]"
              >
                <X size={18} aria-hidden />
              </button>
            </div>

            {detailModal.error && (
              <p
                role="alert"
                className="mt-4 rounded-lg border border-[#b91c1c]/30 bg-[#fef2f2] px-3 py-2 text-xs font-medium text-[#b91c1c]"
              >
                {detailModal.error}
              </p>
            )}

            <div className="mt-4 space-y-5">
              {/* Link Akses Klien */}
              {detailModal.item.clientLink && (
                <div className="rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] p-4">
                  <p className="text-xs font-semibold text-[#1d1d1f]">Tautan Proyek Klien</p>
                  <p className="mt-1 truncate font-mono text-xs text-[#11786c]">
                    {renderFullClientUrl(detailModal.item.clientLink)}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void copyClientLink(detailModal.item!.id, detailModal.item!.clientLink)
                      }
                      className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-[#1d1d1f] px-3.5 text-xs font-medium text-[#f5f5f7] hover:bg-[#48484d]"
                    >
                      {copiedId === detailModal.item.id ? (
                        <>
                          <Check size={13} className="text-[#4ad0be]" aria-hidden />
                          Tersalin
                        </>
                      ) : (
                        <>
                          <Copy size={13} aria-hidden />
                          Salin link Klien
                        </>
                      )}
                    </button>

                    {detailModal.item.contractStatus !== "draft" && (
                      <Link
                        href={detailModal.item.clientLink}
                        className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-3.5 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                      >
                        <ExternalLink size={13} aria-hidden />
                        Buka tampilan Klien
                      </Link>
                    )}

                    <Link
                      href={`/projects/${detailModal.item.id}/evidence`}
                      className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-3.5 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                    >
                      <FileCheck size={13} aria-hidden />
                      Paket Bukti
                    </Link>
                  </div>
                  {detailModal.item.contractStatus === "draft" && (
                    <p className="mt-2.5 text-[11px] text-[#6e6e73]">
                      Kontrak masih berstatus Draft. Klien dapat membuka tautan ini setelah Kontrak
                      dikirim.
                    </p>
                  )}
                </div>
              )}

              {/* Ringkasan Kontrak & Kuota */}
              {detailModal.loading && !detailModal.item.rawDetail ? (
                <div className="space-y-3" aria-busy="true">
                  <div className="h-24 animate-pulse rounded-xl bg-[#f5f5f7] motion-reduce:animate-none" />
                  <div className="h-44 animate-pulse rounded-xl bg-[#f5f5f7] motion-reduce:animate-none" />
                </div>
              ) : detailModal.item.rawDetail ? (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-xl border border-[#e5e5ea] bg-white p-3">
                      <p className="text-[11px] text-[#6e6e73]">Harga Kontrak</p>
                      <p className="mt-1 text-sm font-semibold tabular-nums text-[#1d1d1f]">
                        {formatRupiah(detailModal.item.rawDetail.contract.price)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#e5e5ea] bg-white p-3">
                      <p className="text-[11px] text-[#6e6e73]">Kuota Putaran</p>
                      <p className="mt-1 text-sm font-semibold tabular-nums text-stage-preview-accent">
                        {detailModal.item.revisionsUsed}/{detailModal.item.rawDetail.contract.revision_quota}×
                      </p>
                      {(() => {
                        const modalRev = classifyRevisionQuota(
                          detailModal.item.revisionsUsed,
                          detailModal.item.rawDetail.contract.revision_quota,
                          detailModal.item.isUnlocked,
                        );
                        return modalRev.label ? (
                          <span className="mt-1.5 inline-block rounded-full border border-pending-amber-border bg-pending-amber-bg px-2 py-0.5 text-[10px] font-medium text-pending-amber-text">
                            {modalRev.label}
                          </span>
                        ) : null;
                      })()}
                    </div>
                    <div className="rounded-xl border border-[#e5e5ea] bg-white p-3">
                      <p className="text-[11px] text-[#6e6e73]">Tambahan / Putaran</p>
                      <p className="mt-1 text-sm font-semibold tabular-nums text-[#1d1d1f]">
                        {formatRupiah(detailModal.item.rawDetail.contract.extra_revision_price)}
                      </p>
                    </div>
                  </div>

                  {/* 8 Butir Kontrak */}
                  <div
                    className={`overflow-hidden rounded-xl border border-[#e5e5ea] bg-white ${STAGE_ACCENTS.contract.accentBorderClass}`}
                  >
                    <div
                      className={`flex items-center justify-between gap-2 border-b border-[#e5e5ea] px-4 py-2.5 ${STAGE_ACCENTS.contract.headerTintClass}`}
                    >
                      <h3 className="text-xs font-semibold text-[#1d1d1f]">8 Butir Kontrak</h3>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${STAGE_ACCENTS.contract.badgeClass}`}
                      >
                        <PenLine size={11} aria-hidden />
                        {STAGE_ACCENTS.contract.label}
                      </span>
                    </div>
                    <dl className="divide-y divide-[#f0f0f3] p-4 text-xs">
                      {SCOPE_LABELS.map((item) => (
                        <div key={item.key} className="py-2 first:pt-0 last:pb-0">
                          <dt className="font-medium text-[#6e6e73]">{item.label}</dt>
                          <dd className="mt-0.5 text-[#1d1d1f]">
                            {detailModal.item!.rawDetail!.contract.scope[item.key]}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>

                  {/* Milestone & Tagihan */}
                  {(() => {
                    const modalHasInvoices = (detailModal.item.rawDetail.milestones ?? []).some(
                      (m) => m.invoices.length > 0,
                    );
                    const modalBillingTone = getBillingStageTone(
                      !modalHasInvoices
                        ? "none"
                        : detailModal.item.unpaidAmount === 0
                        ? "paid"
                        : "unpaid",
                    );
                    return (
                  <div
                    className={`rounded-xl border border-[#e5e5ea] bg-white p-4 ${
                      modalHasInvoices ? modalBillingTone.accentBorderClass : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold text-[#1d1d1f]">
                        Milestone & Tagihan
                      </h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${modalBillingTone.badgeClass}`}
                      >
                        {STAGE_ACCENTS.billing.label} · {modalBillingTone.statusLabel}
                      </span>
                    </div>
                    <div className="mt-3 space-y-2">
                      {(detailModal.item.rawDetail.milestones ?? []).length > 0 ? (
                        detailModal.item.rawDetail.milestones!.map((ms) => {
                          const msMeta = MILESTONE_STATUS_META[ms.status];
                          return (
                            <div
                              key={ms.id}
                              className="rounded-lg border border-[#f0f0f3] bg-[#fbfbfd] p-3 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-[#1d1d1f]">
                                  {ms.title} ({ms.percent}%)
                                </span>
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${msMeta.toneClass}`}
                                >
                                  {msMeta.label}
                                </span>
                              </div>
                              {ms.invoices.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                  {ms.invoices.map((inv) => (
                                    <span
                                      key={inv.id}
                                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ${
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
                            </div>
                          );
                        })
                      ) : (
                        detailModal.item.rawDetail.contract.milestones.map((plan, idx) => (
                          <div
                            key={`${plan.title}-${idx}`}
                            className="flex items-center justify-between rounded-lg border border-[#f0f0f3] bg-[#fbfbfd] p-3 text-xs"
                          >
                            <span className="font-medium text-[#1d1d1f]">{plan.title}</span>
                            <span className="tabular-nums text-[#6e6e73]">{plan.percent}%</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                    );
                  })()}
                </>
              ) : null}

              <div className="rounded-xl border border-[#e5e5ea] bg-[#f5f5f7] p-3.5 text-xs text-[#6e6e73]">
                Penyuntingan Kontrak penuh, kirim Kontrak ke Klien, dan unggah file Milestone akan
                hadir pada halaman proyek Freelancer (<code className="text-[#1d1d1f]">/projects/[id]</code>).
              </div>
            </div>
          </div>
        </div>
      )}

      {!isFreelancer && (
        <CreateBriefModal
          open={briefModalOpen}
          onClose={() => setBriefModalOpen(false)}
          onCreated={(item) => {
            setBriefs((prev) => [item, ...prev.filter((b) => b.id !== item.id)]);
            setBriefCategory("all");
            setBriefCity("");
            setBriefBanner(`Brief "${item.title}" berhasil diposting ke Papan Brief.`);
            setActiveTab("briefs");
          }}
        />
      )}
    </div>
  );
}
