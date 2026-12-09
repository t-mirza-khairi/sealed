"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Briefcase,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  FileCheck,
  FileText,
  FolderKanban,
  LayoutGrid,
  Plus,
  QrCode,
  Search,
  Sparkles,
  Upload,
  User,
  X,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import {
  CATEGORY_LABELS,
  CONTRACT_STATUS_META,
  type Category,
  type DashboardMode,
  type DashboardProjectSummary,
  type DashboardRole,
  type DashboardVariantProps,
  formatRupiah,
} from "./mockDashboardData";

type NavTab = "overview" | "projects" | "briefs" | "profile";
type StatusFilter = "all" | "action" | "waiting" | "done";

type ActionQueueItem = {
  key: string;
  title: string;
  description: string;
  icon: typeof Sparkles;
  iconWrapClass: string;
  href?: string;
  onClick?: () => void;
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SL";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatPercentId(value: number): string {
  return `${new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: value % 1 === 0 ? 0 : 1,
    maximumFractionDigits: 1,
  }).format(value)}%`;
}

/**
 * Varian A — Ringkasan & Sidebar Selaras
 * Memadukan app-shell sidebar berpil gelap (#1d1d1f) dengan bento Ringkasan non-escrow yang patuh GLOSSARY.md & DESIGN.md.
 */
export function VariantA({
  role,
  mode,
  profile,
  clientUser,
  projects,
  briefs,
  copiedProjectId,
  lastEvent,
  actions,
}: DashboardVariantProps) {
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);

  // Form state modal Buat Proyek Baru
  const [projectName, setProjectName] = useState("");
  const [projectCategory, setProjectCategory] = useState<Category>("graphic_design");
  const [clientName, setClientName] = useState("");
  const [clientWhatsapp, setClientWhatsapp] = useState("");
  const [projectPrice, setProjectPrice] = useState("1500000");
  const [formError, setFormError] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  // Profil form state
  const [profileName, setProfileName] = useState(profile.fullName);
  const [profileCity, setProfileCity] = useState(profile.city);
  const [profileCategory, setProfileCategory] = useState<Category>(profile.primaryCategory);
  const [profileBio, setProfileBio] = useState(profile.bio);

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

  useEffect(() => {
    if (!modalOpen) return;
    nameInputRef.current?.focus();
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setModalOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen]);

  const isFreelancer = role === "freelancer";
  const resolvedTab: NavTab = !isFreelancer && activeTab === "profile" ? "overview" : activeTab;

  const visibleProjects = projects.filter((p) => {
    const trimmed = query.trim().toLowerCase();
    const matchesSearch =
      !trimmed ||
      p.name.toLowerCase().includes(trimmed) ||
      p.clientName.toLowerCase().includes(trimmed) ||
      CATEGORY_LABELS[p.category].toLowerCase().includes(trimmed);
    if (!matchesSearch) return false;

    const isDone = p.completedMilestones === p.totalMilestones && p.unpaidAmount === 0;
    const needsAction = isFreelancer ? p.needsFreelancerAction : p.needsClientAction;

    if (filter === "all") return true;
    if (filter === "action") return needsAction;
    if (filter === "waiting") return !needsAction && !isDone;
    return isDone;
  });

  // Metrik ringkasan berbasis data proyek aktif
  const totalContractValue = projects.reduce((sum, p) => sum + p.price, 0);
  const paidTotal = projects.reduce((sum, p) => sum + p.paidAmount, 0);
  const unpaidTotal = projects.reduce((sum, p) => sum + p.unpaidAmount, 0);
  const issuedInvoiceTotal = paidTotal + unpaidTotal;
  const paidPercent =
    issuedInvoiceTotal > 0 ? Math.round((paidTotal / issuedInvoiceTotal) * 1000) / 10 : 0;
  const paidInvoicesCount = projects.reduce((sum, p) => sum + p.paidInvoiceCount, 0);
  const unlockedCount = projects.filter(
    (p) => p.completedMilestones === p.totalMilestones && p.unpaidAmount === 0,
  ).length;

  const draftCount = projects.filter((p) => p.contractStatus === "draft").length;
  const sentCount = projects.filter((p) => p.contractStatus === "sent").length;
  const inProgressCount = projects.filter(
    (p) =>
      p.contractStatus === "approved" &&
      !(p.completedMilestones === p.totalMilestones && p.unpaidAmount === 0),
  ).length;

  const usedRevisions = projects.reduce((sum, p) => sum + p.revisionsUsed, 0);
  const totalRevisionQuota = projects.reduce((sum, p) => sum + p.revisionQuota, 0);
  const revisionPercent =
    totalRevisionQuota > 0 ? Math.round((usedRevisions / totalRevisionQuota) * 100) : 0;

  const aiFeaturedProject =
    isFreelancer ? projects.find((p) => p.aiSuggestion && p.aiSuggestion.outOfScopeCount > 0) ?? null : null;

  // Antrean "Perlu tindakanmu" khusus aksi peran aktif
  const actionItems: ActionQueueItem[] = [];
  if (isFreelancer) {
    for (const p of projects) {
      if (p.aiSuggestion) {
        actionItems.push({
          key: `ai-${p.id}`,
          title: p.name,
          description: `Konfirmasi saran AI di Paket Revisi #${p.aiSuggestion.revisionRoundNumber}`,
          icon: Sparkles,
          iconWrapClass: "bg-[#eefaf8] text-[#11786c]",
          href: "/prototype/project?variant=B",
        });
      }
      if (p.contractStatus === "draft") {
        actionItems.push({
          key: `draft-${p.id}`,
          title: p.name,
          description: "Lengkapi & kirim draft Kontrak",
          icon: FileText,
          iconWrapClass: "bg-[#eff6ff] text-[#0051a8]",
          href: "/prototype/project?variant=B",
        });
      } else if (p.contractStatus === "approved" && p.activeMilestoneStatus === "in_progress") {
        actionItems.push({
          key: `ms-${p.id}`,
          title: p.name,
          description: `Unggah & kirim hasil Milestone ${p.activeMilestoneLabel.replace(/^\d+\/\d+\s*·\s*/, "")}`,
          icon: Upload,
          iconWrapClass: "bg-[#fef2f2] text-[#b91c1c]",
          href: "/prototype/project?variant=B",
        });
      }
    }
    if (briefs.length > 0) {
      actionItems.push({
        key: "open-briefs",
        title: "Papan Brief Terbuka",
        description: `${briefs.length} Brief siap menerima Penawaran`,
        icon: Briefcase,
        iconWrapClass: "bg-[#eef6e7] text-[#3b6d11]",
        onClick: () => setActiveTab("briefs"),
      });
    }
  } else {
    for (const p of projects) {
      if (p.contractStatus === "sent") {
        actionItems.push({
          key: `client-contract-${p.id}`,
          title: p.name,
          description: "Tinjau & setujui 8 butir Kontrak",
          icon: FileCheck,
          iconWrapClass: "bg-[#eff6ff] text-[#0051a8]",
          href: "/prototype/client?variant=B",
        });
      }
      if (p.unpaidAmount > 0) {
        actionItems.push({
          key: `client-invoice-${p.id}`,
          title: p.name,
          description: `Lunasi Tagihan ${formatRupiah(p.unpaidAmount)} via QRIS`,
          icon: QrCode,
          iconWrapClass: "bg-[#fef2f2] text-[#b91c1c]",
          href: "/prototype/client?variant=B",
        });
      }
    }
    if (briefs.length > 0) {
      actionItems.push({
        key: "client-briefs",
        title: "Brief Saya",
        description: `${briefs.length} Brief menunggu pilihan Penawaran`,
        icon: Briefcase,
        iconWrapClass: "bg-[#eef6e7] text-[#3b6d11]",
        onClick: () => setActiveTab("briefs"),
      });
    }
  }

  function handleRoleSwitch(nextRole: DashboardRole) {
    setFilter("all");
    if (nextRole === "client" && activeTab === "profile") {
      setActiveTab("overview");
    }
    actions.setRole(nextRole);
  }

  function handleModeSwitch(nextMode: DashboardMode) {
    setFilter("all");
    actions.setMode(nextMode);
  }

  function handleSearchChange(val: string) {
    setQuery(val);
    if (resolvedTab !== "overview" && resolvedTab !== "projects") {
      setActiveTab("projects");
    }
  }

  function handleSubmitNewProject(e: React.FormEvent) {
    e.preventDefault();
    const err = actions.createProject({
      name: projectName,
      category: projectCategory,
      client_name: clientName,
      client_whatsapp: clientWhatsapp,
      price: Number(projectPrice),
    });
    if (err) {
      setFormError(err);
      return;
    }
    setProjectName("");
    setClientName("");
    setClientWhatsapp("");
    setProjectPrice("1500000");
    setFormError(null);
    setModalOpen(false);
    setActiveTab("projects");
  }

  function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    actions.updateProfile({
      fullName: profileName,
      city: profileCity,
      primaryCategory: profileCategory,
      bio: profileBio,
    });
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

  const displayName = isFreelancer ? profile.fullName : clientUser.fullName;
  const displaySubtitle = isFreelancer
    ? `${CATEGORY_LABELS[profile.primaryCategory]} · ${profile.city}`
    : "Klien · Akses via /p/{token}";

  const pageHeading =
    resolvedTab === "overview"
      ? "Ringkasan"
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
        ? "Pantau Kontrak, Milestone, kuota Putaran, dan status Tagihan proyekmu."
        : "Pantau Kontrak, Milestone, dan status Tagihan QRIS seluruh proyekmu lewat link /p/{token}."
      : resolvedTab === "projects"
      ? isFreelancer
        ? "Kelola Kontrak, link Klien, Milestone, dan Tagihan proyekmu di satu tempat."
        : "Seluruh aksi persetujuan Kontrak dan Milestone berlangsung lewat link proyek /p/{token}."
      : resolvedTab === "briefs"
      ? isFreelancer
        ? "Ajukan Penawaran harga, durasi, dan kuota Putaran pada Brief yang cocok."
        : "Brief otomatis tertutup begitu kamu memilih satu Penawaran Freelancer."
      : "Profil ini tampil saat kamu mengajukan Penawaran agar Klien bisa menilai karyamu.";

  const statusBreakdownRows: Array<{
    key: string;
    label: string;
    count: number;
    dotClass: string;
    targetFilter: StatusFilter;
  }> = [
    {
      key: "draft",
      label: "Draft Kontrak",
      count: draftCount,
      dotClass: "bg-[#8e8e93]",
      targetFilter: isFreelancer ? "action" : "waiting",
    },
    {
      key: "sent",
      label: "Menunggu Klien",
      count: sentCount,
      dotClass: "bg-[#11786c]",
      targetFilter: isFreelancer ? "waiting" : "action",
    },
    {
      key: "in_progress",
      label: "Milestone Berjalan",
      count: inProgressCount,
      dotClass: "bg-[#0051a8]",
      targetFilter: "action",
    },
    {
      key: "done",
      label: "Selesai & Lunas",
      count: unlockedCount,
      dotClass: "bg-[#3b6d11]",
      targetFilter: "done",
    },
  ];

  function renderPrimaryCta(compact = false) {
    if (isFreelancer) {
      return (
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className={`inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#1d1d1f] font-medium text-[#f5f5f7] transition-colors motion-reduce:transition-none hover:bg-[#48484d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] ${
            compact ? "px-3.5 text-xs" : "px-4 text-sm"
          }`}
        >
          <Plus size={16} aria-hidden />
          Buat proyek baru
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={actions.createSampleBrief}
        className={`inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#1d1d1f] font-medium text-[#f5f5f7] transition-colors motion-reduce:transition-none hover:bg-[#48484d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] ${
          compact ? "px-3.5 text-xs" : "px-4 text-sm"
        }`}
      >
        <Plus size={16} aria-hidden />
        Posting Brief
      </button>
    );
  }

  return (
    <div className="min-h-svh bg-[#f5f5f7] pb-24 text-[#1d1d1f] [color-scheme:light] lg:grid lg:grid-cols-[264px_1fr]">
      {/* Header & Navigasi Mobile (< lg) */}
      <header className="border-b border-[#e5e5ea] bg-white lg:hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Logo className="text-base text-[#1d1d1f]" />
            <span className="rounded-full border border-[#4ad0be] bg-white px-2.5 py-0.5 text-xs font-medium text-[#11786c]">
              {isFreelancer ? "Freelancer" : "Klien"}
            </span>
          </div>
          {renderPrimaryCta(true)}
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
                  className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 text-xs font-medium whitespace-nowrap transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] ${
                    active
                      ? "border-[#1d1d1f] bg-[#1d1d1f] text-[#f5f5f7]"
                      : "border-[#d2d2d7] bg-white text-[#1d1d1f] hover:bg-[#f5f5f7]"
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                        active ? "bg-white/15 text-[#4ad0be]" : "bg-[#f5f5f7] text-[#6e6e73]"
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
            <Logo className="text-lg text-[#1d1d1f]" />
            <span className="rounded-full border border-[#4ad0be] bg-white px-2.5 py-0.5 text-xs font-medium text-[#11786c]">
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
              className="h-10 w-full rounded-lg border border-[#e5e5ea] bg-[#fbfbfd] pr-11 pl-9 text-xs text-[#1d1d1f] placeholder:text-[#6e6e73] focus:border-[#158477] focus:bg-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#158477]"
            />
            <kbd className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded border border-[#d2d2d7] bg-white px-1.5 py-0.5 font-sans text-[10px] font-medium text-[#6e6e73]">
              ⌘K
            </kbd>
          </div>

          {/* Navigasi Utama */}
          <nav aria-label="Menu dashboard" className="space-y-1">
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
                    className={`flex min-h-11 w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] ${
                      active
                        ? "bg-[#1d1d1f] text-[#f5f5f7]"
                        : "text-[#1d1d1f] hover:bg-[#f5f5f7]"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon
                        size={16}
                        className={active ? "text-[#4ad0be]" : "text-[#6e6e73]"}
                        aria-hidden
                      />
                      {item.label}
                    </span>
                    {item.badge !== undefined && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
                          active ? "bg-white/15 text-[#4ad0be]" : "bg-[#f5f5f7] text-[#6e6e73]"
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

        {/* Bagian Bawah: Simulasi Prototype + Chip Profil */}
        <div className="mt-6 space-y-4">
          <div className="space-y-2.5 border-t border-[#e5e5ea] pt-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium tracking-wide text-[#6e6e73]">
                Simulasi prototype
              </p>
              <span className="rounded bg-[#f5f5f7] px-1.5 py-0.5 text-[10px] font-medium text-[#6e6e73]">
                In-memory
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#e5e5ea] bg-[#f5f5f7] p-1 text-xs">
              <button
                type="button"
                onClick={() => handleRoleSwitch("freelancer")}
                className={`min-h-8 cursor-pointer rounded-md font-medium transition-colors motion-reduce:transition-none ${
                  isFreelancer ? "bg-white text-[#1d1d1f]" : "text-[#6e6e73] hover:text-[#1d1d1f]"
                }`}
              >
                Freelancer
              </button>
              <button
                type="button"
                onClick={() => handleRoleSwitch("client")}
                className={`min-h-8 cursor-pointer rounded-md font-medium transition-colors motion-reduce:transition-none ${
                  !isFreelancer ? "bg-white text-[#1d1d1f]" : "text-[#6e6e73] hover:text-[#1d1d1f]"
                }`}
              >
                Klien
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#e5e5ea] bg-[#f5f5f7] p-1 text-xs">
              <button
                type="button"
                onClick={() => handleModeSwitch("populated")}
                className={`min-h-8 cursor-pointer rounded-md font-medium transition-colors motion-reduce:transition-none ${
                  mode === "populated"
                    ? "bg-white text-[#1d1d1f]"
                    : "text-[#6e6e73] hover:text-[#1d1d1f]"
                }`}
              >
                Terisi
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch("empty")}
                className={`min-h-8 cursor-pointer rounded-md font-medium transition-colors motion-reduce:transition-none ${
                  mode === "empty" ? "bg-white text-[#1d1d1f]" : "text-[#6e6e73] hover:text-[#1d1d1f]"
                }`}
              >
                Kosong
              </button>
            </div>

            <p className="truncate text-[11px] text-[#6e6e73]" aria-live="polite" title={lastEvent}>
              {lastEvent}
            </p>
          </div>

          {/* Chip Profil Bawah */}
          <div className="flex items-center gap-3 border-t border-[#e5e5ea] pt-3.5">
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
        </div>
      </aside>

      {/* Kanvas Utama */}
      <main className="px-4 py-6 sm:px-8 lg:py-8">
        <div className="mx-auto max-w-[1220px] space-y-6">
          {/* Simulasi Bar Mobile (< lg) */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e5e5ea] bg-white p-2.5 text-xs lg:hidden">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleRoleSwitch("freelancer")}
                className={`min-h-8 cursor-pointer rounded-md px-2.5 font-medium ${
                  isFreelancer ? "bg-[#1d1d1f] text-white" : "bg-[#f5f5f7] text-[#6e6e73]"
                }`}
              >
                Freelancer
              </button>
              <button
                type="button"
                onClick={() => handleRoleSwitch("client")}
                className={`min-h-8 cursor-pointer rounded-md px-2.5 font-medium ${
                  !isFreelancer ? "bg-[#1d1d1f] text-white" : "bg-[#f5f5f7] text-[#6e6e73]"
                }`}
              >
                Klien
              </button>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleModeSwitch("populated")}
                className={`min-h-8 cursor-pointer rounded-md px-2.5 font-medium ${
                  mode === "populated" ? "bg-[#1d1d1f] text-white" : "bg-[#f5f5f7] text-[#6e6e73]"
                }`}
              >
                Terisi
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch("empty")}
                className={`min-h-8 cursor-pointer rounded-md px-2.5 font-medium ${
                  mode === "empty" ? "bg-[#1d1d1f] text-white" : "bg-[#f5f5f7] text-[#6e6e73]"
                }`}
              >
                Kosong
              </button>
            </div>
          </div>

          {/* Header Halaman (Satu CTA Utama, Tanpa Kontrol Ganda) */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-[#1d1d1f] sm:text-[1.75rem]">
                {pageHeading}
              </h1>
              <p className="mt-1 text-sm text-[#6e6e73]">{pageSubtitle}</p>
            </div>
            <div className="hidden shrink-0 lg:block">{renderPrimaryCta()}</div>
          </div>

          {/* TAB 1: RINGKASAN (3-COLUMN BENTO) */}
          {resolvedTab === "overview" && (
            <div className="grid items-start gap-5 xl:grid-cols-[288px_minmax(0,1fr)_316px]">
              {/* Kolom Kiri: Pelunasan Tagihan + Status Proyek & Putaran */}
              <div className="space-y-5">
                {/* Kartu 1: Pelunasan Tagihan */}
                <section
                  aria-labelledby="card-billing-heading"
                  className="rounded-2xl border border-[#e5e5ea] bg-white p-5"
                >
                  <div>
                    <h2 id="card-billing-heading" className="text-sm font-semibold text-[#1d1d1f]">
                      Pelunasan Tagihan
                    </h2>
                    <p className="mt-0.5 text-xs text-[#6e6e73]">Dari Tagihan yang sudah terbit</p>
                  </div>

                  <p className="mt-3 text-4xl font-semibold tracking-tight tabular-nums text-[#1d1d1f]">
                    {formatPercentId(paidPercent)}
                  </p>

                  <p className="mt-2 text-xs leading-relaxed text-[#6e6e73]">
                    {unpaidTotal > 0 ? (
                      <>
                        <span className="font-medium tabular-nums text-[#1d1d1f]">
                          {formatRupiah(unpaidTotal)}
                        </span>{" "}
                        Tagihan belum lunas. File asli tetap tersegel hingga semua Tagihan QRIS
                        lunas.
                      </>
                    ) : projects.length > 0 && issuedInvoiceTotal > 0 ? (
                      "Semua Tagihan yang terbit sudah lunas. File asli terbuka otomatis."
                    ) : (
                      "Belum ada Tagihan yang terbit. Tagihan terbit setelah Klien menyetujui Milestone."
                    )}
                  </p>

                  {/* Bilah Progres Tipis */}
                  <div className="mt-4">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#f0f0f3]">
                      <div
                        className="h-full rounded-full bg-[#4ad0be] transition-all motion-reduce:transition-none"
                        style={{ width: `${Math.min(100, Math.max(0, paidPercent))}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] tabular-nums text-[#6e6e73]">
                      <span>0%</span>
                      <span>Target lunas 100%</span>
                    </div>
                  </div>

                  {/* 3 Baris Tabular */}
                  <dl className="mt-4 divide-y divide-[#f0f0f3] border-t border-[#f0f0f3] text-xs">
                    <div className="flex items-center justify-between gap-2 py-2.5">
                      <dt className="text-[#6e6e73]">Total Kontrak</dt>
                      <dd className="flex items-center gap-2 font-semibold tabular-nums text-[#1d1d1f]">
                        <span>{formatRupiah(totalContractValue)}</span>
                        <span className="rounded-full bg-[#f5f5f7] px-2 py-0.5 text-[11px] font-medium text-[#48484d]">
                          {projects.length} proyek
                        </span>
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-2.5">
                      <dt className="text-[#6e6e73]">Tagihan Lunas</dt>
                      <dd className="flex items-center gap-2 font-semibold tabular-nums text-[#1d1d1f]">
                        <span>{formatRupiah(paidTotal)}</span>
                        <span className="rounded-full bg-[#eef6e7] px-2 py-0.5 text-[11px] font-medium text-[#27500a]">
                          {paidInvoicesCount} Tagihan lunas
                        </span>
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2.5">
                      <dt className="text-[#6e6e73]">File Asli Terbuka</dt>
                      <dd className="font-semibold tabular-nums text-[#1d1d1f]">
                        {unlockedCount} / {projects.length}
                      </dd>
                    </div>
                  </dl>
                </section>

                {/* Kartu 2: Status Proyek & Putaran (Pengganti Grafik 8 Minggu Fiktif) */}
                <section
                  aria-labelledby="card-status-heading"
                  className="rounded-2xl border border-[#e5e5ea] bg-white p-5"
                >
                  <div>
                    <h2 id="card-status-heading" className="text-sm font-semibold text-[#1d1d1f]">
                      Status Proyek & Putaran
                    </h2>
                    <p className="mt-0.5 text-xs text-[#6e6e73]">
                      Ringkasan fase Kontrak & kuota Putaran
                    </p>
                  </div>

                  <div className="mt-3 space-y-1">
                    {statusBreakdownRows.map((row) => (
                      <button
                        key={row.key}
                        type="button"
                        onClick={() => setFilter(row.targetFilter)}
                        className="flex min-h-9 w-full cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#1d1d1f]"
                      >
                        <span className="inline-flex items-center gap-2 text-[#1d1d1f]">
                          <span className={`size-2 rounded-full ${row.dotClass}`} aria-hidden />
                          {row.label}
                        </span>
                        <span className="font-semibold tabular-nums text-[#1d1d1f]">
                          {row.count}
                        </span>
                      </button>
                    ))}
                  </div>

                  <div className="mt-4 border-t border-[#f0f0f3] pt-3.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#6e6e73]">Kuota Putaran Terpakai</span>
                      <span className="font-semibold tabular-nums text-[#1d1d1f]">
                        {usedRevisions} / {totalRevisionQuota} Putaran
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#f0f0f3]">
                      <div
                        className="h-full rounded-full bg-[#4ad0be] transition-all motion-reduce:transition-none"
                        style={{ width: `${Math.min(100, Math.max(0, revisionPercent))}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-[#6e6e73]">
                      Kuota Putaran dihitung per proyek.
                    </p>
                  </div>
                </section>
              </div>

              {/* Kolom Tengah: Daftar Proyek Aktif (Pengganti Waterfall Chart) */}
              <section
                aria-labelledby="card-active-projects-heading"
                className="rounded-2xl border border-[#e5e5ea] bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2
                      id="card-active-projects-heading"
                      className="text-base font-semibold text-[#1d1d1f]"
                    >
                      Daftar Proyek Aktif
                    </h2>
                    <p className="mt-0.5 text-xs text-[#6e6e73]">
                      {isFreelancer
                        ? "Buka proyek untuk kelola Kontrak, Milestone, atau salin link Klien."
                        : "Buka link /p/{token} untuk meninjau Kontrak, Milestone, dan Tagihan QRIS."}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("projects")}
                    className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[#11786c] transition-colors hover:bg-[#eefaf8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                  >
                    Proyek Saya
                    <ChevronRight size={14} aria-hidden />
                  </button>
                </div>

                {/* Filter Pil Tunggal */}
                {projects.length > 0 && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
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
                              ? "border-[#1d1d1f] bg-[#1d1d1f] text-[#f5f5f7]"
                              : "border-[#d2d2d7] bg-white text-[#48484d] hover:bg-[#f5f5f7]"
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
                        className="text-xs font-medium text-[#11786c] hover:underline"
                      >
                        Reset pencarian
                      </button>
                    )}
                  </div>
                )}

                {/* Baris Proyek */}
                {visibleProjects.length > 0 ? (
                  <div className="mt-4 divide-y divide-[#f0f0f3] border-t border-[#f0f0f3]">
                    {visibleProjects.map((project: DashboardProjectSummary) => {
                      const meta = CONTRACT_STATUS_META[project.contractStatus];
                      const progress =
                        project.totalMilestones > 0
                          ? Math.round((project.completedMilestones / project.totalMilestones) * 100)
                          : 0;
                      const hint = isFreelancer
                        ? project.actionHintFreelancer
                        : project.actionHintClient;
                      const needsAttention = isFreelancer
                        ? project.needsFreelancerAction
                        : project.needsClientAction;

                      return (
                        <article key={project.id} className="py-4 first:pt-4 last:pb-2">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs text-[#6e6e73]">
                                {CATEGORY_LABELS[project.category]} ·{" "}
                                {isFreelancer
                                  ? project.clientName
                                  : `Oleh ${project.freelancerName}`}
                              </p>
                              <h3 className="mt-0.5 text-sm font-semibold text-[#1d1d1f]">
                                {project.name}
                              </h3>
                            </div>
                            <span
                              className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${meta.toneClass}`}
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
                              {project.unpaidAmount > 0 && (
                                <>
                                  <span aria-hidden>·</span>
                                  <span className="rounded-full bg-[#fef2f2] px-2 py-0.5 text-[11px] font-medium text-[#b91c1c]">
                                    Tagihan {formatRupiah(project.unpaidAmount)}
                                  </span>
                                </>
                              )}
                            </div>
                            <span className="font-semibold text-[#1d1d1f]">
                              {formatRupiah(project.price)}
                            </span>
                          </div>

                          <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-[#1d1d1f]/10">
                            <div
                              className="h-full rounded-full bg-[#4ad0be]"
                              style={{ width: `${progress}%` }}
                            />
                          </div>

                          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                            <p
                              className={`text-xs font-medium ${
                                needsAttention ? "text-[#11786c]" : "text-[#6e6e73]"
                              }`}
                            >
                              {hint}
                            </p>

                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={
                                  isFreelancer
                                    ? "/prototype/project?variant=B"
                                    : "/prototype/client?variant=B"
                                }
                                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#1d1d1f] px-3 text-xs font-medium text-[#f5f5f7] transition-colors hover:bg-[#48484d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                              >
                                <ExternalLink size={13} aria-hidden />
                                {isFreelancer ? "Buka" : "Buka link"}
                              </Link>

                              {isFreelancer && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    actions.copyClientLink(project.id, project.clientLink)
                                  }
                                  className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-3 text-xs font-medium text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                                >
                                  {copiedProjectId === project.id ? (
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
                          ? "Buat proyek baru langsung untuk Klien WhatsApp atau ajukan Penawaran di Papan Brief."
                          : "Posting Brief pertama untuk menerima Penawaran dari Freelancer terverifikasi."
                        : "Coba ubah filter status atau kata kunci pencarian proyekmu."}
                    </p>
                    {projects.length === 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          isFreelancer ? setModalOpen(true) : actions.createSampleBrief()
                        }
                        className="mt-4 inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#158477] px-5 text-sm font-medium text-white hover:bg-[#11786c]"
                      >
                        <Plus size={16} aria-hidden />
                        {isFreelancer ? "Buat proyek pertama" : "Posting Brief"}
                      </button>
                    )}
                  </div>
                )}

                {/* Catatan Kaki Tersembunyi (Non-Escrow, QRIS Saja) */}
                <div className="mt-4 rounded-xl border border-[#e5e5ea] bg-[#f5f5f7] px-4 py-3">
                  <p className="text-xs font-semibold text-[#1d1d1f]">
                    File asli tetap tersegel sampai semua Tagihan lunas.
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#6e6e73]">
                    Pembayaran dilakukan lewat QRIS per Milestone. File asli terbuka otomatis
                    setelah Milestone final disetujui dan semua Tagihan lunas.
                  </p>
                </div>
              </section>

              {/* Kolom Kanan: Saran Penjaga Scope AI + Perlu tindakanmu */}
              <div className="space-y-5">
                {/* Kartu 1: Saran Penjaga Scope AI (Garis Putus-putus #4ad0be, Flat Chrome) */}
                {isFreelancer && aiFeaturedProject?.aiSuggestion ? (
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
                      Label dan harga dari AI hanya saran; konfirmasi akhir di tangan Freelancer
                      sebelum dikirim ke Klien.
                    </p>

                    <Link
                      href="/prototype/project?variant=B"
                      className="mt-4 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-[#158477] px-4 text-sm font-medium text-white transition-colors hover:bg-[#11786c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                    >
                      Tinjau & konfirmasi
                      <ChevronRight size={16} aria-hidden />
                    </Link>
                  </section>
                ) : (
                  <section
                    aria-labelledby="card-ai-fallback-heading"
                    className="rounded-2xl border border-[#e5e5ea] bg-white p-5"
                  >
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#4ad0be] bg-[#eefaf8] px-2.5 py-1 text-[11px] font-medium text-[#11786c]">
                      <Sparkles size={12} aria-hidden />
                      {isFreelancer ? "Penjaga Scope AI" : "Akses Klien · Tanpa login"}
                    </span>

                    <h2
                      id="card-ai-fallback-heading"
                      className="mt-3 text-base font-semibold leading-snug text-[#1d1d1f]"
                    >
                      {isFreelancer
                        ? "Belum ada saran AI yang menunggu"
                        : "Seluruh persetujuan lewat link /p/{token}"}
                    </h2>

                    <p className="mt-2 text-xs leading-relaxed text-[#6e6e73]">
                      {isFreelancer
                        ? "Saat Klien mengirim Paket Revisi, AI otomatis memberi saran label dan usulan harga untuk kamu konfirmasi."
                        : "Klien tidak melihat saran mentah AI — hanya label final, alasan, dan nominal resmi yang sudah dikonfirmasi Freelancer."}
                    </p>

                    {isFreelancer ? (
                      <button
                        type="button"
                        onClick={() => setModalOpen(true)}
                        className="mt-4 inline-flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#158477] px-4 text-sm font-medium text-white transition-colors hover:bg-[#11786c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                      >
                        <Plus size={16} aria-hidden />
                        Buat proyek baru
                      </button>
                    ) : (
                      <Link
                        href="/prototype/client?variant=B"
                        className="mt-4 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-[#1d1d1f] px-4 text-sm font-medium text-[#f5f5f7] transition-colors hover:bg-[#48484d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                      >
                        Buka halaman Klien
                        <ChevronRight size={16} aria-hidden />
                      </Link>
                    )}
                  </section>
                )}

                {/* Kartu 2: Perlu tindakanmu */}
                <section
                  aria-labelledby="card-action-queue-heading"
                  className="rounded-2xl border border-[#e5e5ea] bg-white p-5"
                >
                  <div>
                    <h2
                      id="card-action-queue-heading"
                      className="text-sm font-semibold text-[#1d1d1f]"
                    >
                      Perlu tindakanmu
                    </h2>
                    <p className="mt-0.5 text-xs text-[#6e6e73] tabular-nums">
                      {actionItems.length} hal perlu ditindaklanjuti
                    </p>
                  </div>

                  {actionItems.length > 0 ? (
                    <div className="mt-3 space-y-1">
                      {actionItems.map((item) => {
                        const Icon = item.icon;
                        const content = (
                          <>
                            <span
                              className={`flex size-9 shrink-0 items-center justify-center rounded-full ${item.iconWrapClass}`}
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

                        return item.href ? (
                          <Link key={item.key} href={item.href} className={rowClass}>
                            {content}
                          </Link>
                        ) : (
                          <button
                            key={item.key}
                            type="button"
                            onClick={item.onClick}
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
              </div>
            </div>
          )}

          {/* TAB 2: PROYEK SAYA */}
          {resolvedTab === "projects" && (
            <>
              {projects.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3">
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
                </div>
              )}

              {visibleProjects.length > 0 ? (
                <div className="grid gap-4 md:grid-cols-2">
                  {visibleProjects.map((project: DashboardProjectSummary) => {
                    const meta = CONTRACT_STATUS_META[project.contractStatus];
                    const progress =
                      project.totalMilestones > 0
                        ? Math.round((project.completedMilestones / project.totalMilestones) * 100)
                        : 0;
                    const hint = isFreelancer
                      ? project.actionHintFreelancer
                      : project.actionHintClient;
                    const needsAttention = isFreelancer
                      ? project.needsFreelancerAction
                      : project.needsClientAction;

                    return (
                      <article
                        key={project.id}
                        className="flex flex-col justify-between rounded-2xl border border-[#e5e5ea] bg-white p-5"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-xs text-[#6e6e73]">
                                {CATEGORY_LABELS[project.category]} ·{" "}
                                {isFreelancer ? project.clientName : `Oleh ${project.freelancerName}`}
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
                            <div className="h-[3px] w-full overflow-hidden rounded-full bg-[#1d1d1f]/15">
                              <div
                                className="h-full rounded-full bg-[#4ad0be]"
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                          </div>

                          <p
                            className={`mt-3 text-xs font-medium ${
                              needsAttention ? "text-[#11786c]" : "text-[#6e6e73]"
                            }`}
                          >
                            {hint}
                          </p>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#f0f0f3] pt-3.5">
                          <Link
                            href={
                              isFreelancer
                                ? "/prototype/project?variant=B"
                                : "/prototype/client?variant=B"
                            }
                            className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-[#1d1d1f] px-4 text-xs font-medium text-[#f5f5f7] transition-colors hover:bg-[#48484d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                          >
                            <ExternalLink size={13} aria-hidden />
                            {isFreelancer ? "Buka proyek" : "Buka link proyek"}
                          </Link>

                          {isFreelancer && (
                            <button
                              type="button"
                              onClick={() => actions.copyClientLink(project.id, project.clientLink)}
                              className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-3.5 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                            >
                              {copiedProjectId === project.id ? (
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
                    {isFreelancer
                      ? "Buat proyek baru langsung untuk Klien WhatsApp atau ajukan Penawaran di Papan Brief."
                      : "Posting Brief pertama untuk menerima Penawaran dari Freelancer terverifikasi."}
                  </p>
                  {projects.length === 0 && (
                    <button
                      type="button"
                      onClick={() => (isFreelancer ? setModalOpen(true) : actions.createSampleBrief())}
                      className="mt-4 inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#158477] px-5 text-sm font-medium text-white hover:bg-[#11786c]"
                    >
                      <Plus size={16} aria-hidden />
                      {isFreelancer ? "Buat proyek pertama" : "Posting Brief"}
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {/* TAB 3: PAPAN BRIEF */}
          {resolvedTab === "briefs" && (
            <section className="space-y-4">
              {briefs.length > 0 ? (
                <div className="space-y-3">
                  {briefs.map((b) => (
                    <article
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#e5e5ea] bg-white p-5"
                    >
                      <div>
                        <p className="text-xs text-[#6e6e73]">
                          {CATEGORY_LABELS[b.category]} · {b.city} · {b.deadlineLabel}
                        </p>
                        <h2 className="mt-1 text-base font-semibold text-[#1d1d1f]">{b.title}</h2>
                        <p className="mt-1 text-xs tabular-nums text-[#6e6e73]">
                          Anggaran {formatRupiah(b.budget)} · {b.offerCount} Penawaran
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          isFreelancer ? setModalOpen(true) : actions.createSampleBrief()
                        }
                        className="inline-flex h-11 cursor-pointer items-center rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                      >
                        {isFreelancer ? "Ajukan Penawaran" : "Lihat Penawaran"}
                      </button>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-[#d2d2d7] bg-white p-8 text-center text-sm text-[#6e6e73]">
                  Belum ada Brief untuk ditampilkan di kondisi kosong.
                </div>
              )}
            </section>
          )}

          {/* TAB 4: PROFIL FREELANCER */}
          {resolvedTab === "profile" && isFreelancer && (
            <section className="space-y-5">
              <form
                onSubmit={handleSaveProfile}
                className="space-y-4 rounded-2xl border border-[#e5e5ea] bg-white p-6"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="va-prof-name"
                      className="block text-xs font-semibold text-[#1d1d1f]"
                    >
                      Nama tampil
                    </label>
                    <input
                      id="va-prof-name"
                      type="text"
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="mt-1.5 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="va-prof-city"
                      className="block text-xs font-semibold text-[#1d1d1f]"
                    >
                      Kota
                    </label>
                    <input
                      id="va-prof-city"
                      type="text"
                      value={profileCity}
                      onChange={(e) => setProfileCity(e.target.value)}
                      className="mt-1.5 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="va-prof-cat"
                    className="block text-xs font-semibold text-[#1d1d1f]"
                  >
                    Kategori utama
                  </label>
                  <select
                    id="va-prof-cat"
                    value={profileCategory}
                    onChange={(e) => setProfileCategory(e.target.value as Category)}
                    className="mt-1.5 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
                  >
                    {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="va-prof-bio"
                    className="block text-xs font-semibold text-[#1d1d1f]"
                  >
                    Ringkasan keahlian
                  </label>
                  <textarea
                    id="va-prof-bio"
                    rows={3}
                    value={profileBio}
                    onChange={(e) => setProfileBio(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] p-3 text-sm text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex h-11 cursor-pointer items-center rounded-lg bg-[#158477] px-5 text-sm font-medium text-white hover:bg-[#11786c]"
                  >
                    Simpan profil
                  </button>
                </div>
              </form>
            </section>
          )}
        </div>
      </main>

      {/* Modal Buat Proyek Baru */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="va-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1d1d1f]/65 p-4 backdrop-blur-xs"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-[#d2d2d7] bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#e5e5ea] pb-3.5">
              <div>
                <h2 id="va-modal-title" className="text-lg font-semibold text-[#1d1d1f]">
                  Buat proyek baru
                </h2>
                <p className="text-xs text-[#6e6e73]">
                  Otomatis menyiapkan draft Kontrak 8 butir & link proyek Klien.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup modal"
                className="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg border border-[#e5e5ea] text-[#1d1d1f] hover:bg-[#f5f5f7]"
              >
                <X size={18} aria-hidden />
              </button>
            </div>

            <form onSubmit={handleSubmitNewProject} className="mt-4 space-y-4">
              <div>
                <label htmlFor="va-proj-name" className="block text-xs font-semibold text-[#1d1d1f]">
                  Nama proyek
                </label>
                <input
                  ref={nameInputRef}
                  id="va-proj-name"
                  type="text"
                  required
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="Contoh: Logo Warung Mbak Sari"
                  className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="va-proj-cat" className="block text-xs font-semibold text-[#1d1d1f]">
                    Kategori
                  </label>
                  <select
                    id="va-proj-cat"
                    value={projectCategory}
                    onChange={(e) => setProjectCategory(e.target.value as Category)}
                    className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f]"
                  >
                    {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="va-proj-price"
                    className="block text-xs font-semibold text-[#1d1d1f]"
                  >
                    Harga disepakati (Rp)
                  </label>
                  <input
                    id="va-proj-price"
                    type="number"
                    min={1}
                    required
                    value={projectPrice}
                    onChange={(e) => setProjectPrice(e.target.value)}
                    className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm tabular-nums text-[#1d1d1f]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="va-client-name"
                    className="block text-xs font-semibold text-[#1d1d1f]"
                  >
                    Nama Klien
                  </label>
                  <input
                    id="va-client-name"
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Sari · Warung Mbak Sari"
                    className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="va-client-wa"
                    className="block text-xs font-semibold text-[#1d1d1f]"
                  >
                    WhatsApp Klien (opsional)
                  </label>
                  <input
                    id="va-client-wa"
                    type="tel"
                    value={clientWhatsapp}
                    onChange={(e) => setClientWhatsapp(e.target.value)}
                    placeholder="081234567890"
                    className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f]"
                  />
                </div>
              </div>

              {formError && (
                <p role="alert" className="text-xs font-medium text-[#b91c1c]">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-2 border-t border-[#e5e5ea] pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="inline-flex h-11 cursor-pointer items-center rounded-lg border border-[#d2d2d7] bg-white px-4 text-sm font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="inline-flex h-11 cursor-pointer items-center rounded-lg bg-[#158477] px-5 text-sm font-medium text-white hover:bg-[#11786c]"
                >
                  Buat proyek
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
