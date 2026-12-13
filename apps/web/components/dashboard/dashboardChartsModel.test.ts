import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeProjectToItem, summarizeDashboard } from "./dashboardModel.ts";
import {
  buildClientPaymentBars,
  buildClientStatusDonutSlices,
  buildMonthlyRevenueSeries,
  buildStatusDonutSlices,
  computeCountUpValue,
  computeRevenueYAxis,
  formatCompactRupiah,
  formatRupiahNumber,
  parseRupiahNumber,
} from "./dashboardChartsModel.ts";
import type { ProjectApiResponse } from "./types.ts";

function makeProjectWithPayments(
  overrides: Partial<ProjectApiResponse> = {},
): ProjectApiResponse {
  return {
    id: 1,
    name: "Logo Kopi Senja",
    category: "graphic_design",
    client_name: "Rina · Kopi Senja",
    client_whatsapp: null,
    remaining_revision_quota: 1,
    contract: {
      status: "approved",
      price: 2_000_000,
      scope: {
        deliverable: "Logo utama",
        initial_concepts: "2 konsep",
        format: "SVG, PNG",
        revision_quota: "2 Putaran",
        milestones_payment: "50% / 50%",
        deadline: "7 hari",
        exclusions: "Stiker",
        usage_rights: "Komersial setelah lunas",
      },
      milestones: [
        { title: "Konsep", percent: 50 },
        { title: "Final", percent: 50 },
      ],
      revision_quota: 2,
      extra_revision_price: 50_000,
      approved_name: "Rina",
      approved_at: "2026-10-02T08:00:00Z",
    },
    milestones: [
      {
        id: 11,
        title: "Konsep",
        percent: 50,
        status: "approved",
        files: [],
        selected_file_id: 1,
        invoices: [{ id: 101, amount: 1_000_000, status: "paid" }],
        payments: [
          {
            id: 501,
            order_id: "sealed-11-abc",
            amount: 1_000_000,
            qr_url: "https://example.test/qr",
            status: "paid",
            invoice_ids: [101],
            paid_at: "2026-10-15T10:30:00Z",
          },
        ],
      },
      {
        id: 12,
        title: "Final",
        percent: 50,
        status: "approved",
        files: [],
        selected_file_id: null,
        invoices: [{ id: 102, amount: 1_000_000, status: "paid" }],
        payments: [
          {
            id: 502,
            order_id: "sealed-12-def",
            amount: 1_000_000,
            qr_url: "https://example.test/qr2",
            status: "paid",
            invoice_ids: [102],
            // 2026-11-30T18:30:00Z = 2026-12-01 01:30 WIB (masuk bulan Desember WIB)
            paid_at: "2026-11-30T18:30:00Z",
          },
          {
            id: 503,
            order_id: "sealed-12-pending",
            amount: 250_000,
            qr_url: "https://example.test/qr3",
            status: "pending",
            invoice_ids: [],
            paid_at: null,
          },
        ],
      },
    ],
    ...overrides,
  };
}

test("buildMonthlyRevenueSeries buckets real paid payments in WIB over the last 6 months", () => {
  const item = normalizeProjectToItem(makeProjectWithPayments());
  const now = new Date("2026-12-11T14:00:00Z");
  const series = buildMonthlyRevenueSeries([item], { now });

  assert.equal(series.length, 6);
  assert.deepEqual(
    series.map((p) => p.shortLabel),
    ["Jul", "Agu", "Sep", "Okt", "Nov", "Des"],
  );
  assert.equal(series[0].amount, 0);
  assert.equal(series[3].shortLabel, "Okt");
  assert.equal(series[3].amount, 1_000_000);
  assert.equal(series[3].paymentCount, 1);
  // Pembayaran 2026-11-30T18:30:00Z = 2026-12-01 WIB masuk Desember, pending diabaikan
  assert.equal(series[4].amount, 0);
  assert.equal(series[5].shortLabel, "Des");
  assert.equal(series[5].amount, 1_000_000);
  assert.equal(series[5].paymentCount, 1);
  assert.equal(series[5].isCurrentMonth, true);
});

test("buildMonthlyRevenueSeries handles year rollover and ignores out-of-window payments", () => {
  const oldProject = normalizeProjectToItem(
    makeProjectWithPayments({
      id: 2,
      milestones: [
        {
          id: 21,
          title: "Konsep",
          percent: 100,
          status: "approved",
          files: [],
          selected_file_id: null,
          invoices: [{ id: 201, amount: 750_000, status: "paid" }],
          payments: [
            {
              id: 601,
              order_id: "sealed-21-old",
              amount: 750_000,
              qr_url: "https://example.test/old",
              status: "paid",
              invoice_ids: [201],
              paid_at: "2026-01-10T05:00:00Z",
            },
          ],
        },
      ],
    }),
  );

  const series = buildMonthlyRevenueSeries([oldProject], {
    now: new Date("2027-02-15T05:00:00Z"),
  });
  assert.deepEqual(
    series.map((p) => `${p.shortLabel} ${p.year}`),
    ["Sep 2026", "Okt 2026", "Nov 2026", "Des 2026", "Jan 2027", "Feb 2027"],
  );
  assert.equal(series.every((p) => p.amount === 0), true);
});

test("normalizeProjectToItem falls back to contract.approved_at for uncovered paid invoices without payment records", () => {
  const legacy = normalizeProjectToItem(
    makeProjectWithPayments({
      milestones: [
        {
          id: 31,
          title: "Konsep",
          percent: 100,
          status: "approved",
          files: [],
          selected_file_id: null,
          invoices: [{ id: 301, amount: 600_000, status: "paid" }],
        },
      ],
    }),
  );

  assert.equal(legacy.paidPayments.length, 1);
  assert.equal(legacy.paidPayments[0].amount, 600_000);
  assert.equal(legacy.revisionsUsed, 1);

  const series = buildMonthlyRevenueSeries([legacy], {
    now: new Date("2026-12-11T14:00:00Z"),
  });
  const oct = series.find((p) => p.shortLabel === "Okt");
  assert.equal(oct?.amount, 600_000);
});

test("computeRevenueYAxis and formatCompactRupiah produce clean 5-tick Indonesian labels", () => {
  const emptySeries = buildMonthlyRevenueSeries([], {
    now: new Date("2026-12-11T14:00:00Z"),
  });
  const scale = computeRevenueYAxis(emptySeries, 3_000_000);
  assert.equal(scale.yMax, 3_000_000);
  assert.deepEqual(
    scale.ticks.map(formatCompactRupiah),
    ["0", "750 rb", "1,5 jt", "2,3 jt", "3 jt"],
  );

  const highSeries = emptySeries.map((p, idx) =>
    idx === 5 ? { ...p, amount: 4_200_000 } : p,
  );
  const raised = computeRevenueYAxis(highSeries, 3_000_000);
  assert.ok(raised.yMax >= 4_200_000);
  assert.equal(raised.ticks.length, 5);
  assert.equal(raised.ticks[0], 0);
  assert.equal(raised.ticks[4], raised.yMax);

  assert.equal(formatRupiahNumber(3_000_000), "3.000.000");
  assert.equal(parseRupiahNumber("3.000.000"), 3_000_000);
  assert.equal(parseRupiahNumber("Rp 1.250.000"), 1_250_000);
  assert.equal(parseRupiahNumber(""), 0);
});

test("buildStatusDonutSlices computes exact fractions summing to 1 and handles zero projects", () => {
  const emptySummary = summarizeDashboard([]);
  const emptyDonut = buildStatusDonutSlices(emptySummary, "freelancer");
  assert.equal(emptyDonut.total, 0);
  assert.equal(emptyDonut.slices.length, 4);
  assert.equal(emptyDonut.slices.every((s) => s.fraction === 0), true);

  const pDraft = normalizeProjectToItem(
    makeProjectWithPayments({
      id: 1,
      contract: { ...makeProjectWithPayments().contract, status: "draft" },
      milestones: undefined,
    }),
  );
  const pSent = normalizeProjectToItem(
    makeProjectWithPayments({
      id: 2,
      contract: { ...makeProjectWithPayments().contract, status: "sent" },
      milestones: undefined,
    }),
  );
  const pProgress = normalizeProjectToItem(
    makeProjectWithPayments({
      id: 3,
      milestones: [
        {
          id: 31,
          title: "Konsep",
          percent: 100,
          status: "in_progress",
          files: [],
          selected_file_id: null,
          invoices: [],
        },
      ],
    }),
  );
  const pDone = normalizeProjectToItem(makeProjectWithPayments({ id: 4 }));

  const summary = summarizeDashboard([pDraft, pSent, pProgress, pDone]);
  const donut = buildStatusDonutSlices(summary, "freelancer");

  assert.equal(donut.total, 4);
  assert.deepEqual(
    donut.slices.map((s) => ({ label: s.label, count: s.count, fraction: s.fraction })),
    [
      { label: "Draft Kontrak", count: 1, fraction: 0.25 },
      { label: "Menunggu Klien", count: 1, fraction: 0.25 },
      { label: "Milestone Berjalan", count: 1, fraction: 0.25 },
      { label: "Selesai & Lunas", count: 1, fraction: 0.25 },
    ],
  );
  assert.equal(donut.slices[0].startFraction, 0);
  assert.equal(donut.slices[3].startFraction, 0.75);
});

test("computeCountUpValue animates monotonically from 0 to exact target", () => {
  assert.equal(computeCountUpValue(2_000_000, 0), 0);
  assert.equal(computeCountUpValue(2_000_000, -0.5), 0);
  const mid = computeCountUpValue(2_000_000, 0.5);
  assert.ok(mid > 0 && mid < 2_000_000);
  assert.equal(computeCountUpValue(2_000_000, 1), 2_000_000);
  assert.equal(computeCountUpValue(2_000_000, 1.5), 2_000_000);
  assert.equal(computeCountUpValue(0, 0.5), 0);
});

test("buildClientStatusDonutSlices groups projects by what the Klien must do", () => {
  const base = normalizeProjectToItem(makeProjectWithPayments());
  const projects = [
    { ...base, id: 1, isUnlocked: true, needsClientAction: false },
    { ...base, id: 2, isUnlocked: false, needsClientAction: true },
    { ...base, id: 3, isUnlocked: false, needsClientAction: false, contractStatus: "draft" as const },
    { ...base, id: 4, isUnlocked: false, needsClientAction: false, contractStatus: "approved" as const },
    { ...base, id: 5, isUnlocked: false, needsClientAction: false, contractStatus: "approved" as const },
  ];
  const donut = buildClientStatusDonutSlices(projects);
  const counts = Object.fromEntries(donut.slices.map((s) => [s.label, s.count]));
  assert.equal(donut.total, 5);
  assert.deepEqual(counts, {
    "Perlu tindakanmu": 1,
    "Kontrak disiapkan": 1,
    "Dikerjakan Freelancer": 2,
    "Selesai & Lunas": 1,
  });
  assert.equal(buildClientStatusDonutSlices([]).total, 0);
});

test("buildClientPaymentBars splits paid, unpaid, unbilled and puts unpaid first", () => {
  const base = normalizeProjectToItem(makeProjectWithPayments());
  const bars = buildClientPaymentBars([
    { ...base, id: 1, name: "Lunas", price: 1_000_000, paidAmount: 1_000_000, unpaidAmount: 0 },
    { ...base, id: 2, name: "Ada Tagihan", price: 2_000_000, paidAmount: 500_000, unpaidAmount: 500_000 },
    // Tagihan Paket Revisi melebihi harga Kontrak.
    { ...base, id: 3, name: "Lebih", price: 1_000_000, paidAmount: 1_000_000, unpaidAmount: 200_000 },
  ]);
  assert.deepEqual(bars.map((b) => b.name), ["Ada Tagihan", "Lebih", "Lunas"]);
  assert.deepEqual(
    { total: bars[0].total, unbilled: bars[0].unbilled, paidPercent: bars[0].paidPercent },
    { total: 2_000_000, unbilled: 1_000_000, paidPercent: 25 },
  );
  assert.equal(bars[1].total, 1_200_000);
  assert.equal(bars[1].unbilled, 0);
  assert.equal(buildClientPaymentBars([base, base, base, base, base, base]).length, 5);
});
