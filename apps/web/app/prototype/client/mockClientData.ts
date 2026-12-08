// PROTOTYPE ONLY — data & stub in-memory untuk mengeksplorasi tampilan halaman Klien (/p/[token]).

import {
  CATEGORY_LABELS,
  CONTRACT_STATUS_META,
  MILESTONE_STATUS_META,
  SAMPLE_PREVIEWS,
  SCOPE_FIELDS,
  type Category,
  type Contract,
  type ContractStatus,
  type FileView,
  type InvoiceView,
  type MilestonePlan,
  type MilestoneStatus,
  type MilestoneView,
  type ProjectDetail,
  type Scope,
  formatApprovedAt,
  formatRupiah,
} from "../project/mockProjectData";

export {
  CATEGORY_LABELS,
  CONTRACT_STATUS_META,
  MILESTONE_STATUS_META,
  SAMPLE_PREVIEWS,
  SCOPE_FIELDS,
  formatApprovedAt,
  formatRupiah,
};
export type {
  Category,
  Contract,
  ContractStatus,
  FileView,
  InvoiceView,
  MilestonePlan,
  MilestoneStatus,
  MilestoneView,
  Scope,
};

export type ClientProjectView = Omit<ProjectDetail, "client_link"> & {
  freelancer_name: string;
};

export type ClientScenarioPreset =
  | "draft_wait"
  | "review_contract"
  | "review_concept"
  | "review_final";

export const CLIENT_SCENARIOS: Array<{ id: ClientScenarioPreset; label: string }> = [
  { id: "draft_wait", label: "Draft (409)" },
  { id: "review_contract", label: "Setujui Kontrak" },
  { id: "review_concept", label: "Pilih Konsep" },
  { id: "review_final", label: "Tinjau Final" },
];

export type ClientPrototypeActions = {
  loadScenario: (preset: ClientScenarioPreset) => void;
  setApprovalName: (name: string) => void;
  approveContract: () => void;
  pickConceptFile: (milestoneId: number, fileId: number) => void;
  approveMilestone: (milestoneId: number) => void;
  refreshPreviews: () => void;
};

export type ClientVariantProps = {
  preset: ClientScenarioPreset;
  project: ClientProjectView | null;
  draftWaiting: boolean;
  approvalName: string;
  draftSelections: Record<number, number>;
  lastEvent: string;
  actions: ClientPrototypeActions;
};

export function isConceptMilestone(project: ClientProjectView, milestoneIndex: number): boolean {
  return milestoneIndex === 0 && project.milestones.length > 1;
}

const CLIENT_BASE_SCOPE: Scope = {
  deliverable: "Logo utama Kopi Senja, versi monokrom, serta panduan warna dan tipografi ringkas.",
  initial_concepts: "3 variasi konsep logo awal di Milestone Konsep sebelum finalisasi.",
  format: "Preview PNG ber-watermark untuk tinjauan; file asli SVG, PNG transparan, dan PDF vektor dibuka setelah lunas.",
  revision_quota: "2 Putaran revisi termasuk dalam Kontrak; revisi di luar scope butuh Addendum terpisah.",
  milestones_payment: "2 Milestone: Konsep (40%) dan Final (60%). Tagihan terbit per Milestone yang disetujui.",
  deadline: "7 hari kerja setelah Kontrak disetujui Klien.",
  exclusions: "Desain kemasan cup, stiker promosi, dan ilustrasi menu tidak termasuk dalam Kontrak ini.",
  usage_rights: "Hak pakai komersial penuh berpindah ke Klien setelah seluruh Tagihan proyek lunas.",
};

export function createClientScenario(preset: ClientScenarioPreset): {
  project: ClientProjectView | null;
  draftWaiting: boolean;
} {
  if (preset === "draft_wait") {
    return { project: null, draftWaiting: true };
  }

  if (preset === "review_contract") {
    return {
      draftWaiting: false,
      project: {
        id: 42,
        name: "Logo Kopi Senja",
        category: "graphic_design",
        client_name: "Rina · Kopi Senja",
        client_whatsapp: "081234567890",
        freelancer_name: "Raka Pratama · Studio Raka",
        contract: {
          status: "sent",
          price: 1500000,
          scope: { ...CLIENT_BASE_SCOPE },
          milestones: [
            { title: "Konsep", percent: 40 },
            { title: "Final", percent: 60 },
          ],
          revision_quota: 2,
          extra_revision_price: 150000,
          approved_name: null,
          approved_at: null,
        },
        milestones: [
          {
            id: 101,
            title: "Konsep",
            percent: 40,
            status: "in_progress",
            files: [],
            selected_file_id: null,
            invoices: [],
          },
          {
            id: 102,
            title: "Final",
            percent: 60,
            status: "in_progress",
            files: [],
            selected_file_id: null,
            invoices: [],
          },
        ],
      },
    };
  }

  if (preset === "review_concept") {
    return {
      draftWaiting: false,
      project: {
        id: 42,
        name: "Logo Kopi Senja",
        category: "graphic_design",
        client_name: "Rina · Kopi Senja",
        client_whatsapp: "081234567890",
        freelancer_name: "Raka Pratama · Studio Raka",
        contract: {
          status: "approved",
          price: 1500000,
          scope: { ...CLIENT_BASE_SCOPE },
          milestones: [
            { title: "Konsep", percent: 40 },
            { title: "Final", percent: 60 },
          ],
          revision_quota: 2,
          extra_revision_price: 150000,
          approved_name: "Rina (Kopi Senja)",
          approved_at: "2026-12-08T09:15:00Z",
        },
        milestones: [
          {
            id: 101,
            title: "Konsep",
            percent: 40,
            status: "submitted",
            selected_file_id: null,
            files: [
              {
                id: 11,
                name: "konsep-a-gelas-minimal.png",
                kind: "image",
                preview_url: SAMPLE_PREVIEWS.conceptA,
                locked: true,
              },
              {
                id: 12,
                name: "konsep-b-biji-garis.png",
                kind: "image",
                preview_url: SAMPLE_PREVIEWS.conceptB,
                locked: true,
              },
              {
                id: 13,
                name: "konsep-c-monogram-ks.png",
                kind: "image",
                preview_url: SAMPLE_PREVIEWS.conceptC,
                locked: true,
              },
            ],
            invoices: [],
          },
          {
            id: 102,
            title: "Final",
            percent: 60,
            status: "in_progress",
            selected_file_id: null,
            files: [],
            invoices: [],
          },
        ],
      },
    };
  }

  return {
    draftWaiting: false,
    project: {
      id: 42,
      name: "Logo Kopi Senja",
      category: "graphic_design",
      client_name: "Rina · Kopi Senja",
      client_whatsapp: "081234567890",
      freelancer_name: "Raka Pratama · Studio Raka",
      contract: {
        status: "approved",
        price: 1500000,
        scope: { ...CLIENT_BASE_SCOPE },
        milestones: [
          { title: "Konsep", percent: 40 },
          { title: "Final", percent: 60 },
        ],
        revision_quota: 2,
        extra_revision_price: 150000,
        approved_name: "Rina (Kopi Senja)",
        approved_at: "2026-12-08T09:15:00Z",
      },
      milestones: [
        {
          id: 101,
          title: "Konsep",
          percent: 40,
          status: "approved",
          selected_file_id: 12,
          files: [
            {
              id: 11,
              name: "konsep-a-gelas-minimal.png",
              kind: "image",
              preview_url: SAMPLE_PREVIEWS.conceptA,
              locked: true,
            },
            {
              id: 12,
              name: "konsep-b-biji-garis.png",
              kind: "image",
              preview_url: SAMPLE_PREVIEWS.conceptB,
              locked: true,
            },
            {
              id: 13,
              name: "konsep-c-monogram-ks.png",
              kind: "image",
              preview_url: SAMPLE_PREVIEWS.conceptC,
              locked: true,
            },
          ],
          invoices: [{ id: 501, amount: 600000, status: "unpaid" }],
        },
        {
          id: 102,
          title: "Final",
          percent: 60,
          status: "submitted",
          selected_file_id: null,
          files: [
            {
              id: 21,
              name: "kopi-senja-final-preview.png",
              kind: "image",
              preview_url: SAMPLE_PREVIEWS.finalPack,
              locked: true,
            },
            {
              id: 22,
              name: "kopi-senja-vektor-asli.svg",
              kind: "attachment",
              locked: true,
            },
          ],
          invoices: [],
        },
      ],
    },
  };
}
