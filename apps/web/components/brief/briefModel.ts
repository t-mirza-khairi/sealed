import {
  MAX_PROJECT_PRICE,
  extractApiErrorMessage,
  formatRupiah,
  type FetchLike,
} from "../dashboard/dashboardModel.ts";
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
  category: Category;
  title: string;
  description: string;
  budget: string;
  deadline: string;
  city: string;
};

export type BriefFormField = keyof BriefFormInput;

/** Gambar referensi Brief; `url` dan `thumbnail_url` presigned URL berumur 1 jam. */
export type BriefImageApi = {
  id: number;
  url: string;
  thumbnail_url: string;
};

export const MAX_REFERENCE_IMAGES = 3;
export const MAX_REFERENCE_IMAGE_BYTES = 20 * 1024 * 1024;

export type PostBriefPayload = {
  brief_id?: number;
  image_ids?: number[];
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
  selected_offer_id?: number | null;
  project_id?: number | null;
  thumbnail_url?: string | null;
  images?: BriefImageApi[];
};

export type OfferApiResponse = {
  id: number;
  brief_id: number;
  freelancer_id: number;
  freelancer_name: string;
  price: number;
  duration_days: number;
  revision_quota: number;
  extra_revision_price: number;
  note: string;
  portfolio_url: string;
  created_at: string;
};

export type BriefDetailApiResponse = {
  id: number;
  category: Category;
  title: string;
  description: string;
  budget: number;
  deadline: string;
  city: string;
  status: "open" | "closed";
  missing_items: ScopeMissingItemKey[];
  client_name: string;
  is_owner: boolean;
  offer_count: number;
  selected_offer_id: number | null;
  project_id: number | null;
  client_link: string | null;
  offers: OfferApiResponse[];
  my_offer: OfferApiResponse | null;
  created_at: string;
  images?: BriefImageApi[];
};

export type SelectOfferApiResponse = {
  project_id: number;
  brief_id: number;
  selected_offer_id: number;
  client_link: string;
};

export type OfferFormInput = {
  price: string;
  duration_days: string;
  revision_quota: string;
  extra_revision_price: string;
  note: string;
  portfolio_url: string;
};

export type OfferFormField = keyof OfferFormInput;

export type CreateOfferPayload = {
  price: number;
  duration_days: number;
  revision_quota: number;
  extra_revision_price: number;
  note: string;
  portfolio_url: string;
};

export const MISSING_ITEM_META: Record<
  ScopeMissingItemKey,
  { label: string; hint: string; snippetPrefix: string; snippetExample: string }
> = {
  final_deliverable: {
    label: "Hasil akhir",
    hint: "Sebutkan hasil akhir yang diharapkan agar ruang lingkup jelas.",
    snippetPrefix: "Hasil akhir:",
    snippetExample: "Hasil akhir: [sebutkan hasil akhir yang diharapkan].",
  },
  initial_concepts: {
    label: "Konsep awal",
    hint: "Tentukan jumlah konsep atau sketsa awal sebelum memilih 1.",
    snippetPrefix: "Konsep awal:",
    snippetExample: "Konsep awal: [sebutkan jumlah konsep/sketsa awal].",
  },
  format_and_size: {
    label: "Format file & ukuran",
    hint: "Sebutkan format file dan resolusi yang dibutuhkan.",
    snippetPrefix: "Format & ukuran:",
    snippetExample: "Format & ukuran: [mis. PNG/JPG/SVG dan ukuran piksel].",
  },
  revision_quota: {
    label: "Kuota Putaran",
    hint: "Sebutkan batas kuota Putaran yang diharapkan (mis. maksimal 3 Putaran).",
    snippetPrefix: "Kuota Putaran:",
    snippetExample: "Kuota Putaran: maksimal 3 Putaran.",
  },
  milestones_and_payment: {
    label: "Milestone & pembayaran",
    hint: "Jelaskan pembagian Milestone dan pembayaran (mis. 50% konsep dipilih, 50% final).",
    snippetPrefix: "Milestone & pembayaran:",
    snippetExample: "Milestone & pembayaran: 50% setelah konsep dipilih, 50% setelah final.",
  },
  deadline: {
    label: "Tenggat pengerjaan",
    hint: "Sebutkan target waktu atau jadwal peninjauan di deskripsi bila perlu.",
    snippetPrefix: "Tenggat:",
    snippetExample: "Tenggat: sesuai tanggal tenggat Brief dengan jadwal peninjauan berkala.",
  },
  exclusions: {
    label: "Yang tidak termasuk",
    hint: "Batasi pekerjaan tambahan di luar kesepakatan utama.",
    snippetPrefix: "Tidak termasuk:",
    snippetExample: "Tidak termasuk: [sebutkan pekerjaan di luar kesepakatan].",
  },
  usage_rights: {
    label: "Hak pakai",
    hint: "Tentukan hak pakai hasil setelah Tagihan lunas.",
    snippetPrefix: "Hak pakai:",
    snippetExample: "Hak pakai: hak pakai komersial penuh untuk Klien setelah lunas.",
  },
};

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

export function validateBriefInput(input: BriefFormInput, today: Date):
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
  const budgetRaw = input.budget.trim();
  const budget = Number(budgetRaw);

  // Keabsahan slug diputuskan API.
  if (input.category.trim().length === 0) {
    fieldErrors.category = "Pilih Kategori.";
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
  if (budgetRaw.length === 0 || !Number.isInteger(budget) || budget < 1) {
    fieldErrors.budget = "Anggaran harus berupa bilangan bulat lebih dari Rp0.";
  } else if (budget > MAX_PROJECT_PRICE) {
    fieldErrors.budget = "Anggaran melebihi batas maksimum.";
  }
  if (!isValidIsoDate(deadline)) {
    fieldErrors.deadline = "Isi tenggat tanggal yang valid.";
  } else if (daysUntil(deadline, today) < 0) {
    fieldErrors.deadline = "Tenggat tidak boleh sebelum hari ini.";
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
      category: input.category,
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

/** Calendar days from `today` to a valid ISO date, in UTC so the hour and DST never shift the count. */
function daysUntil(deadlineIso: string, today: Date): number {
  const [y, m, d] = deadlineIso.split("-").map(Number);
  return Math.round(
    (Date.UTC(y, m - 1, d) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) /
      86_400_000,
  );
}

export function formatBudgetPreview(raw: string): string | null {
  const amount = Number(raw);
  if (raw.trim() === "" || !Number.isInteger(amount) || amount <= 0) return null;
  return formatRupiah(amount);
}

export function formatDeadlineDistance(deadlineIso: string, today: Date): string | null {
  if (!isValidIsoDate(deadlineIso)) return null;
  const days = daysUntil(deadlineIso, today);
  if (days > 1) return `${days} hari dari sekarang`;
  if (days === 1) return "Besok";
  if (days === 0) return "Hari ini";
  return "Tanggal sudah lewat";
}

export type BriefDeadlineChip = { label: string; tone: "normal" | "soon" | "past" };

/** Sisa waktu menuju Tenggat untuk chip kartu Papan Brief; tiga hari terakhir ditandai `soon`. */
export function briefDeadlineChip(deadlineIso: string, today: Date): BriefDeadlineChip | null {
  if (!isValidIsoDate(deadlineIso)) return null;
  const days = daysUntil(deadlineIso, today);
  if (days < 0) return { label: "Tenggat lewat", tone: "past" };
  if (days === 0) return { label: "Hari ini", tone: "soon" };
  if (days === 1) return { label: "Besok", tone: "soon" };
  const label = days >= 14 ? `${Math.floor(days / 7)} minggu lagi` : `${days} hari lagi`;
  return { label, tone: days <= 3 ? "soon" : "normal" };
}

export function normalizeBriefApiToItem(raw: BriefApiResponse): DashboardBriefItem {
  if (raw.status === "draft") {
    throw new Error("Brief berstatus draft tidak boleh ditampilkan di Papan Brief.");
  }
  return {
    id: raw.id,
    title: raw.title,
    category: raw.category,
    city: raw.city,
    budget: raw.budget,
    deadline: raw.deadline,
    deadlineLabel: formatBriefDeadlineLabel(raw.deadline),
    offerCount: typeof raw.offer_count === "number" ? raw.offer_count : 0,
    clientName: raw.client_name,
    status: raw.status === "closed" ? "closed" : "open",
    selectedOfferId: raw.selected_offer_id ?? null,
    projectId: raw.project_id ?? null,
    thumbnailUrl: raw.thumbnail_url ?? raw.images?.[0]?.thumbnail_url ?? null,
  };
}

/**
 * Pemeriksaan awal sebelum unggah agar Klien cepat tahu file mana yang ditolak.
 * Server tetap memeriksa ulang tipe dan isi file.
 */
export function checkReferenceImageFile(
  file: { name: string; size: number },
  alreadyAttached: number,
): string | null {
  if (alreadyAttached >= MAX_REFERENCE_IMAGES) {
    return "Gambar referensi paling banyak 3 per Brief.";
  }
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!["png", "jpg", "jpeg"].includes(ext)) {
    return "Gambar referensi harus PNG atau JPG.";
  }
  if (file.size === 0) return "File kosong.";
  if (file.size > MAX_REFERENCE_IMAGE_BYTES) return "Ukuran file paling besar 20 MB.";
  return null;
}

export function buildBriefsBoardUrl(filters: {
  category: Category | "all";
  city: string;
  page?: number;
}): string {
  const params = new URLSearchParams();
  if (filters.category !== "all" && filters.category.length > 0) {
    params.set("category", filters.category);
  }
  const city = filters.city.trim();
  if (city.length > 0) {
    params.set("city", city);
  }
  if (filters.page && filters.page > 1) {
    params.set("page", String(filters.page));
  }
  const qs = params.toString();
  return qs.length > 0 ? `/api/briefs?${qs}` : "/api/briefs";
}

export type BriefPage = {
  briefs: DashboardBriefItem[];
  total: number;
  page: number;
  pageCount: number;
};

/** Membaca respons `GET /api/briefs` ({ items, total, page, per_page }); null bila bentuknya lain. */
export function parseBriefPage(body: unknown): BriefPage | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const { items, total, page, per_page } = body as Record<string, unknown>;
  if (
    !Array.isArray(items) ||
    typeof total !== "number" ||
    typeof page !== "number" ||
    typeof per_page !== "number" ||
    per_page < 1
  ) {
    return null;
  }
  return {
    briefs: (items as BriefApiResponse[]).map(normalizeBriefApiToItem),
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / per_page)),
  };
}

export type BriefsBoardFilters = { category: Category | "all"; city: string; page?: number };

export type LoadBriefsBoardResult =
  | { kind: "ok"; page: BriefPage; dashboardPath: string }
  | { kind: "unauthenticated" }
  | { kind: "error"; message: string };

export function buildBriefsRoutePath(filters: BriefsBoardFilters): string {
  const params = new URLSearchParams();
  if (filters.category !== "all") params.set("category", filters.category);
  const city = filters.city.trim();
  if (city.length > 0) params.set("city", city);
  if (filters.page && filters.page > 1) params.set("page", String(filters.page));
  const qs = params.toString();
  return qs.length > 0 ? `/briefs?${qs}` : "/briefs";
}

/** Memuat satu halaman Papan Brief beserta path `/briefs` yang mencerminkan filter dan halamannya. */
export async function loadBriefsBoard(
  filters: BriefsBoardFilters,
  fetchFn: FetchLike = fetch,
): Promise<LoadBriefsBoardResult> {
  try {
    const res = await fetchFn(buildBriefsBoardUrl(filters), { cache: "no-store" });
    if (res.status === 401) return { kind: "unauthenticated" };
    const body: unknown = await res.json().catch(() => null);
    const page = res.ok ? parseBriefPage(body) : null;
    if (!page) {
      return { kind: "error", message: extractApiErrorMessage(body, "Gagal memuat Papan Brief.") };
    }
    const dashboardPath = buildBriefsRoutePath({
      category: filters.category,
      city: filters.city,
      page: page.page,
    });
    return { kind: "ok", page, dashboardPath };
  } catch {
    return { kind: "error", message: "Gagal terhubung ke server API." };
  }
}

/** Nomor halaman untuk kontrol Papan Brief: semua bila ≤ 7, selain itu halaman pertama, terakhir, dan tetangga halaman aktif. */
export function briefPageNumbers(page: number, pageCount: number): Array<number | "gap"> {
  const out: Array<number | "gap"> = [];
  for (let n = 1; n <= pageCount; n++) {
    if (pageCount <= 7 || n === 1 || n === pageCount || Math.abs(n - page) <= 1) {
      out.push(n);
    } else if (out[out.length - 1] !== "gap") {
      out.push("gap");
    }
  }
  return out;
}

function isSafePortfolioUrl(raw: string): boolean {
  const lower = raw.toLowerCase();
  return (
    lower.startsWith("https://") ||
    lower.startsWith("http://") ||
    (raw.startsWith("/") && !raw.startsWith("//"))
  );
}

export function isImagePortfolioUrl(raw: string): boolean {
  const clean = raw.trim().split(/[?#]/)[0]?.toLowerCase() ?? "";
  return (
    clean.endsWith(".png") ||
    clean.endsWith(".jpg") ||
    clean.endsWith(".jpeg") ||
    clean.endsWith(".webp") ||
    clean.endsWith(".gif") ||
    clean.endsWith(".avif")
  );
}

export function validateOfferInput(input: OfferFormInput):
  | { ok: true; payload: CreateOfferPayload }
  | {
      ok: false;
      fieldErrors: Partial<Record<OfferFormField, string>>;
      message: string;
    } {
  const fieldErrors: Partial<Record<OfferFormField, string>> = {};
  const priceRaw = input.price.trim();
  const price = Number(priceRaw);
  const durationRaw = input.duration_days.trim();
  const durationDays = Number(durationRaw);
  const quotaRaw = input.revision_quota.trim();
  const revisionQuota = Number(quotaRaw);
  const extraRaw = input.extra_revision_price.trim();
  const extraPrice = Number(extraRaw);
  const note = input.note.trim();
  const portfolioUrl = input.portfolio_url.trim();

  if (priceRaw.length === 0 || !Number.isInteger(price) || price < 1) {
    fieldErrors.price = "Harga Penawaran harus berupa bilangan bulat lebih dari Rp0.";
  } else if (price > MAX_PROJECT_PRICE) {
    fieldErrors.price = "Harga Penawaran melebihi batas maksimum.";
  }

  if (
    durationRaw.length === 0 ||
    !Number.isInteger(durationDays) ||
    durationDays < 1 ||
    durationDays > 3650
  ) {
    fieldErrors.duration_days = "Durasi pengerjaan harus 1 sampai 3650 hari.";
  }

  if (
    quotaRaw.length === 0 ||
    !Number.isInteger(revisionQuota) ||
    revisionQuota < 0 ||
    revisionQuota > 100
  ) {
    fieldErrors.revision_quota = "Kuota Putaran harus 0 sampai 100.";
  }

  if (extraRaw.length === 0 || !Number.isInteger(extraPrice) || extraPrice < 1) {
    fieldErrors.extra_revision_price =
      "Harga per Putaran tambahan harus berupa bilangan bulat lebih dari Rp0.";
  } else if (extraPrice > MAX_PROJECT_PRICE) {
    fieldErrors.extra_revision_price = "Harga Putaran tambahan melebihi batas maksimum.";
  }

  if (note.length === 0) {
    fieldErrors.note = "Catatan Penawaran wajib diisi.";
  } else if ([...note].length > 2000) {
    fieldErrors.note = "Catatan Penawaran maksimal 2000 karakter.";
  }

  if (
    portfolioUrl.length === 0 ||
    [...portfolioUrl].length > 500 ||
    !isSafePortfolioUrl(portfolioUrl)
  ) {
    fieldErrors.portfolio_url =
      "Masukkan link atau URL gambar portofolio yang valid (https://, http://, atau /...).";
  }

  const firstError = Object.values(fieldErrors)[0];
  if (firstError) {
    return { ok: false, fieldErrors, message: firstError };
  }

  return {
    ok: true,
    payload: {
      price,
      duration_days: durationDays,
      revision_quota: revisionQuota,
      extra_revision_price: extraPrice,
      note,
      portfolio_url: portfolioUrl,
    },
  };
}

/** Baris penulis di detail Brief: pemilik disapa langsung, pengguna lain melihat nama Klien. Tanggal dalam WIB. */
export function briefAuthorLine(isOwner: boolean, clientName: string, createdAtIso: string): string {
  const who = isOwner ? "Kamu posting" : `Diposting oleh ${clientName}`;
  const created = new Date(createdAtIso);
  if (Number.isNaN(created.getTime())) return who;
  const date = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(created);
  return `${who} · ${date}`;
}

/** Tombol kembali dari detail Brief memakai nama bagian yang dilihat Peran itu di dashboard. */
export function briefBackLink(role: "client" | "freelancer"): { label: string; href: string } {
  return { label: role === "client" ? "Brief Saya" : "Papan Brief", href: "/briefs" };
}
