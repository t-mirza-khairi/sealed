import { MAX_PROJECT_PRICE } from "./dashboardModel.ts";
import type {
  DashboardMetrics,
  DashboardProjectItem,
  DashboardStatusFilter,
  Role,
} from "./types.ts";

export const DEFAULT_MONTHLY_TARGET = 3_000_000;
export const DEFAULT_REVENUE_MONTHS = 6;
export const DASHBOARD_TIME_ZONE = "Asia/Jakarta";

const MONTH_SHORT_LABELS_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

const MONTH_FULL_LABELS_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

export type MonthlyRevenuePoint = {
  key: string;
  year: number;
  month: number;
  shortLabel: string;
  fullLabel: string;
  amount: number;
  paymentCount: number;
  isCurrentMonth: boolean;
};

export type RevenueYAxisScale = {
  yMax: number;
  ticks: number[];
};

export type StatusDonutSlice = {
  key: "draft" | "sent" | "in_progress" | "done";
  label: string;
  count: number;
  color: string;
  targetFilter: DashboardStatusFilter;
  percent: number;
  startFraction: number;
  fraction: number;
};

function getYearMonthInTimeZone(
  date: Date,
  timeZone: string,
): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
  }).formatToParts(date);

  const year = Number(parts.find((p) => p.type === "year")?.value ?? date.getUTCFullYear());
  const month = Number(parts.find((p) => p.type === "month")?.value ?? date.getUTCMonth() + 1);
  return { year, month };
}

function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

/**
 * Mengelompokkan realisasi Pembayaran/Tagihan lunas asli ke dalam deret bulan terakhir (WIB).
 */
export function buildMonthlyRevenueSeries(
  projects: DashboardProjectItem[],
  options: { months?: number; now?: Date; timeZone?: string } = {},
): MonthlyRevenuePoint[] {
  const months = Math.max(1, Math.floor(options.months ?? DEFAULT_REVENUE_MONTHS));
  const now = options.now ?? new Date();
  const timeZone = options.timeZone ?? DASHBOARD_TIME_ZONE;

  const { year: endYear, month: endMonth } = getYearMonthInTimeZone(now, timeZone);
  const buckets: MonthlyRevenuePoint[] = [];
  const bucketMap = new Map<string, MonthlyRevenuePoint>();

  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const zeroBased = endYear * 12 + (endMonth - 1) - offset;
    const year = Math.floor(zeroBased / 12);
    const month = (zeroBased % 12) + 1;
    const key = monthKey(year, month);
    const point: MonthlyRevenuePoint = {
      key,
      year,
      month,
      shortLabel: MONTH_SHORT_LABELS_ID[month - 1] ?? String(month),
      fullLabel: `${MONTH_FULL_LABELS_ID[month - 1] ?? String(month)} ${year}`,
      amount: 0,
      paymentCount: 0,
      isCurrentMonth: offset === 0,
    };
    buckets.push(point);
    bucketMap.set(key, point);
  }

  for (const project of projects) {
    for (const payment of project.paidPayments ?? []) {
      const parsedMs = Date.parse(payment.paidAt);
      if (!Number.isFinite(parsedMs) || !Number.isFinite(payment.amount) || payment.amount <= 0) {
        continue;
      }
      const { year, month } = getYearMonthInTimeZone(new Date(parsedMs), timeZone);
      const bucket = bucketMap.get(monthKey(year, month));
      if (!bucket) continue;
      bucket.amount += payment.amount;
      bucket.paymentCount += 1;
    }
  }

  return buckets;
}

function formatOneDecimalId(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(value);
}

/**
 * Format ringkas rupiah untuk sumbu Y dan legenda target: "0", "750 rb", "1,5 jt", "2,3 jt", "3 jt".
 */
export function formatCompactRupiah(amount: number): string {
  const safe = Math.max(0, Number.isFinite(amount) ? amount : 0);
  if (safe === 0) return "0";
  if (safe >= 1_000_000_000) {
    return `${formatOneDecimalId(safe / 1_000_000_000)} M`;
  }
  if (safe >= 1_000_000) {
    return `${formatOneDecimalId(safe / 1_000_000)} jt`;
  }
  if (safe >= 1_000) {
    return `${formatOneDecimalId(safe / 1_000)} rb`;
  }
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Math.round(safe));
}

export function formatRupiahNumber(amount: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0));
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(safe);
}

export function parseRupiahNumber(raw: string): number {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.min(parsed, MAX_PROJECT_PRICE);
}

function niceAxisCeil(value: number): number {
  if (value <= 0) return 1_000_000;
  const exponent = Math.floor(Math.log10(value));
  const magnitude = 10 ** exponent;
  const normalized = value / magnitude;
  let step: number;
  if (normalized <= 1.2) step = 1.2;
  else if (normalized <= 1.5) step = 1.5;
  else if (normalized <= 2) step = 2;
  else if (normalized <= 2.5) step = 2.5;
  else if (normalized <= 3) step = 3;
  else if (normalized <= 4) step = 4;
  else if (normalized <= 5) step = 5;
  else if (normalized <= 6) step = 6;
  else if (normalized <= 8) step = 8;
  else step = 10;
  return Math.round(step * magnitude);
}

/**
 * Menentukan batas atas dan 5 garis sumbu Y (0%, 25%, 50%, 75%, 100%) yang adaptif
 * terhadap realisasi maupun target bulanan.
 */
export function computeRevenueYAxis(
  points: MonthlyRevenuePoint[],
  targetAmount: number,
): RevenueYAxisScale {
  const maxPoint = points.reduce((max, p) => Math.max(max, p.amount), 0);
  const cleanTarget = Math.max(0, Math.floor(Number.isFinite(targetAmount) ? targetAmount : 0));

  let yMax: number;
  if (maxPoint === 0 && cleanTarget === 0) {
    yMax = 1_000_000;
  } else if (cleanTarget > 0 && maxPoint <= cleanTarget) {
    yMax = cleanTarget;
  } else {
    yMax = niceAxisCeil(maxPoint * 1.1);
  }

  return {
    yMax,
    ticks: [0, yMax * 0.25, yMax * 0.5, yMax * 0.75, yMax],
  };
}

export const STATUS_DONUT_COLORS: Record<StatusDonutSlice["key"], string> = {
  draft: "#9ca3af",
  sent: "#d97706",
  in_progress: "#158477",
  done: "#3b6d11",
};

/**
 * Membangun irisan grafik donat Status Proyek dari agregasi metrik proyek nyata.
 */
export function buildStatusDonutSlices(
  metrics: DashboardMetrics,
  role: Role,
): { total: number; slices: StatusDonutSlice[] } {
  const isFreelancer = role === "freelancer";
  const rawRows: DonutRow[] = [
    {
      key: "draft",
      label: "Draft Kontrak",
      count: metrics.draftCount,
      targetFilter: isFreelancer ? "action" : "waiting",
    },
    {
      key: "sent",
      label: "Menunggu Klien",
      count: metrics.sentCount,
      targetFilter: isFreelancer ? "waiting" : "action",
    },
    {
      key: "in_progress",
      label: "Milestone Berjalan",
      count: metrics.inProgressCount,
      targetFilter: "action",
    },
    {
      key: "done",
      label: "Selesai & Lunas",
      count: metrics.unlockedCount,
      targetFilter: "done",
    },
  ];

  return toDonutSlices(rawRows);
}

type DonutRow = {
  key: StatusDonutSlice["key"];
  label: string;
  count: number;
  targetFilter: DashboardStatusFilter;
};

function toDonutSlices(rawRows: DonutRow[]): { total: number; slices: StatusDonutSlice[] } {
  const total = rawRows.reduce((sum, r) => sum + r.count, 0);
  let cursor = 0;

  const slices: StatusDonutSlice[] = rawRows.map((row) => {
    const fraction = total > 0 ? row.count / total : 0;
    const startFraction = cursor;
    cursor += fraction;
    return {
      key: row.key,
      label: row.label,
      count: row.count,
      color: STATUS_DONUT_COLORS[row.key],
      targetFilter: row.targetFilter,
      percent: total > 0 ? Math.round((row.count / total) * 1000) / 10 : 0,
      startFraction,
      fraction,
    };
  });

  return { total, slices };
}

/**
 * Donat Status Proyek dari sisi Klien: dihitung per proyek dari apa yang perlu Klien lakukan.
 * Urutan cek: lunas dulu, lalu aksi Klien, lalu Kontrak draft, sisanya dikerjakan Freelancer.
 */
export function buildClientStatusDonutSlices(
  projects: DashboardProjectItem[],
): { total: number; slices: StatusDonutSlice[] } {
  let done = 0;
  let action = 0;
  let draft = 0;
  let working = 0;
  for (const p of projects) {
    if (p.isUnlocked) done += 1;
    else if (p.needsClientAction) action += 1;
    else if (p.contractStatus === "draft") draft += 1;
    else working += 1;
  }
  return toDonutSlices([
    { key: "sent", label: "Perlu tindakanmu", count: action, targetFilter: "action" },
    { key: "draft", label: "Kontrak disiapkan", count: draft, targetFilter: "waiting" },
    { key: "in_progress", label: "Dikerjakan Freelancer", count: working, targetFilter: "waiting" },
    { key: "done", label: "Selesai & Lunas", count: done, targetFilter: "done" },
  ]);
}

export type ClientPaymentBar = {
  id: number;
  name: string;
  total: number;
  paid: number;
  unpaid: number;
  unbilled: number;
  paidPercent: number;
  unpaidPercent: number;
};

/**
 * Progres Pembayaran per proyek untuk Klien: lunas, Tagihan belum dibayar, dan sisa Kontrak yang belum ditagih.
 * Proyek dengan Tagihan belum dibayar tampil lebih dulu.
 */
export function buildClientPaymentBars(
  projects: DashboardProjectItem[],
  limit = 5,
): ClientPaymentBar[] {
  return projects
    .map((p) => {
      // Tagihan Paket Revisi bisa membuat total Tagihan melebihi harga Kontrak.
      const total = Math.max(p.price, p.paidAmount + p.unpaidAmount);
      return {
        id: p.id,
        name: p.name,
        total,
        paid: p.paidAmount,
        unpaid: p.unpaidAmount,
        unbilled: total - p.paidAmount - p.unpaidAmount,
        paidPercent: total > 0 ? (p.paidAmount / total) * 100 : 0,
        unpaidPercent: total > 0 ? (p.unpaidAmount / total) * 100 : 0,
      };
    })
    .sort((a, b) => b.unpaid - a.unpaid || a.paidPercent - b.paidPercent)
    .slice(0, limit);
}

/**
 * Menghitung nilai angka berjalan (0 -> target) dengan kurva ease-out quartic.
 */
export function computeCountUpValue(target: number, progress: number): number {
  const safeTarget = Math.max(0, Math.round(Number.isFinite(target) ? target : 0));
  if (safeTarget === 0) return 0;
  if (!Number.isFinite(progress) || progress <= 0) return 0;
  if (progress >= 1) return safeTarget;
  const eased = 1 - (1 - progress) ** 4;
  return Math.round(safeTarget * eased);
}
