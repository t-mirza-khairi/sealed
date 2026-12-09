"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  PrototypeSwitcher,
  type PrototypeVariantOption,
} from "@/components/prototype/PrototypeSwitcher";
import {
  CLIENT_USER_MOCK,
  type CreateProjectInput,
  type DashboardActions,
  type DashboardBriefSummary,
  type DashboardMode,
  type DashboardProjectSummary,
  type DashboardRole,
  type FreelancerProfile,
  INITIAL_BRIEFS,
  INITIAL_FREELANCER_PROFILE,
  INITIAL_PROJECTS,
} from "./mockDashboardData";
import { VariantA } from "./VariantA";
import { VariantB } from "./VariantB";
import { VariantC } from "./VariantC";

const VARIANTS: PrototypeVariantOption[] = [
  { key: "A", name: "Sidebar Selaras" },
  { key: "B", name: "Ledger & Laci Aksi" },
  { key: "C", name: "Meja Kerja Split" },
];

export function PrototypeDashboardClient() {
  const searchParams = useSearchParams();
  const rawVariant = (searchParams.get("variant") ?? "A").toUpperCase();
  const currentVariant = VARIANTS.some((v) => v.key === rawVariant) ? rawVariant : "A";

  const [role, setRoleState] = useState<DashboardRole>("freelancer");
  const [mode, setModeState] = useState<DashboardMode>("populated");
  const [projects, setProjects] = useState<DashboardProjectSummary[]>(INITIAL_PROJECTS);
  const [briefs, setBriefs] = useState<DashboardBriefSummary[]>(INITIAL_BRIEFS);
  const [profile, setProfile] = useState<FreelancerProfile>(INITIAL_FREELANCER_PROFILE);
  const [copiedProjectId, setCopiedProjectId] = useState<number | null>(null);
  const [lastEvent, setLastEvent] = useState("Dashboard Freelancer dimuat (in-memory)");
  const [nextId, setNextId] = useState(100);

  const visibleProjects =
    mode === "empty"
      ? []
      : role === "client"
      ? projects.filter((p) => p.id === 42 || p.id === 43 || p.id >= 100)
      : projects;

  const visibleBriefs =
    mode === "empty" ? [] : role === "client" ? briefs.slice(0, 1) : briefs;

  const actions: DashboardActions = {
    setRole(nextRole: DashboardRole) {
      setRoleState(nextRole);
      setLastEvent(
        nextRole === "freelancer"
          ? "Beralih ke tampilan akun Freelancer"
          : "Beralih ke tampilan akun Klien (aksi via /p/{token})",
      );
    },

    setMode(nextMode: DashboardMode) {
      setModeState(nextMode);
      setLastEvent(
        nextMode === "empty" ? "Simulasi kondisi kosong" : "Simulasi kondisi terisi",
      );
    },

    createProject(input: CreateProjectInput): string | null {
      const trimmedName = input.name.trim();
      const trimmedClient = input.client_name.trim();
      if (trimmedName.length < 2) {
        return "Nama proyek minimal 2 karakter.";
      }
      if (trimmedClient.length < 2) {
        return "Nama Klien wajib diisi.";
      }
      if (!Number.isFinite(input.price) || input.price < 1) {
        return "Harga Kontrak minimal Rp1.";
      }

      const id = nextId;
      setNextId((n) => n + 1);

      const newProject: DashboardProjectSummary = {
        id,
        name: trimmedName,
        category: input.category,
        clientName: trimmedClient,
        clientWhatsapp: input.client_whatsapp.trim() || null,
        freelancerName: profile.fullName,
        price: Math.floor(input.price),
        contractStatus: "draft",
        activeMilestoneLabel: "Draft Kontrak",
        activeMilestoneStatus: null,
        completedMilestones: 0,
        totalMilestones: 2,
        unpaidAmount: 0,
        paidAmount: 0,
        paidInvoiceCount: 0,
        unpaidInvoiceCount: 0,
        revisionsUsed: 0,
        revisionQuota: 3,
        clientLink: `/p/proyek-${id}-baru`,
        needsFreelancerAction: true,
        needsClientAction: false,
        actionHintFreelancer: "Lengkapi & kirim draft Kontrak",
        actionHintClient: "Kontrak sedang disiapkan Freelancer",
        updatedAtLabel: "Baru saja",
        aiSuggestion: null,
      };

      setModeState("populated");
      setProjects((prev) => [newProject, ...prev]);
      setLastEvent(`Proyek "${trimmedName}" dibuat (stub POST /api/projects)`);
      return null;
    },

    copyClientLink(projectId: number, clientLink: string) {
      if (typeof navigator !== "undefined" && navigator.clipboard && typeof window !== "undefined") {
        navigator.clipboard.writeText(`${window.location.origin}${clientLink}`).catch(() => {});
      }
      setCopiedProjectId(projectId);
      setLastEvent(`Link Klien ${clientLink} disalin`);
      window.setTimeout(() => {
        setCopiedProjectId((cur) => (cur === projectId ? null : cur));
      }, 1800);
    },

    updateProfile(patch: Partial<FreelancerProfile>) {
      setProfile((prev) => ({ ...prev, ...patch }));
      setLastEvent("Profil Freelancer diperbarui (in-memory)");
    },

    createSampleBrief() {
      const id = nextId;
      setNextId((n) => n + 1);
      const newBrief: DashboardBriefSummary = {
        id,
        title: "Desain Kemasan Kopi Tubruk 250g",
        category: "graphic_design",
        city: "Yogyakarta",
        budget: 1200000,
        deadlineLabel: "6 hari kerja",
        offerCount: 0,
        clientName: CLIENT_USER_MOCK.fullName,
        status: "open",
      };
      setModeState("populated");
      setBriefs((prev) => [newBrief, ...prev]);
      setLastEvent("Brief contoh ditambahkan (in-memory)");
    },
  };

  const sharedProps = {
    role,
    mode,
    profile,
    clientUser: CLIENT_USER_MOCK,
    projects: visibleProjects,
    briefs: visibleBriefs,
    copiedProjectId,
    lastEvent,
    actions,
  };

  return (
    <>
      {currentVariant === "A" && <VariantA {...sharedProps} />}
      {currentVariant === "B" && <VariantB {...sharedProps} />}
      {currentVariant === "C" && <VariantC {...sharedProps} />}

      <PrototypeSwitcher
        variants={VARIANTS}
        current={currentVariant}
        stateSummary={`role:${role} · proyek:${visibleProjects.length}`}
      />
    </>
  );
}
