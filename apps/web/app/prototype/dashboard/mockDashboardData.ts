// PROTOTYPE ONLY — data & stub in-memory untuk mengeksplorasi tampilan halaman /dashboard.

import {
  CATEGORY_LABELS,
  CONTRACT_STATUS_META,
  type Category,
  type ContractStatus,
  type MilestoneStatus,
  formatRupiah,
} from "../project/mockProjectData";

export { CATEGORY_LABELS, CONTRACT_STATUS_META, formatRupiah };
export type { Category, ContractStatus, MilestoneStatus };

export type DashboardRole = "freelancer" | "client";
export type DashboardMode = "populated" | "empty";

export type FreelancerProfile = {
  fullName: string;
  email: string;
  city: string;
  primaryCategory: Category;
  bio: string;
  portfolioLinks: string[];
};

export type AiSuggestionSummary = {
  revisionRoundNumber: number;
  outOfScopeCount: number;
  summary: string;
  suggestedPrice: number;
};

export type DashboardProjectSummary = {
  id: number;
  name: string;
  category: Category;
  clientName: string;
  clientWhatsapp: string | null;
  freelancerName: string;
  price: number;
  contractStatus: ContractStatus;
  activeMilestoneLabel: string;
  activeMilestoneStatus: MilestoneStatus | null;
  completedMilestones: number;
  totalMilestones: number;
  unpaidAmount: number;
  paidAmount: number;
  paidInvoiceCount: number;
  unpaidInvoiceCount: number;
  revisionsUsed: number;
  revisionQuota: number;
  clientLink: string;
  needsFreelancerAction: boolean;
  needsClientAction: boolean;
  actionHintFreelancer: string;
  actionHintClient: string;
  updatedAtLabel: string;
  aiSuggestion?: AiSuggestionSummary | null;
};

export type DashboardBriefSummary = {
  id: number;
  title: string;
  category: Category;
  city: string;
  budget: number;
  deadlineLabel: string;
  offerCount: number;
  clientName: string;
  status: "open" | "closed";
};

export type CreateProjectInput = {
  name: string;
  category: Category;
  client_name: string;
  client_whatsapp: string;
  price: number;
};

export type DashboardActions = {
  setRole: (role: DashboardRole) => void;
  setMode: (mode: DashboardMode) => void;
  createProject: (input: CreateProjectInput) => string | null;
  copyClientLink: (projectId: number, clientLink: string) => void;
  updateProfile: (patch: Partial<FreelancerProfile>) => void;
  createSampleBrief: () => void;
};

export type DashboardVariantProps = {
  role: DashboardRole;
  mode: DashboardMode;
  profile: FreelancerProfile;
  clientUser: { fullName: string; email: string };
  projects: DashboardProjectSummary[];
  briefs: DashboardBriefSummary[];
  copiedProjectId: number | null;
  lastEvent: string;
  actions: DashboardActions;
};

export const INITIAL_FREELANCER_PROFILE: FreelancerProfile = {
  fullName: "Raka Pratama",
  email: "raka@studio.id",
  city: "Bandung",
  primaryCategory: "graphic_design",
  bio: "Desainer identitas visual untuk UMKM kuliner dan produk lokal dengan fokus Kontrak yang jelas.",
  portfolioLinks: [
    "behance.net/rakapratama-logo",
    "dribbble.com/rakapratama",
  ],
};

export const CLIENT_USER_MOCK = {
  fullName: "Rina Sari",
  email: "rina@kopisenja.id",
};

export const INITIAL_PROJECTS: DashboardProjectSummary[] = [
  {
    id: 42,
    name: "Logo Kopi Senja",
    category: "graphic_design",
    clientName: "Rina · Kopi Senja",
    clientWhatsapp: "081234567890",
    freelancerName: "Raka Pratama",
    price: 1500000,
    contractStatus: "approved",
    activeMilestoneLabel: "2/2 · Final",
    activeMilestoneStatus: "in_progress",
    completedMilestones: 1,
    totalMilestones: 2,
    unpaidAmount: 900000,
    paidAmount: 600000,
    paidInvoiceCount: 1,
    unpaidInvoiceCount: 1,
    revisionsUsed: 1,
    revisionQuota: 3,
    clientLink: "/p/demo-kopi-senja-9f2a",
    needsFreelancerAction: true,
    needsClientAction: true,
    actionHintFreelancer: "Konfirmasi saran AI (Paket Revisi #1)",
    actionHintClient: "Tagihan Final Rp900.000 belum lunas",
    updatedAtLabel: "Hari ini, 10:15",
    aiSuggestion: {
      revisionRoundNumber: 1,
      outOfScopeCount: 1,
      summary: 'Permintaan "sekalian desain stiker" ditandai Di luar scope',
      suggestedPrice: 150000,
    },
  },
  {
    id: 43,
    name: "Ilustrasi Maskot Bakmi Jaya",
    category: "illustration",
    clientName: "Budi · Bakmi Jaya",
    clientWhatsapp: "081398765432",
    freelancerName: "Raka Pratama",
    price: 2200000,
    contractStatus: "sent",
    activeMilestoneLabel: "Menunggu Kontrak",
    activeMilestoneStatus: null,
    completedMilestones: 0,
    totalMilestones: 2,
    unpaidAmount: 0,
    paidAmount: 0,
    paidInvoiceCount: 0,
    unpaidInvoiceCount: 0,
    revisionsUsed: 0,
    revisionQuota: 3,
    clientLink: "/p/demo-bakmi-jaya-3c1b",
    needsFreelancerAction: false,
    needsClientAction: true,
    actionHintFreelancer: "Menunggu Klien setujui Kontrak",
    actionHintClient: "Tinjau & setujui 8 butir Kontrak",
    updatedAtLabel: "Kemarin",
    aiSuggestion: null,
  },
  {
    id: 44,
    name: "Edit Foto Katalog Batik Sekar",
    category: "product_photo_editing",
    clientName: "Dina · Batik Sekar",
    clientWhatsapp: null,
    freelancerName: "Raka Pratama",
    price: 850000,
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
    revisionQuota: 2,
    clientLink: "/p/demo-batik-sekar-7d4e",
    needsFreelancerAction: true,
    needsClientAction: false,
    actionHintFreelancer: "Lengkapi & kirim draft Kontrak",
    actionHintClient: "Kontrak sedang disiapkan Freelancer",
    updatedAtLabel: "2 hari lalu",
    aiSuggestion: null,
  },
  {
    id: 41,
    name: "Identitas Kemasan Teh Lembang",
    category: "graphic_design",
    clientName: "Hendra · Teh Lembang",
    clientWhatsapp: "081122334455",
    freelancerName: "Raka Pratama",
    price: 1800000,
    contractStatus: "approved",
    activeMilestoneLabel: "2/2 · Selesai",
    activeMilestoneStatus: "approved",
    completedMilestones: 2,
    totalMilestones: 2,
    unpaidAmount: 0,
    paidAmount: 1800000,
    paidInvoiceCount: 2,
    unpaidInvoiceCount: 0,
    revisionsUsed: 2,
    revisionQuota: 3,
    clientLink: "/p/demo-teh-lembang-1a9f",
    needsFreelancerAction: false,
    needsClientAction: false,
    actionHintFreelancer: "Selesai · File asli terbuka",
    actionHintClient: "Lunas · File asli terbuka",
    updatedAtLabel: "5 Des 2026",
    aiSuggestion: null,
  },
];

export const INITIAL_BRIEFS: DashboardBriefSummary[] = [
  {
    id: 11,
    title: "Rebranding Logo Kedai Susu Lembang",
    category: "graphic_design",
    city: "Bandung",
    budget: 1400000,
    deadlineLabel: "7 hari kerja",
    offerCount: 2,
    clientName: "Sari · Kedai Susu",
    status: "open",
  },
  {
    id: 12,
    title: "Ilustrasi Kemasan Keripik Tempe Malang",
    category: "illustration",
    city: "Malang",
    budget: 1750000,
    deadlineLabel: "10 hari kerja",
    offerCount: 4,
    clientName: "Adi · Tempe Jaya",
    status: "open",
  },
  {
    id: 13,
    title: "Edit Foto 20 Produk Kerajinan Rotan",
    category: "product_photo_editing",
    city: "Yogyakarta",
    budget: 900000,
    deadlineLabel: "5 hari kerja",
    offerCount: 1,
    clientName: "Nadia · Rotan Nusantara",
    status: "open",
  },
];
