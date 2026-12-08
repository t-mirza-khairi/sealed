// PROTOTYPE ONLY — data in-memory tiruan untuk mengeksplorasi tampilan halaman /projects/[id].

export type Category = "graphic_design" | "illustration" | "product_photo_editing";

export type Scope = {
  deliverable: string;
  initial_concepts: string;
  format: string;
  revision_quota: string;
  milestones_payment: string;
  deadline: string;
  exclusions: string;
  usage_rights: string;
};

export type MilestonePlan = {
  title: string;
  percent: number;
};

export type ContractStatus = "draft" | "sent" | "approved";

export type Contract = {
  status: ContractStatus;
  price: number;
  scope: Scope;
  milestones: MilestonePlan[];
  revision_quota: number;
  extra_revision_price: number;
  approved_name: string | null;
  approved_at: string | null;
};

export type FileView = {
  id: number;
  name: string;
  kind: "image" | "attachment";
  preview_url?: string;
  locked: boolean;
};

export type InvoiceView = {
  id: number;
  amount: number;
  status: "unpaid" | "paid";
};

export type MilestoneStatus = "in_progress" | "submitted" | "approved";

export type MilestoneView = {
  id: number;
  title: string;
  percent: number;
  status: MilestoneStatus;
  files: FileView[];
  selected_file_id: number | null;
  invoices: InvoiceView[];
};

export type ProjectDetail = {
  id: number;
  name: string;
  category: Category;
  client_name: string;
  client_whatsapp: string | null;
  client_link: string;
  contract: Contract;
  milestones: MilestoneView[];
};

export type ScenarioPreset = "draft" | "sent" | "approved";

export type PrototypeActions = {
  loadScenario: (preset: ScenarioPreset) => void;
  updateContractPrice: (price: number) => void;
  updateRevisionQuota: (quota: number) => void;
  updateExtraRevisionPrice: (price: number) => void;
  updateScopeField: (field: keyof Scope, value: string) => void;
  saveDraft: () => void;
  sendContract: () => void;
  withdrawContract: () => void;
  simulateClientApproveContract: () => void;
  copyClientLink: () => void;
  addSampleFile: (milestoneId: number, kind: "image" | "attachment") => void;
  submitMilestone: (milestoneId: number) => void;
  simulateClientApproveMilestone: (milestoneId: number) => void;
};

export type VariantProps = {
  project: ProjectDetail;
  actions: PrototypeActions;
  copied: boolean;
  lastEvent: string;
};

export const CATEGORY_LABELS: Record<Category, string> = {
  graphic_design: "Desain grafis",
  illustration: "Ilustrasi",
  product_photo_editing: "Edit foto produk",
};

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
    toneClass: "border-[#4ad0be] bg-[#eefaf8] text-[#11786c]",
  },
  approved: {
    label: "Kontrak Terkunci",
    toneClass: "border-[#27500a]/25 bg-[#eef6e7] text-[#27500a]",
  },
};

export const MILESTONE_STATUS_META: Record<
  MilestoneStatus,
  { label: string; toneClass: string }
> = {
  in_progress: {
    label: "Dikerjakan",
    toneClass: "border-[#d2d2d7] bg-[#f5f5f7] text-[#48484d]",
  },
  submitted: {
    label: "Menunggu Tinjauan Klien",
    toneClass: "border-[#4ad0be] bg-[#eefaf8] text-[#11786c]",
  },
  approved: {
    label: "Disetujui & Terkunci",
    toneClass: "border-[#27500a]/25 bg-[#eef6e7] text-[#27500a]",
  },
};

export const SCOPE_FIELDS: Array<{ key: keyof Scope; label: string }> = [
  { key: "deliverable", label: "1. Hasil akhir" },
  { key: "initial_concepts", label: "2. Konsep awal" },
  { key: "format", label: "3. Format file" },
  { key: "revision_quota", label: "4. Kuota Putaran" },
  { key: "milestones_payment", label: "5. Pembagian Milestone" },
  { key: "deadline", label: "6. Tenggat pengerjaan" },
  { key: "exclusions", label: "7. Tidak termasuk" },
  { key: "usage_rights", label: "8. Hak pakai" },
];

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatApprovedAt(iso: string | null): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function makePreviewSvgDataUri(title: string, bg: string, accent: string, motif: "cup" | "bean" | "monogram" | "packaging"): string {
  const iconMarkup =
    motif === "cup"
      ? `<circle cx="160" cy="96" r="44" fill="${accent}" opacity="0.16"/>
         <path d="M132 76h46v32a20 20 0 0 1-20 20h-6a20 20 0 0 1-20-20V76Z" fill="none" stroke="${accent}" stroke-width="4.5" stroke-linejoin="round"/>
         <path d="M178 82h8a8 8 0 0 1 0 16h-8" fill="none" stroke="${accent}" stroke-width="4.5" stroke-linecap="round"/>
         <path d="M144 63c0-6 5-8 5-13M160 63c0-6 5-8 5-13" fill="none" stroke="${accent}" stroke-width="3.5" stroke-linecap="round"/>`
      : motif === "bean"
      ? `<circle cx="160" cy="96" r="44" fill="${accent}" opacity="0.16"/>
         <ellipse cx="160" cy="96" rx="22" ry="30" transform="rotate(-24 160 96)" fill="none" stroke="${accent}" stroke-width="4.5"/>
         <path d="M150 70c8 14-2 28 8 52" fill="none" stroke="${accent}" stroke-width="4" stroke-linecap="round"/>`
      : motif === "monogram"
      ? `<rect x="118" y="54" width="84" height="84" rx="20" fill="${accent}" opacity="0.14" stroke="${accent}" stroke-width="3.5"/>
         <text x="160" y="106" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="34" font-weight="800" fill="${accent}" letter-spacing="-1">KS</text>`
      : `<rect x="108" y="56" width="104" height="80" rx="10" fill="${accent}" opacity="0.14" stroke="${accent}" stroke-width="3.5"/>
         <circle cx="160" cy="92" r="18" fill="none" stroke="${accent}" stroke-width="3.5"/>
         <path d="M132 122h56" stroke="${accent}" stroke-width="3.5" stroke-linecap="round"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200">
    <rect width="320" height="200" fill="${bg}"/>
    ${iconMarkup}
    <text x="160" y="168" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" font-weight="600" fill="#1d1d1f">${title}</text>
    <g transform="rotate(-18 160 100)" opacity="0.18">
      <text x="160" y="104" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="16" font-weight="800" letter-spacing="3" fill="#1d1d1f">PREVIEW · SEALED</text>
    </g>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const SAMPLE_PREVIEWS = {
  conceptA: makePreviewSvgDataUri("Konsep A · Gelas Minimal", "#fbfbfd", "#158477", "cup"),
  conceptB: makePreviewSvgDataUri("Konsep B · Biji & Garis", "#f5f5f7", "#1d1d1f", "bean"),
  conceptC: makePreviewSvgDataUri("Konsep C · Monogram KS", "#f7f3eb", "#78532a", "monogram"),
  finalPack: makePreviewSvgDataUri("Finalisasi & Panduan Warna", "#f2f8f7", "#11786c", "packaging"),
};

const BASE_SCOPE: Scope = {
  deliverable: "Logo utama Kopi Senja, versi monokrom, serta panduan warna dan tipografi ringkas.",
  initial_concepts: "3 variasi konsep logo awal di Milestone Konsep sebelum finalisasi.",
  format: "Preview PNG ber-watermark untuk tinjauan; file asli SVG, PNG transparan, dan PDF vektor dibuka setelah lunas.",
  revision_quota: "2 Putaran revisi termasuk dalam Kontrak; revisi di luar scope butuh Addendum terpisah.",
  milestones_payment: "2 Milestone: Konsep (40%) dan Final (60%). Tagihan terbit per Milestone yang disetujui.",
  deadline: "7 hari kerja setelah Kontrak disetujui Klien.",
  exclusions: "Desain kemasan cup, stiker promosi, dan ilustrasi menu tidak termasuk dalam Kontrak ini.",
  usage_rights: "Hak pakai komersial penuh berpindah ke Klien setelah seluruh Tagihan proyek lunas.",
};

export function createScenarioProject(preset: ScenarioPreset): ProjectDetail {
  const baseContract: Contract = {
    status: preset,
    price: 1500000,
    scope: { ...BASE_SCOPE },
    milestones: [
      { title: "Konsep", percent: 40 },
      { title: "Final", percent: 60 },
    ],
    revision_quota: 2,
    extra_revision_price: 150000,
    approved_name: preset === "approved" ? "Rina (Kopi Senja)" : null,
    approved_at: preset === "approved" ? "2026-12-08T09:15:00Z" : null,
  };

  if (preset === "draft" || preset === "sent") {
    return {
      id: 42,
      name: "Logo Kopi Senja",
      category: "graphic_design",
      client_name: "Rina · Kopi Senja",
      client_whatsapp: "081234567890",
      client_link: "/p/demo-kopi-senja-9f2a",
      contract: baseContract,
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
    };
  }

  return {
    id: 42,
    name: "Logo Kopi Senja",
    category: "graphic_design",
    client_name: "Rina · Kopi Senja",
    client_whatsapp: "081234567890",
    client_link: "/p/demo-kopi-senja-9f2a",
    contract: baseContract,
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
        invoices: [
          {
            id: 501,
            amount: 600000,
            status: "unpaid",
          },
        ],
      },
      {
        id: 102,
        title: "Final",
        percent: 60,
        status: "in_progress",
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
  };
}
