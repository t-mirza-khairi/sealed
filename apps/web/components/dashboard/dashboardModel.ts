import type {
  ActionQueueItem,
  Category,
  ContractScope,
  ContractStatus,
  CreateProjectField,
  CreateProjectFormInput,
  CreateProjectPayload,
  DashboardMetrics,
  DashboardPaidPayment,
  DashboardProjectItem,
  DashboardStatusFilter,
  MilestoneStatus,
  NavTab,
  ProjectApiResponse,
  Role,
} from "./types.ts";
import { categoryLabel, type CategoryView } from "../category/categoryModel.ts";
import {
  getBillingStageTone,
  type BillingStageTone,
  type BillingToneState,
} from "../stageAccent.ts";

export const CONTRACT_STATUS_META: Record<
  ContractStatus,
  { label: string; toneClass: string }
> = {
  draft: {
    label: "Draft Kontrak",
    toneClass: "border-[#d2d2d7] bg-[#f5f5f7] text-[#48484d]",
  },
  sent: {
    label: "Menunggu Klien",
    toneClass: "border-pending-amber-border bg-pending-amber-bg text-pending-amber-text",
  },
  approved: {
    label: "Kontrak Terkunci",
    toneClass: "border-[#27500a]/25 bg-[#eef6e7] text-[#27500a]",
  },
};

export const SCOPE_LABELS: Array<{ key: keyof ContractScope; label: string }> = [
  { key: "deliverable", label: "1. Hasil akhir" },
  { key: "initial_concepts", label: "2. Konsep awal" },
  { key: "format", label: "3. Format file" },
  { key: "revision_quota", label: "4. Kuota Putaran" },
  { key: "milestones_payment", label: "5. Pembagian Milestone" },
  { key: "deadline", label: "6. Tenggat pengerjaan" },
  { key: "exclusions", label: "7. Tidak termasuk" },
  { key: "usage_rights", label: "8. Hak pakai" },
];

export const DASHBOARD_COPY = {
  // Profil hanya tampil untuk Freelancer; entri client ada agar tabel lengkap.
  tabs: {
    overview: {
      freelancer: {
        heading: "Ringkasan",
        subtitle: "Pantau Kontrak, Milestone, kuota Putaran, dan status Tagihan proyekmu.",
        navLabel: "Ringkasan",
        mobileLabel: "Ringkasan",
      },
      client: {
        heading: "Ringkasan",
        subtitle:
          "Pantau Kontrak, Milestone, dan status Tagihan QRIS seluruh proyekmu lewat link /p/{token}.",
        navLabel: "Ringkasan",
        mobileLabel: "Ringkasan",
      },
    },
    projects: {
      freelancer: {
        heading: "Proyek Saya",
        subtitle: "Kelola Kontrak, link Klien, Milestone, dan Tagihan proyekmu di satu tempat.",
        navLabel: "Proyek Saya",
        mobileLabel: "Proyek",
      },
      client: {
        heading: "Proyek Klien",
        subtitle:
          "Seluruh aksi persetujuan Kontrak dan Milestone berlangsung lewat link proyek /p/{token}.",
        navLabel: "Proyek Saya",
        mobileLabel: "Proyek",
      },
    },
    briefs: {
      freelancer: {
        heading: "Papan Brief Terbuka",
        subtitle: "Ajukan Penawaran harga, durasi, dan kuota Putaran pada Brief yang cocok.",
        navLabel: "Papan Brief",
        mobileLabel: "Brief",
      },
      client: {
        heading: "Brief yang Kamu Posting",
        subtitle: "Brief otomatis tertutup begitu kamu memilih satu Penawaran Freelancer.",
        navLabel: "Brief Saya",
        mobileLabel: "Brief",
      },
    },
    profile: {
      freelancer: {
        heading: "Profil Freelancer",
        subtitle: "Informasi akun Freelancer yang terdaftar di sesi Sealed saat ini.",
        navLabel: "Profil Freelancer",
        mobileLabel: "Profil",
      },
      client: {
        heading: "Profil Freelancer",
        subtitle: "Informasi akun Freelancer yang terdaftar di sesi Sealed saat ini.",
        navLabel: "Profil Freelancer",
        mobileLabel: "Profil",
      },
    },
  } satisfies Record<NavTab, Record<Role, { heading: string; subtitle: string; navLabel: string; mobileLabel: string }>>,
  billingHeading: "Pelunasan Tagihan",
  billingSubLabel: "Dari Tagihan yang sudah terbit",
  statusHeading: "Status Proyek & Putaran",
  statusSubLabel: "Ringkasan fase Kontrak & kuota Putaran",
  revisionFootnote: "Kuota Putaran dihitung per proyek.",
  activeProjectsHeading: "Daftar Proyek Aktif",
  activeProjectsFreelancerSub:
    "Buka proyek untuk kelola Kontrak, Milestone, atau salin link Klien.",
  activeProjectsClientSub:
    "Buka link /p/{token} untuk meninjau Kontrak, Milestone, dan Tagihan QRIS.",
  sealedFilesNoteTitle: "File asli tetap tersegel sampai semua Tagihan lunas.",
  sealedFilesNoteBody:
    "Pembayaran dilakukan lewat QRIS per Milestone. File asli terbuka otomatis setelah Milestone final disetujui dan semua Tagihan\u00a0lunas.",
  aiSignalDisclaimer:
    "Label dan harga dari AI hanya saran; konfirmasi akhir di tangan Freelancer sebelum dikirim ke Klien.",
  actionQueueHeading: "Perlu tindakanmu",
  projectsErrorTitle: "Gagal memuat daftar Proyek.",
  projectsErrorBody: "Pastikan layanan API berjalan, lalu muat ulang.",
  projectsErrorRetry: "Muat ulang",
} as const;

export const STATUS_FILTER_OPTIONS: ReadonlyArray<{
  id: DashboardStatusFilter;
  label: string;
}> = [
  { id: "all", label: "Semua" },
  { id: "action", label: "Perlu aksi" },
  { id: "waiting", label: "Menunggu" },
  { id: "done", label: "Selesai" },
];

export const MAX_PROJECT_PRICE = 1_000_000_000_000;

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatPercentId(value: number): string {
  return `${new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: value % 1 === 0 ? 0 : 1,
    maximumFractionDigits: 1,
  }).format(value)}%`;
}

export function getInitials(nameOrEmail: string): string {
  const clean = nameOrEmail.trim();
  if (!clean) return "SL";
  const local = clean.includes("@") ? clean.split("@")[0] : clean;
  const parts = local.split(/[\s._-]+/).filter(Boolean);
  if (parts.length === 0) return "SL";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function extractApiErrorMessage(body: unknown, fallback: string): string {
  if (body && typeof body === "object") {
    const rec = body as Record<string, unknown>;
    if (typeof rec.message === "string" && rec.message.trim().length > 0) {
      return rec.message.trim();
    }
  }
  return fallback;
}

export function validateCreateProjectInput(
  input: CreateProjectFormInput,
):
  | { ok: true; payload: CreateProjectPayload }
  | {
      ok: false;
      fieldErrors: Partial<Record<CreateProjectField, string>>;
      message: string;
    } {
  const fieldErrors: Partial<Record<CreateProjectField, string>> = {};
  const name = input.name.trim();
  const clientName = input.client_name.trim();
  const clientWhatsappRaw = input.client_whatsapp.trim();
  const price = Number(input.price);

  if (name.length === 0) {
    fieldErrors.name = "Nama proyek wajib diisi.";
  } else if ([...name].length > 200) {
    fieldErrors.name = "Nama proyek maksimal 200 karakter.";
  }

  // Keabsahan slug diputuskan API.
  if (input.category.trim().length === 0) {
    fieldErrors.category = "Pilih Kategori.";
  }

  if (clientName.length === 0) {
    fieldErrors.client_name = "Nama Klien wajib diisi.";
  } else if ([...clientName].length > 200) {
    fieldErrors.client_name = "Nama Klien maksimal 200 karakter.";
  }

  if (clientWhatsappRaw.length > 0 && [...clientWhatsappRaw].length > 30) {
    fieldErrors.client_whatsapp = "No. WhatsApp terlalu panjang.";
  }

  if (!Number.isInteger(price) || price < 1) {
    fieldErrors.price = "Harga harus lebih dari Rp0.";
  } else if (price > MAX_PROJECT_PRICE) {
    fieldErrors.price = "Harga Kontrak melebihi batas maksimum.";
  }

  const firstMessage = Object.values(fieldErrors)[0];
  if (firstMessage) {
    return { ok: false, fieldErrors, message: firstMessage };
  }

  return {
    ok: true,
    payload: {
      name,
      category: input.category,
      client_name: clientName,
      client_whatsapp: clientWhatsappRaw.length > 0 ? clientWhatsappRaw : null,
      price,
    },
  };
}

export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export type CreateProjectResult =
  | { kind: "ok"; project: ProjectApiResponse }
  | { kind: "unauthenticated" }
  | { kind: "error"; status: number; message: string };

const CREATE_PROJECT_FALLBACK_ERROR = "Gagal, coba lagi.";

export async function createProject(
  payload: CreateProjectPayload,
  fetchFn: FetchLike = fetch,
): Promise<CreateProjectResult> {
  try {
    const res = await fetchFn("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.status === 401) {
      return { kind: "unauthenticated" };
    }
    const body = await res.json().catch(() => null);
    if (!res.ok || !body || typeof (body as { id?: unknown }).id !== "number") {
      return {
        kind: "error",
        status: res.status,
        message: extractApiErrorMessage(body, CREATE_PROJECT_FALLBACK_ERROR),
      };
    }
    return { kind: "ok", project: body as ProjectApiResponse };
  } catch {
    return { kind: "error", status: 0, message: CREATE_PROJECT_FALLBACK_ERROR };
  }
}

const ACTION_COPY = {
  draftContract: "Lengkapi & kirim draft Kontrak",
  clientApproveContract: "Tinjau & setujui 8 butir Kontrak",
  clientApproveMilestone: (msTitle: string) => `Tinjau & setujui Milestone ${msTitle}`,
  clientPayInvoice: (amount: number) => `Lunasi Tagihan ${formatRupiah(amount)} via QRIS`,
} as const;

export function normalizeProjectToItem(
  raw: ProjectApiResponse,
): DashboardProjectItem {
  const milestones = raw.milestones ?? [];
  const totalMilestones =
    milestones.length > 0
      ? milestones.length
      : Math.max(raw.contract.milestones.length, 1);
  const completedMilestones = milestones.filter(
    (m) => m.status === "approved",
  ).length;

  let paidAmount = 0;
  let unpaidAmount = 0;
  let paidInvoiceCount = 0;
  let unpaidInvoiceCount = 0;
  const paidPayments: DashboardPaidPayment[] = [];
  const fallbackPaidAt = raw.updated_at ?? raw.contract.approved_at ?? null;

  for (const ms of milestones) {
    const coveredInvoiceIds = new Set<number>();

    for (const pay of ms.payments ?? []) {
      if (
        pay.status === "paid" &&
        typeof pay.paid_at === "string" &&
        pay.paid_at.trim().length > 0 &&
        Number.isFinite(pay.amount) &&
        pay.amount > 0
      ) {
        paidPayments.push({
          id: pay.id,
          amount: pay.amount,
          paidAt: pay.paid_at,
          milestoneTitle: ms.title,
          projectName: raw.name,
        });
        for (const invId of pay.invoice_ids ?? []) {
          coveredInvoiceIds.add(invId);
        }
      }
    }

    for (const inv of ms.invoices ?? []) {
      if (inv.status === "paid") {
        paidAmount += inv.amount;
        paidInvoiceCount += 1;
        if (!coveredInvoiceIds.has(inv.id) && fallbackPaidAt && inv.amount > 0) {
          paidPayments.push({
            id: -inv.id,
            amount: inv.amount,
            paidAt: fallbackPaidAt,
            milestoneTitle: ms.title,
            projectName: raw.name,
          });
        }
      } else {
        unpaidAmount += inv.amount;
        unpaidInvoiceCount += 1;
      }
    }
  }

  const allMilestonesApproved =
    milestones.length > 0 && completedMilestones === milestones.length;
  const isUnlocked =
    raw.contract.status === "approved" &&
    allMilestonesApproved &&
    unpaidAmount === 0;

  let activeMilestoneIndex = milestones.findIndex((m) => m.status !== "approved");
  if (activeMilestoneIndex === -1 && milestones.length > 0) {
    activeMilestoneIndex = milestones.length - 1;
  }
  const activeMs =
    activeMilestoneIndex >= 0 ? milestones[activeMilestoneIndex] : null;
  const activeMilestoneStatus: MilestoneStatus | null = activeMs
    ? activeMs.status
    : raw.contract.status === "approved" && raw.contract.milestones.length > 0
    ? "in_progress"
    : null;

  let activeMilestoneLabel: string;
  if (raw.contract.status === "draft") {
    activeMilestoneLabel = "Draft Kontrak";
  } else if (raw.contract.status === "sent") {
    activeMilestoneLabel = "Menunggu Kontrak";
  } else if (isUnlocked) {
    activeMilestoneLabel = `${totalMilestones}/${totalMilestones} · Selesai`;
  } else if (activeMs) {
    activeMilestoneLabel = `${activeMilestoneIndex + 1}/${totalMilestones} · ${activeMs.title}`;
  } else {
    const firstPlan = raw.contract.milestones[0]?.title ?? "Konsep";
    activeMilestoneLabel = `1/${totalMilestones} · ${firstPlan}`;
  }

  const aiSuggestion =
    raw.ai_suggestion && raw.ai_suggestion.out_of_scope_count > 0
      ? {
          revisionRoundNumber: raw.ai_suggestion.revision_round_number,
          outOfScopeCount: raw.ai_suggestion.out_of_scope_count,
          summary: raw.ai_suggestion.summary,
          suggestedPrice: raw.ai_suggestion.suggested_price,
        }
      : null;

  let needsFreelancerAction = false;
  let needsClientAction = false;
  let actionHintFreelancer = "";
  let actionHintClient = "";

  if (raw.contract.status === "draft") {
    needsFreelancerAction = true;
    needsClientAction = false;
    actionHintFreelancer = ACTION_COPY.draftContract;
    actionHintClient = "Kontrak sedang disiapkan Freelancer";
  } else if (raw.contract.status === "sent") {
    needsFreelancerAction = false;
    needsClientAction = true;
    actionHintFreelancer = "Menunggu Klien setujui Kontrak";
    actionHintClient = ACTION_COPY.clientApproveContract;
  } else if (isUnlocked) {
    needsFreelancerAction = false;
    needsClientAction = false;
    actionHintFreelancer = "Selesai · File asli terbuka";
    actionHintClient = "Lunas · File asli terbuka";
  } else if (aiSuggestion) {
    needsFreelancerAction = true;
    needsClientAction = unpaidAmount > 0;
    actionHintFreelancer = `Konfirmasi saran AI (Paket Revisi #${aiSuggestion.revisionRoundNumber})`;
    actionHintClient =
      unpaidAmount > 0
        ? `Tagihan ${formatRupiah(unpaidAmount)} belum lunas`
        : "Freelancer sedang meninjau Paket Revisi";
  } else if (activeMs?.status === "submitted") {
    needsFreelancerAction = false;
    needsClientAction = true;
    actionHintFreelancer = `Menunggu tinjauan Klien (${activeMs.title})`;
    actionHintClient = ACTION_COPY.clientApproveMilestone(activeMs.title);
  } else if (allMilestonesApproved && unpaidAmount > 0) {
    needsFreelancerAction = false;
    needsClientAction = true;
    actionHintFreelancer = `Menunggu pelunasan ${formatRupiah(unpaidAmount)}`;
    actionHintClient = ACTION_COPY.clientPayInvoice(unpaidAmount);
  } else {
    const msName =
      activeMs?.title ?? raw.contract.milestones[0]?.title ?? "Konsep";
    needsFreelancerAction = true;
    needsClientAction = unpaidAmount > 0;
    actionHintFreelancer = `Unggah & kirim hasil ${msName}`;
    actionHintClient =
      unpaidAmount > 0
        ? `Tagihan ${formatRupiah(unpaidAmount)} belum lunas`
        : `Freelancer sedang mengerjakan ${msName}`;
  }

  return {
    id: raw.id,
    name: raw.name,
    category: raw.category,
    clientName: raw.client_name,
    clientWhatsapp: raw.client_whatsapp,
    freelancerName: raw.freelancer_name?.trim() || "Freelancer",
    price: raw.contract.price,
    contractStatus: raw.contract.status,
    activeMilestoneLabel,
    activeMilestoneStatus,
    completedMilestones,
    totalMilestones,
    unpaidAmount,
    paidAmount,
    paidInvoiceCount,
    unpaidInvoiceCount,
    paidPayments,
    revisionsUsed: Math.max(
      0,
      raw.revisions_used ??
        (typeof raw.remaining_revision_quota === "number"
          ? raw.contract.revision_quota - raw.remaining_revision_quota
          : 0),
    ),
    revisionQuota: Math.max(0, raw.contract.revision_quota),
    clientLink: raw.client_link ?? "",
    isUnlocked,
    needsFreelancerAction,
    needsClientAction,
    actionHintFreelancer,
    actionHintClient,
    aiSuggestion,
    rawDetail: raw,
  };
}

export function summarizeDashboard(
  projects: DashboardProjectItem[],
): DashboardMetrics {
  const projectCount = projects.length;
  const totalContractValue = projects.reduce((sum, p) => sum + p.price, 0);
  const paidTotal = projects.reduce((sum, p) => sum + p.paidAmount, 0);
  const unpaidTotal = projects.reduce((sum, p) => sum + p.unpaidAmount, 0);
  const issuedInvoiceTotal = paidTotal + unpaidTotal;
  const paidPercent =
    issuedInvoiceTotal > 0
      ? Math.round((paidTotal / issuedInvoiceTotal) * 1000) / 10
      : 0;
  const paidInvoicesCount = projects.reduce(
    (sum, p) => sum + p.paidInvoiceCount,
    0,
  );
  const unlockedCount = projects.filter((p) => p.isUnlocked).length;
  const draftCount = projects.filter((p) => p.contractStatus === "draft").length;
  const sentCount = projects.filter((p) => p.contractStatus === "sent").length;
  const inProgressCount = projects.filter(
    (p) => p.contractStatus === "approved" && !p.isUnlocked,
  ).length;
  const usedRevisions = projects.reduce((sum, p) => sum + p.revisionsUsed, 0);
  const totalRevisionQuota = projects.reduce(
    (sum, p) => sum + p.revisionQuota,
    0,
  );
  const revisionPercent =
    totalRevisionQuota > 0
      ? Math.round((usedRevisions / totalRevisionQuota) * 100)
      : 0;

  return {
    projectCount,
    totalContractValue,
    paidTotal,
    unpaidTotal,
    issuedInvoiceTotal,
    paidPercent,
    paidInvoicesCount,
    unlockedCount,
    draftCount,
    sentCount,
    inProgressCount,
    usedRevisions,
    totalRevisionQuota,
    revisionPercent,
  };
}

export function deriveOverviewBillingSummary(metrics: DashboardMetrics): {
  state: BillingToneState;
  tone: BillingStageTone;
  clampedPercent: number;
} {
  const state: BillingToneState =
    metrics.issuedInvoiceTotal === 0
      ? "none"
      : metrics.unpaidTotal === 0
      ? "paid"
      : "unpaid";
  return {
    state,
    tone: getBillingStageTone(state),
    clampedPercent: Math.min(100, Math.max(0, metrics.paidPercent)),
  };
}

export function pickFeaturedAiSuggestion(
  projects: DashboardProjectItem[],
  role: Role,
): DashboardProjectItem | null {
  if (role !== "freelancer") return null;
  return projects.find((p) => p.aiSuggestion && p.aiSuggestion.outOfScopeCount > 0) ?? null;
}

export type ActionQueueTarget =
  | { kind: "link"; href: string }
  | { kind: "none" };

const DASHBOARD_TAB_ROUTES: Record<NavTab, string> = {
  overview: "/dashboard",
  projects: "/projects",
  briefs: "/briefs",
  profile: "/profile",
};

const VALID_STATUS_FILTERS = new Set<DashboardStatusFilter>(["all", "action", "waiting", "done"]);

export function dashboardRouteHref(tab: NavTab): string {
  return DASHBOARD_TAB_ROUTES[tab];
}

export function resolveDashboardTabFromPathname(pathname: string): NavTab {
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean === "/projects") return "projects";
  if (clean === "/briefs") return "briefs";
  if (clean === "/profile") return "profile";
  return "overview";
}

export function parsePositivePageParam(raw?: string | null): number {
  return /^[1-9]\d{0,5}$/.test(raw ?? "") ? Number(raw) : 1;
}

export function resolveLegacyDashboardRedirect(searchParams: {
  tab?: string;
  page?: string;
}): string | null {
  const { tab, page } = searchParams;
  if (!tab) return null;
  if (tab === "projects") return "/projects";
  if (tab === "briefs") {
    const validPage = parsePositivePageParam(page);
    return validPage > 1 ? `/briefs?page=${validPage}` : "/briefs";
  }
  if (tab === "profile") return "/profile";
  return "/dashboard";
}

export function buildProjectsRouteHref(
  basePath: "/dashboard" | "/projects",
  opts: { filter: DashboardStatusFilter; query: string },
): string {
  const params = new URLSearchParams();
  if (opts.filter !== "all") params.set("status", opts.filter);
  const q = opts.query.trim();
  if (q) params.set("q", q);
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function parseProjectFilterParams(params: {
  status?: string | null;
  q?: string | null;
}): { filter: DashboardStatusFilter; query: string } {
  const status = params.status ?? "";
  const filter = VALID_STATUS_FILTERS.has(status as DashboardStatusFilter)
    ? (status as DashboardStatusFilter)
    : "all";
  return { filter, query: params.q ?? "" };
}

/** Pastikan aksi Klien hanya menuju /p/{token} yang terisi agar tidak ada tombol mati (ADR-0004). */
export function resolveActionQueueTarget(
  item: ActionQueueItem,
  role: Role,
): ActionQueueTarget {
  if (item.kind === "open_briefs") {
    return { kind: "link", href: "/briefs" };
  }
  if (role === "freelancer") {
    return typeof item.projectId === "number"
      ? { kind: "link", href: `/projects/${item.projectId}` }
      : { kind: "none" };
  }
  return item.clientLink ? { kind: "link", href: item.clientLink } : { kind: "none" };
}

export function filterDashboardProjects(
  projects: DashboardProjectItem[],
  opts: { filter: DashboardStatusFilter; query: string; role: Role; categories?: CategoryView[] },
): DashboardProjectItem[] {
  const trimmed = opts.query.trim().toLowerCase();
  const isFreelancer = opts.role === "freelancer";

  return projects.filter((p) => {
    const matchesQuery =
      !trimmed ||
      p.name.toLowerCase().includes(trimmed) ||
      p.clientName.toLowerCase().includes(trimmed) ||
      p.freelancerName.toLowerCase().includes(trimmed) ||
      categoryLabel(opts.categories ?? [], p.category).toLowerCase().includes(trimmed);
    if (!matchesQuery) return false;

    const needsAction = isFreelancer
      ? p.needsFreelancerAction
      : p.needsClientAction;

    if (opts.filter === "all") return true;
    if (opts.filter === "action") return needsAction;
    if (opts.filter === "waiting") return !needsAction && !p.isUnlocked;
    return p.isUnlocked;
  });
}

export type RevisionQuotaStatus = "none" | "ok" | "low" | "exhausted";

export function classifyRevisionQuota(
  used: number,
  quota: number,
  isUnlocked = false,
): { status: RevisionQuotaStatus; remaining: number; label: string | null } {
  if (quota <= 0) {
    return { status: "none", remaining: 0, label: null };
  }
  const remaining = Math.max(0, quota - Math.max(0, used));
  if (isUnlocked) {
    return { status: "ok", remaining, label: null };
  }
  if (remaining === 0) {
    return { status: "exhausted", remaining: 0, label: "Putaran habis" };
  }
  if (remaining === 1) {
    return { status: "low", remaining: 1, label: "Putaran hampir habis (sisa 1)" };
  }
  return { status: "ok", remaining, label: null };
}

export type ProjectCardView = {
  primaryHref: string;
  primaryLabel: string;
  canCopyClientLink: boolean;
  counterpart: string;
  hint: string;
  hintTone: "ai" | "attention" | "muted";
  revisionLabel: string | null;
  unpaidLabel: string | null;
  progress: number;
};

/** Aturan tampilan kartu Proyek per Peran; Klien membuka client_link (ADR-0004). */
export function deriveProjectCardView(
  project: DashboardProjectItem,
  role: Role,
): ProjectCardView {
  const isFreelancer = role === "freelancer";
  const needsAttention = isFreelancer
    ? project.needsFreelancerAction
    : project.needsClientAction;
  return {
    primaryHref: isFreelancer ? `/projects/${project.id}` : project.clientLink,
    primaryLabel: isFreelancer ? "Buka proyek" : "Buka link proyek",
    canCopyClientLink: isFreelancer && Boolean(project.clientLink),
    counterpart: isFreelancer ? project.clientName : `Oleh ${project.freelancerName}`,
    hint: isFreelancer ? project.actionHintFreelancer : project.actionHintClient,
    hintTone:
      isFreelancer && project.aiSuggestion ? "ai" : needsAttention ? "attention" : "muted",
    revisionLabel: classifyRevisionQuota(
      project.revisionsUsed,
      project.revisionQuota,
      project.isUnlocked,
    ).label,
    unpaidLabel:
      project.unpaidAmount > 0
        ? `Tagihan belum lunas · ${formatRupiah(project.unpaidAmount)}`
        : null,
    progress:
      project.totalMilestones > 0
        ? Math.round((project.completedMilestones / project.totalMilestones) * 100)
        : 0,
  };
}

function stripMilestoneIndex(label: string): string {
  return label.replace(/^\d+\/\d+\s*·\s*/, "");
}

function appendProjectActions(
  items: ActionQueueItem[],
  p: DashboardProjectItem,
  role: Role,
): void {
  if (p.isUnlocked) return;

  if (role === "freelancer") {
    if (p.aiSuggestion) {
      items.push({
        key: `ai-${p.id}`,
        kind: "ai_suggestion",
        projectId: p.id,
        title: p.name,
        description: `Konfirmasi saran AI di Paket Revisi #${p.aiSuggestion.revisionRoundNumber}`,
      });
    }
    if (p.contractStatus === "draft") {
      items.push({
        key: `draft-${p.id}`,
        kind: "draft_contract",
        projectId: p.id,
        title: p.name,
        description: ACTION_COPY.draftContract,
      });
    } else if (
      p.contractStatus === "approved" &&
      p.activeMilestoneStatus === "in_progress"
    ) {
      items.push({
        key: `ms-${p.id}`,
        kind: "submit_milestone",
        projectId: p.id,
        title: p.name,
        description: `Unggah & kirim hasil Milestone ${stripMilestoneIndex(p.activeMilestoneLabel)}`,
      });
    }
    return;
  }

  // Peran Klien: hanya menampilkan aksi Klien lewat /p/{token}, tanpa label AI mentah
  if (p.contractStatus === "sent") {
    items.push({
      key: `client-contract-${p.id}`,
      kind: "client_approve_contract",
      projectId: p.id,
      clientLink: p.clientLink,
      title: p.name,
      description: ACTION_COPY.clientApproveContract,
    });
  } else if (p.contractStatus === "approved" && p.activeMilestoneStatus === "submitted") {
    items.push({
      key: `client-ms-${p.id}`,
      kind: "client_approve_milestone",
      projectId: p.id,
      clientLink: p.clientLink,
      title: p.name,
      description: ACTION_COPY.clientApproveMilestone(stripMilestoneIndex(p.activeMilestoneLabel)),
    });
  }
  if (p.unpaidAmount > 0) {
    items.push({
      key: `client-invoice-${p.id}`,
      kind: "client_pay_invoice",
      projectId: p.id,
      clientLink: p.clientLink,
      title: p.name,
      description: ACTION_COPY.clientPayInvoice(p.unpaidAmount),
    });
  }
}

export function deriveActionQueue(
  projects: DashboardProjectItem[],
  briefTotal: number,
  role: Role,
): ActionQueueItem[] {
  const items: ActionQueueItem[] = [];
  for (const p of projects) {
    appendProjectActions(items, p, role);
  }

  if (briefTotal > 0) {
    items.push(
      role === "freelancer"
        ? {
            key: "open-briefs",
            kind: "open_briefs",
            title: "Papan Brief Terbuka",
            description: `${briefTotal} Brief siap menerima Penawaran`,
          }
        : {
            key: "client-briefs",
            kind: "open_briefs",
            title: "Brief Saya",
            description: `${briefTotal} Brief menunggu pilihan Penawaran`,
          },
    );
  }

  return items;
}
