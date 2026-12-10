import type { Category, DashboardBriefItem } from "../dashboard/types.ts";

export type ScopeMissingItemKey =
  | "final_deliverable"
  | "initial_concepts"
  | "format_and_size"
  | "revision_quota"
  | "milestones_and_payment"
  | "deadline"
  | "exclusions"
  | "usage_rights";

export type BriefFormInput = {
  category: string;
  title: string;
  description: string;
  budget: string;
  deadline: string;
  city: string;
};

export type BriefFormField = keyof BriefFormInput;

export type PostBriefPayload = {
  brief_id?: number;
  category: Category;
  title: string;
  description: string;
  budget: number;
  deadline: string;
  city: string;
  confirm?: boolean;
};

export type BriefApiResponse = {
  id: number;
  category: Category;
  title: string;
  description: string;
  budget: number;
  deadline: string;
  city: string;
  status: "draft" | "open" | "closed";
  missing_items: ScopeMissingItemKey[];
  fallback?: boolean;
  client_name: string;
  offer_count?: number;
};

export const MISSING_ITEM_META: Record<
  ScopeMissingItemKey,
  { label: string; hint: string; snippetPrefix: string; snippetExample: string }
> = {
  final_deliverable: {
    label: "Hasil akhir",
    hint: "Sebutkan output final yang diinginkan (mis. 1 logo final + variasi hitam-putih).",
    snippetPrefix: "Hasil akhir:",
    snippetExample: "Hasil akhir: 1 logo final dan variasi hitam-putih.",
  },
  initial_concepts: {
    label: "Konsep awal",
    hint: "Tentukan jumlah konsep atau sketsa awal sebelum memilih 1.",
    snippetPrefix: "Konsep awal:",
    snippetExample: "Konsep awal: 3 pilihan konsep sebelum final.",
  },
  format_and_size: {
    label: "Format file & ukuran",
    hint: "Sebutkan format dan resolusi (mis. PNG transparan, SVG, 3000×3000 px).",
    snippetPrefix: "Format & ukuran:",
    snippetExample: "Format & ukuran: PNG transparan dan SVG (3000×3000 px).",
  },
  revision_quota: {
    label: "Kuota Putaran",
    hint: "Sebutkan batas Putaran revisi yang diharapkan (mis. maksimal 3 Putaran).",
    snippetPrefix: "Kuota Putaran:",
    snippetExample: "Kuota Putaran: maksimal 3 Putaran revisi.",
  },
  milestones_and_payment: {
    label: "Milestone & pembayaran",
    hint: "Jelaskan pembagian tahap pembayaran (mis. 50% konsep dipilih, 50% final).",
    snippetPrefix: "Milestone & pembayaran:",
    snippetExample: "Milestone & pembayaran: 50% setelah konsep dipilih, 50% setelah final.",
  },
  deadline: {
    label: "Tenggat pengerjaan",
    hint: "Sebutkan target waktu atau jadwal review di deskripsi bila diperlukan.",
    snippetPrefix: "Tenggat:",
    snippetExample: "Tenggat: target selesai sesuai tanggal tenggat Brief.",
  },
  exclusions: {
    label: "Yang tidak termasuk",
    hint: "Batasi pekerjaan tambahan di luar paket (mis. tidak termasuk stiker/kemasan).",
    snippetPrefix: "Tidak termasuk:",
    snippetExample: "Tidak termasuk: desain stiker, kartu nama, dan kemasan.",
  },
  usage_rights: {
    label: "Hak pakai",
    hint: "Tentukan kepemilikan/hak pakai hasil setelah Tagihan lunas.",
    snippetPrefix: "Hak pakai:",
    snippetExample: "Hak pakai: hak pakai komersial penuh untuk Klien setelah lunas.",
  },
};

const VALID_CATEGORIES = new Set<Category>([
  "graphic_design",
  "illustration",
  "product_photo_editing",
]);

const MAX_BUDGET = 1_000_000_000_000;

function isValidIsoDate(raw: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1) return false;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= daysInMonth[month - 1];
}

export function validateBriefInput(input: BriefFormInput):
  | { ok: true; payload: Omit<PostBriefPayload, "brief_id" | "confirm"> }
  | {
      ok: false;
      fieldErrors: Partial<Record<BriefFormField, string>>;
      message: string;
    } {
  const fieldErrors: Partial<Record<BriefFormField, string>> = {};
  const title = input.title.trim();
  const description = input.description.trim();
  const city = input.city.trim();
  const deadline = input.deadline.trim();
  const budget = Math.floor(Number(input.budget));

  if (!VALID_CATEGORIES.has(input.category as Category)) {
    fieldErrors.category =
      "Pilih kategori Desain grafis, Ilustrasi, atau Edit foto produk.";
  }
  if (title.length === 0) {
    fieldErrors.title = "Judul Brief wajib diisi.";
  } else if ([...title].length > 150) {
    fieldErrors.title = "Judul Brief maksimal 150 karakter.";
  }
  if (description.length === 0) {
    fieldErrors.description = "Deskripsi Brief wajib diisi.";
  } else if ([...description].length > 5000) {
    fieldErrors.description = "Deskripsi Brief maksimal 5000 karakter.";
  }
  if (!Number.isFinite(budget) || budget < 1) {
    fieldErrors.budget = "Anggaran harus lebih dari Rp0.";
  } else if (budget > MAX_BUDGET) {
    fieldErrors.budget = "Anggaran melebihi batas maksimum.";
  }
  if (!isValidIsoDate(deadline)) {
    fieldErrors.deadline = "Isi tenggat tanggal yang valid.";
  }
  if (city.length === 0) {
    fieldErrors.city = "Kota wajib diisi.";
  } else if ([...city].length > 100) {
    fieldErrors.city = "Kota maksimal 100 karakter.";
  }

  const firstError = Object.values(fieldErrors)[0];
  if (firstError) {
    return { ok: false, fieldErrors, message: firstError };
  }

  return {
    ok: true,
    payload: {
      category: input.category as Category,
      title,
      description,
      budget,
      deadline,
      city,
    },
  };
}

export function formatMissingChecklistSummary(items: ScopeMissingItemKey[]): string {
  const labels = items.map((key) => MISSING_ITEM_META[key]?.label ?? key);
  return `Belum disebut: ${labels.join(", ")}`;
}

export function appendChecklistPrompt(
  description: string,
  key: ScopeMissingItemKey,
): string {
  const meta = MISSING_ITEM_META[key];
  if (!meta) return description;
  if (description.toLowerCase().includes(meta.snippetPrefix.toLowerCase())) {
    return description;
  }
  const trimmed = description.trimEnd();
  return trimmed.length > 0
    ? `${trimmed}\n${meta.snippetExample}`
    : meta.snippetExample;
}

export function formatBriefDeadlineLabel(deadlineIso: string): string {
  if (!isValidIsoDate(deadlineIso)) return deadlineIso;
  const [y, m, d] = deadlineIso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function normalizeBriefApiToItem(raw: BriefApiResponse): DashboardBriefItem {
  return {
    id: raw.id,
    title: raw.title,
    category: raw.category,
    city: raw.city,
    budget: raw.budget,
    deadlineLabel: formatBriefDeadlineLabel(raw.deadline),
    offerCount: typeof raw.offer_count === "number" ? raw.offer_count : 0,
    clientName: raw.client_name,
    status: raw.status === "closed" ? "closed" : "open",
  };
}
