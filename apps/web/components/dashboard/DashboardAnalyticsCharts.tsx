"use client";

import { useEffect, useMemo, useState } from "react";
import { formatPercentId, formatRupiah } from "./dashboardModel";
import {
  DEFAULT_MONTHLY_TARGET,
  buildMonthlyRevenueSeries,
  buildStatusDonutSlices,
  computeRevenueYAxis,
  formatCompactRupiah,
  formatRupiahNumber,
  parseRupiahNumber,
  type StatusDonutSlice,
} from "./dashboardChartsModel";
import type {
  DashboardMetrics,
  DashboardProjectItem,
  DashboardStatusFilter,
  Role,
} from "./types";

type DashboardAnalyticsChartsProps = {
  userId: number;
  role: Role;
  projects: DashboardProjectItem[];
  metrics: DashboardMetrics;
  referenceDateIso: string;
  onSelectFilter: (filter: DashboardStatusFilter) => void;
};

const VIEWBOX_WIDTH = 680;
const VIEWBOX_HEIGHT = 228;
const PLOT_LEFT = 58;
const PLOT_RIGHT = 656;
const PLOT_TOP = 20;
const PLOT_BOTTOM = 182;
const PLOT_HEIGHT = PLOT_BOTTOM - PLOT_TOP;
const PLOT_INSET_X = 14;

const DONUT_SIZE = 128;
const DONUT_CENTER = DONUT_SIZE / 2;
const DONUT_RADIUS = 45;
const DONUT_STROKE = 17;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

function readStoredMonthlyTarget(storageKey: string): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw === null) return null;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredMonthlyTarget(storageKey: string, value: number): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey, String(Math.max(0, Math.floor(value))));
  } catch {
    // Abaikan kuota penuh atau mode privat browser
  }
}

export function DashboardAnalyticsCharts({
  userId,
  role,
  projects,
  metrics,
  referenceDateIso,
  onSelectFilter,
}: DashboardAnalyticsChartsProps) {
  const isFreelancer = role === "freelancer";
  const targetStorageKey = `sealed.dashboard.monthlyTarget.${userId}`;

  const [monthlyTarget, setMonthlyTarget] = useState<number>(DEFAULT_MONTHLY_TARGET);
  const [targetInput, setTargetInput] = useState<string>(
    formatRupiahNumber(DEFAULT_MONTHLY_TARGET),
  );
  const [hoveredMonthKey, setHoveredMonthKey] = useState<string | null>(null);
  const [hoveredStatusKey, setHoveredStatusKey] = useState<StatusDonutSlice["key"] | null>(
    null,
  );

  useEffect(() => {
    const stored = readStoredMonthlyTarget(targetStorageKey);
    if (stored !== null) {
      setMonthlyTarget(stored);
      setTargetInput(formatRupiahNumber(stored));
    }
  }, [targetStorageKey]);

  const referenceDate = useMemo(() => {
    const ms = Date.parse(referenceDateIso);
    return Number.isFinite(ms) ? new Date(ms) : new Date();
  }, [referenceDateIso]);

  const series = useMemo(
    () => buildMonthlyRevenueSeries(projects, { now: referenceDate }),
    [projects, referenceDate],
  );

  const yAxis = useMemo(
    () => computeRevenueYAxis(series, monthlyTarget),
    [series, monthlyTarget],
  );

  const donut = useMemo(
    () => buildStatusDonutSlices(metrics, role),
    [metrics, role],
  );

  const chartPoints = useMemo(() => {
    const usableWidth = PLOT_RIGHT - PLOT_LEFT - PLOT_INSET_X * 2;
    const count = Math.max(series.length, 1);
    return series.map((point, index) => {
      const ratioX = count > 1 ? index / (count - 1) : 0.5;
      const x = PLOT_LEFT + PLOT_INSET_X + ratioX * usableWidth;
      const ratioY = yAxis.yMax > 0 ? Math.min(1, point.amount / yAxis.yMax) : 0;
      const y = PLOT_BOTTOM - ratioY * PLOT_HEIGHT;
      return { ...point, x, y };
    });
  }, [series, yAxis.yMax]);

  const polylinePoints = chartPoints.map((pt) => `${pt.x},${pt.y}`).join(" ");
  const targetY =
    monthlyTarget > 0 && yAxis.yMax > 0
      ? PLOT_BOTTOM - Math.min(1, monthlyTarget / yAxis.yMax) * PLOT_HEIGHT
      : null;

  const firstPointX = chartPoints[0]?.x ?? PLOT_LEFT;
  const lastPointX = chartPoints[chartPoints.length - 1]?.x ?? PLOT_RIGHT;

  const activePoint = hoveredMonthKey
    ? chartPoints.find((pt) => pt.key === hoveredMonthKey) ?? null
    : null;
  const activeStatusSlice = hoveredStatusKey
    ? donut.slices.find((s) => s.key === hoveredStatusKey) ?? null
    : null;

  function handleTargetChange(rawValue: string) {
    const parsed = parseRupiahNumber(rawValue);
    setMonthlyTarget(parsed);
    setTargetInput(rawValue.trim() === "" ? "" : formatRupiahNumber(parsed));
    writeStoredMonthlyTarget(targetStorageKey, parsed);
  }

  function handleTargetBlur() {
    setTargetInput(formatRupiahNumber(monthlyTarget));
  }

  const revenueTitle = isFreelancer ? "Pendapatan per Bulan" : "Pembayaran per Bulan";
  const revenueSubtitle = isFreelancer
    ? "Realisasi pemasukan dari seluruh proyek"
    : "Realisasi Pembayaran Tagihan dari seluruh proyek";

  return (
    <div className="dashboard-charts-grid grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      {/* Kartu 1: Grafik Garis Pendapatan / Pembayaran per Bulan */}
      <section
        aria-labelledby="card-revenue-heading"
        className="min-w-0 rounded-2xl border border-[#ececf0] bg-white p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 id="card-revenue-heading" className="text-[15px] font-semibold text-[#1d1d1f]">
              {revenueTitle}
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#6e6e73]">{revenueSubtitle}</p>
          </div>

          <div className="flex flex-col items-start gap-2 sm:items-end">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-9 items-center rounded-lg border border-[#e5e5ea] bg-[#fbfbfd] px-3 text-xs font-medium text-[#48484d]">
                6 bulan terakhir
              </span>

              <div className="flex h-9 items-center gap-2 rounded-lg border border-[#d2d2d7] bg-white px-3 transition-colors focus-within:border-[#158477] focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-[#158477]">
                <label
                  htmlFor="dashboard-monthly-target"
                  className="text-xs font-medium whitespace-nowrap text-[#6e6e73] select-none"
                >
                  Target Rp
                </label>
                <input
                  id="dashboard-monthly-target"
                  type="text"
                  inputMode="numeric"
                  value={targetInput}
                  onChange={(e) => handleTargetChange(e.target.value)}
                  onBlur={handleTargetBlur}
                  aria-label="Target bulanan dalam rupiah"
                  className="w-[84px] bg-transparent text-right text-xs font-semibold tabular-nums text-[#1d1d1f] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[11.5px] text-[#6e6e73]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-[2.5px] w-4 rounded-full bg-[#158477]" aria-hidden />
                Realisasi
              </span>
              {monthlyTarget > 0 && (
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <span
                    className="w-4 border-t-[1.5px] border-dashed border-[#a1a1aa]"
                    aria-hidden
                  />
                  Target {formatCompactRupiah(monthlyTarget)}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="relative pt-1">
          <svg
            viewBox={`0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
            role="img"
            aria-label={`${revenueTitle} selama 6 bulan terakhir`}
            className="block h-auto w-full overflow-visible select-none"
          >
            {/* Garis bantu horizontal & label sumbu Y */}
            {yAxis.ticks.map((tickVal) => {
              const y =
                yAxis.yMax > 0
                  ? PLOT_BOTTOM - (tickVal / yAxis.yMax) * PLOT_HEIGHT
                  : PLOT_BOTTOM;
              return (
                <g key={tickVal}>
                  <line
                    x1={PLOT_LEFT}
                    y1={y}
                    x2={PLOT_RIGHT}
                    y2={y}
                    stroke="#ececf0"
                    strokeWidth={1}
                    strokeDasharray="4 6"
                  />
                  <text
                    x={0}
                    y={y + 4}
                    textAnchor="start"
                    fill="#6e6e73"
                    fontSize={12}
                    fontWeight={500}
                    style={{ fontVariantNumeric: "tabular-nums" }}
                  >
                    {formatCompactRupiah(tickVal)}
                  </text>
                </g>
              );
            })}

            {/* Garis referensi Target bulanan */}
            {targetY !== null && (
              <line
                x1={firstPointX}
                y1={targetY}
                x2={lastPointX}
                y2={targetY}
                stroke="#9ca3af"
                strokeWidth={1.75}
                strokeLinecap="round"
              />
            )}

            {/* Garis realisasi bulanan */}
            <polyline
              points={polylinePoints}
              fill="none"
              stroke="#158477"
              strokeWidth={2.75}
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Titik data per bulan & label sumbu X */}
            {chartPoints.map((pt) => {
              const isHighlighted = pt.key === hoveredMonthKey;
              const radius = isHighlighted ? 6.5 : pt.isCurrentMonth ? 6 : 5;
              return (
                <g key={pt.key}>
                  <text
                    x={pt.x}
                    y={PLOT_BOTTOM + 30}
                    textAnchor="middle"
                    fill={pt.isCurrentMonth || isHighlighted ? "#11786c" : "#6e6e73"}
                    fontSize={12.5}
                    fontWeight={pt.isCurrentMonth || isHighlighted ? 700 : 500}
                  >
                    {pt.shortLabel}
                  </text>

                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={radius}
                    fill="#ffffff"
                    stroke="#158477"
                    strokeWidth={2.75}
                  />

                  {/* Area interaksi sentuh/hover/keyboard */}
                  <g
                    role="button"
                    tabIndex={0}
                    aria-label={`${pt.fullLabel}: ${formatRupiah(pt.amount)}, ${pt.paymentCount} Pembayaran lunas`}
                    onMouseEnter={() => setHoveredMonthKey(pt.key)}
                    onMouseLeave={() =>
                      setHoveredMonthKey((cur) => (cur === pt.key ? null : cur))
                    }
                    onFocus={() => setHoveredMonthKey(pt.key)}
                    onBlur={() =>
                      setHoveredMonthKey((cur) => (cur === pt.key ? null : cur))
                    }
                    className="cursor-pointer focus:outline-none"
                  >
                    <circle cx={pt.x} cy={pt.y} r={20} fill="transparent" />
                  </g>
                </g>
              );
            })}

            {/* Tooltip saat titik bulan disorot */}
            {activePoint && (() => {
              const tooltipWidth = 176;
              const tooltipHeight = 46;
              const rawX = activePoint.x - tooltipWidth / 2;
              const clampedX = Math.max(
                PLOT_LEFT,
                Math.min(PLOT_RIGHT - tooltipWidth, rawX),
              );
              const showBelow = activePoint.y < PLOT_TOP + tooltipHeight + 14;
              const tooltipY = showBelow
                ? activePoint.y + 14
                : activePoint.y - tooltipHeight - 12;

              return (
                <g pointerEvents="none">
                  <rect
                    x={clampedX}
                    y={tooltipY}
                    width={tooltipWidth}
                    height={tooltipHeight}
                    rx={8}
                    fill="#1d1d1f"
                  />
                  <text
                    x={clampedX + 12}
                    y={tooltipY + 18}
                    fill="#aaaaaa"
                    fontSize={11}
                    fontWeight={500}
                  >
                    {activePoint.fullLabel} · {activePoint.paymentCount} lunas
                  </text>
                  <text
                    x={clampedX + 12}
                    y={tooltipY + 35}
                    fill="#f5f5f7"
                    fontSize={12.5}
                    fontWeight={700}
                    style={{ fontVariantNumeric: "tabular-nums" }}
                  >
                    {formatRupiah(activePoint.amount)}
                  </text>
                </g>
              );
            })()}
          </svg>

          <ul className="sr-only">
            {series.map((pt) => (
              <li key={pt.key}>
                {pt.fullLabel}: {formatRupiah(pt.amount)} ({pt.paymentCount} Pembayaran lunas)
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Kartu 2: Grafik Donat Status Proyek */}
      <section
        aria-labelledby="card-status-heading"
        className="min-w-0 rounded-2xl border border-[#ececf0] bg-white p-5"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 id="card-status-heading" className="text-[15px] font-semibold text-[#1d1d1f]">
              Status Proyek
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#6e6e73]">
              Distribusi status proyek saat ini
            </p>
          </div>
          <span className="shrink-0 rounded-lg bg-[#f5f5f7] px-2.5 py-1 text-xs font-semibold tabular-nums text-[#48484d]">
            {donut.total} proyek
          </span>
        </div>

        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center 2xl:gap-5">
          {/* Ring Donat SVG */}
          <div className="relative size-[112px] shrink-0 2xl:size-[124px]">
            <svg
              viewBox={`0 0 ${DONUT_SIZE} ${DONUT_SIZE}`}
              role="img"
              aria-label={`Distribusi ${donut.total} proyek berdasarkan status`}
              className="size-full"
            >
              <circle
                cx={DONUT_CENTER}
                cy={DONUT_CENTER}
                r={DONUT_RADIUS}
                fill="none"
                stroke="#ececf0"
                strokeWidth={DONUT_STROKE}
              />

              {donut.total > 0 &&
                donut.slices
                  .filter((slice) => slice.count > 0)
                  .map((slice) => {
                    const segLength = slice.fraction * DONUT_CIRCUMFERENCE;
                    const offset = slice.startFraction * DONUT_CIRCUMFERENCE;
                    const dimmed =
                      hoveredStatusKey !== null && hoveredStatusKey !== slice.key;
                    const active = hoveredStatusKey === slice.key;
                    return (
                      <circle
                        key={slice.key}
                        cx={DONUT_CENTER}
                        cy={DONUT_CENTER}
                        r={DONUT_RADIUS}
                        fill="none"
                        stroke={slice.color}
                        strokeWidth={active ? DONUT_STROKE + 2 : DONUT_STROKE}
                        strokeDasharray={`${segLength} ${DONUT_CIRCUMFERENCE}`}
                        strokeDashoffset={-offset}
                        transform={`rotate(-90 ${DONUT_CENTER} ${DONUT_CENTER})`}
                        opacity={dimmed ? 0.4 : 1}
                        onClick={() => onSelectFilter(slice.targetFilter)}
                        onMouseEnter={() => setHoveredStatusKey(slice.key)}
                        onMouseLeave={() => setHoveredStatusKey(null)}
                        className="cursor-pointer transition-opacity motion-reduce:transition-none"
                      >
                        <title>
                          {slice.label}: {slice.count} proyek ({formatPercentId(slice.percent)})
                        </title>
                      </circle>
                    );
                  })}
            </svg>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[24px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[#1d1d1f] 2xl:text-[26px]">
                {activeStatusSlice ? activeStatusSlice.count : donut.total}
              </span>
              <span className="mt-1 text-[11px] font-medium text-[#6e6e73] tabular-nums">
                {activeStatusSlice ? formatPercentId(activeStatusSlice.percent) : "proyek"}
              </span>
            </div>
          </div>

          {/* Legenda Interaktif 4 Status */}
          <div className="w-full min-w-0 flex-1 space-y-1">
            {donut.slices.map((slice) => {
              const isHighlighted = hoveredStatusKey === slice.key;
              return (
                <button
                  key={slice.key}
                  type="button"
                  onClick={() => onSelectFilter(slice.targetFilter)}
                  onMouseEnter={() => setHoveredStatusKey(slice.key)}
                  onMouseLeave={() => setHoveredStatusKey(null)}
                  onFocus={() => setHoveredStatusKey(slice.key)}
                  onBlur={() => setHoveredStatusKey(null)}
                  className={`flex min-h-8 w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#158477] ${
                    isHighlighted ? "bg-[#f5f5f7]" : "hover:bg-[#f5f5f7]"
                  }`}
                >
                  <span className="inline-flex min-w-0 items-center gap-2 text-[12px] text-[#48484d] 2xl:text-[12.5px]">
                    <span
                      className="size-2 shrink-0 rounded-[3px]"
                      style={{ backgroundColor: slice.color }}
                      aria-hidden
                    />
                    <span className="truncate">{slice.label}</span>
                  </span>
                  <span
                    className={`shrink-0 text-[12px] tabular-nums 2xl:text-[12.5px] ${
                      slice.count === 0
                        ? "font-medium text-[#6e6e73]"
                        : "font-bold text-[#1d1d1f]"
                    }`}
                  >
                    {slice.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
