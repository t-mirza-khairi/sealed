"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Briefcase, Camera, ChevronRight, Clock, FileText, Palette, PenTool, Plus } from "lucide-react";
import { CreateBriefModal } from "./CreateBriefModal";
import {
  briefDeadlineChip,
  briefPageNumbers,
  loadBriefsBoard,
  type BriefPage,
} from "./briefModel";
import { STAGE_ACCENTS } from "@/components/stageAccent";
import { formatRupiah } from "@/components/dashboard/dashboardModel";
import type { Category, DashboardBriefItem, Role } from "@/components/dashboard/types";
import { categoryLabel } from "../category/categoryModel";
import { useCategories } from "../category/useCategories";
import { CategoryCombobox } from "../category/CategoryCombobox";

type BriefsBoardProps = {
  role: Role;
  initialBriefPage: BriefPage;
  briefsListAvailable: boolean;
  /** Board tetap ter-mount saat tab lain aktif agar filter, halaman, dan modal tidak hilang. */
  active: boolean;
  /** Naikkan angka untuk membuka modal Posting Brief dari tombol CTA shell. */
  openModalSignal: number;
  /** Total Brief terbaru untuk badge nav dan antrean aksi di shell. */
  onTotalChange: (total: number) => void;
  onBriefCreated: () => void;
  onCreateProject: () => void;
};

/** Papan Brief di `/dashboard?tab=briefs`: filter, paginasi, sinkron URL, banner, dan modal Posting Brief. */
export function BriefsBoard({
  role,
  initialBriefPage,
  briefsListAvailable,
  active,
  openModalSignal,
  onTotalChange,
  onBriefCreated,
  onCreateProject,
}: BriefsBoardProps) {
  const router = useRouter();
  const isFreelancer = role === "freelancer";
  const [categories] = useCategories();
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (openModalSignal > 0 && !isFreelancer) {
      setModalOpen(true);
    }
  }, [openModalSignal, isFreelancer]);
  const [briefPage, setBriefPage] = useState<BriefPage>(initialBriefPage);
  const briefs = briefPage.briefs;
  const [briefCategory, setBriefCategory] = useState<Category | "all">("all");
  const [briefCity, setBriefCity] = useState("");
  const [loadingBriefs, setLoadingBriefs] = useState(false);
  const [briefFilterError, setBriefFilterError] = useState<string | null>(null);
  const [briefBanner, setBriefBanner] = useState<string | null>(null);

  const refreshBriefsBoard = useCallback(
    async (nextCategory: Category | "all", nextCity: string, page = 1) => {
      if (!briefsListAvailable) return;
      setLoadingBriefs(true);
      setBriefFilterError(null);
      const result = await loadBriefsBoard({ category: nextCategory, city: nextCity, page });
      setLoadingBriefs(false);
      if (result.kind === "unauthenticated") {
        router.replace("/login");
        return;
      }
      if (result.kind === "error") {
        setBriefFilterError(result.message);
        return;
      }
      setBriefPage(result.page);
      onTotalChange(result.page.total);
      // replaceState (terintegrasi dengan router Next) agar URL berubah tanpa render ulang server.
      window.history.replaceState(null, "", result.dashboardPath);
    },
    [briefsListAvailable, router, onTotalChange],
  );

  const goToBriefPage = (page: number) =>
    void refreshBriefsBoard(briefCategory, briefCity, page);
  const hasBriefFilter = briefCategory !== "all" || briefCity.trim().length > 0;

  return (
    <>
      {active && (
      <section className="space-y-4">
            {briefBanner && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#27500a]/25 bg-[#eef6e7] px-4 py-3 text-xs font-medium text-[#27500a]"
              >
                <span>{briefBanner}</span>
                <button
                  type="button"
                  onClick={() => setBriefBanner(null)}
                  className="cursor-pointer underline hover:no-underline"
                >
                  Tutup
                </button>
              </div>
            )}

            {briefsListAvailable && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void refreshBriefsBoard(briefCategory, briefCity);
                }}
                className="flex flex-col gap-3 rounded-2xl border border-[#e5e5ea] bg-white p-4 sm:flex-row sm:items-end sm:justify-between"
              >
                <div className="grid flex-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="board-filter-category"
                      className="block text-xs font-semibold text-[#1d1d1f]"
                    >
                      Kategori
                    </label>
                    <CategoryCombobox
                      id="board-filter-category"
                      categories={categories}
                      value={briefCategory}
                      onChange={(next) => {
                        setBriefCategory(next);
                        void refreshBriefsBoard(next, briefCity);
                      }}
                      leading={[{ value: "all", label: "Semua kategori" }]}
                      className="dashboard-ctrl mt-1 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-xs text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="board-filter-city"
                      className="block text-xs font-semibold text-[#1d1d1f]"
                    >
                      Kota
                    </label>
                    <input
                      id="board-filter-city"
                      type="search"
                      value={briefCity}
                      onChange={(e) => setBriefCity(e.target.value)}
                      placeholder="Cari kota (mis. Malang)"
                      className="dashboard-ctrl mt-1 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-xs text-[#1d1d1f] placeholder:text-[#6e6e73] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={loadingBriefs}
                    className="dashboard-ctrl inline-flex cursor-pointer items-center justify-center rounded-lg border border-[#d2d2d7] bg-white px-4 text-xs font-semibold text-[#1d1d1f] hover:bg-[#f5f5f7] disabled:opacity-50"
                  >
                    {loadingBriefs ? "Memuat..." : "Terapkan filter"}
                  </button>
                  {hasBriefFilter && (
                    <button
                      type="button"
                      disabled={loadingBriefs}
                      onClick={() => {
                        setBriefCategory("all");
                        setBriefCity("");
                        void refreshBriefsBoard("all", "");
                      }}
                      className="dashboard-ctrl inline-flex cursor-pointer items-center justify-center rounded-lg px-3 text-xs font-medium text-[#11786c] hover:underline"
                    >
                      Reset
                    </button>
                  )}
                  {!isFreelancer && (
                    <button
                      type="button"
                      onClick={() => setModalOpen(true)}
                      className="dashboard-ctrl inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#158477] px-4 text-xs font-semibold text-white hover:bg-[#11786c]"
                    >
                      <Plus size={15} aria-hidden />
                      Posting Brief baru
                    </button>
                  )}
                </div>
              </form>
            )}

            {briefFilterError && (
              <p
                role="alert"
                className="rounded-xl border border-[#b91c1c]/30 bg-[#fef2f2] px-4 py-2.5 text-xs font-medium text-[#b91c1c]"
              >
                {briefFilterError}
              </p>
            )}

            {briefs.length > 0 ? (
              <div className="dashboard-brief-grid">
                {briefs.map((b) => (
                  <article key={b.id} className="brief-tile-card">
                    <BriefCardIcon key={b.thumbnailUrl ?? b.category} category={b.category} thumbnailUrl={b.thumbnailUrl ?? null} />
                    <Link href={`/briefs/${b.id}`} className="brief-tile-title">
                      {b.title}
                    </Link>
                    <p className="brief-tile-sub" title={`Oleh ${b.clientName} · ${b.city}`}>
                      {b.clientName} · {b.city}
                    </p>
                    <div className="brief-tile-chips">
                      <span className="brief-tile-chip">{categoryLabel(categories, b.category)}</span>
                      <span className={`brief-tile-chip ${b.status === "open" ? "brief-tile-chip-open" : ""}`}>
                        {b.status === "open" ? "Terbuka" : "Tertutup"}
                      </span>
                    </div>
                    <div className="brief-tile-budget">
                      <span>Anggaran</span>
                      <strong className="tabular-nums">{formatRupiah(b.budget)}</strong>
                    </div>
                    <BriefCardFooter brief={b} highlightOffers={!isFreelancer && b.status === "open"} />
                  </article>
                ))}
              </div>
            ) : null}

            {briefPage.pageCount > 1 && (
              <nav
                aria-label="Halaman Papan Brief"
                className="flex flex-wrap items-center justify-center gap-1.5"
              >
                <button
                  type="button"
                  disabled={loadingBriefs || briefPage.page <= 1}
                  onClick={() => goToBriefPage(briefPage.page - 1)}
                  className="inline-flex h-11 cursor-pointer items-center gap-1 rounded-lg border border-[#d2d2d7] bg-white px-3 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight size={14} className="rotate-180" aria-hidden />
                  Sebelumnya
                </button>
                {briefPageNumbers(briefPage.page, briefPage.pageCount).map((n, i) =>
                  n === "gap" ? (
                    <span key={`gap-${i}`} aria-hidden className="px-1 text-xs text-[#6e6e73]">
                      …
                    </span>
                  ) : (
                    <button
                      key={n}
                      type="button"
                      disabled={loadingBriefs}
                      aria-current={n === briefPage.page ? "page" : undefined}
                      aria-label={`Halaman ${n}`}
                      onClick={() => n !== briefPage.page && goToBriefPage(n)}
                      className={`inline-flex size-11 cursor-pointer items-center justify-center rounded-lg text-xs font-semibold tabular-nums disabled:cursor-not-allowed ${
                        n === briefPage.page
                          ? "bg-[#158477] text-white"
                          : "border border-[#d2d2d7] bg-white text-[#1d1d1f] hover:bg-[#f5f5f7]"
                      }`}
                    >
                      {n}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  disabled={loadingBriefs || briefPage.page >= briefPage.pageCount}
                  onClick={() => goToBriefPage(briefPage.page + 1)}
                  className="inline-flex h-11 cursor-pointer items-center gap-1 rounded-lg border border-[#d2d2d7] bg-white px-3 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Berikutnya
                  <ChevronRight size={14} aria-hidden />
                </button>
              </nav>
            )}

            {briefPage.total === 0 && (
              <div className="rounded-2xl border border-dashed border-[#d2d2d7] bg-white p-10 text-center">
                <p className="text-base font-semibold text-[#1d1d1f]">
                  {briefsListAvailable
                    ? hasBriefFilter
                      ? "Tidak ada Brief yang cocok dengan filter."
                      : isFreelancer
                      ? "Belum ada Brief terbuka saat ini."
                      : "Belum ada Brief yang diposting."
                    : "Papan Brief belum aktif di server API ini."}
                </p>
                <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#6e6e73]">
                  {briefsListAvailable
                    ? hasBriefFilter
                      ? "Coba pilih kategori lain atau hapus kata kunci kota."
                      : isFreelancer
                      ? "Brief yang diposting Klien akan tampil di sini agar kamu dapat mengajukan Penawaran."
                      : "Posting Brief pertamamu untuk diperiksa otomatis dan ditawarkan ke Freelancer."
                    : isFreelancer
                    ? "Endpoint Papan Brief & Penawaran (#14/#15) sedang disiapkan backend. Sementara itu, kamu sudah bisa membuat proyek langsung untuk Klien WhatsApp."
                    : "Endpoint daftar Brief belum aktif di server API ini."}
                </p>
                {hasBriefFilter ? (
                  <button
                    type="button"
                    onClick={() => {
                      setBriefCategory("all");
                      setBriefCity("");
                      void refreshBriefsBoard("all", "");
                    }}
                    className="mt-4 inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-[#d2d2d7] bg-white px-5 text-sm font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                  >
                    Reset filter
                  </button>
                ) : isFreelancer ? (
                  <button
                    type="button"
                    onClick={onCreateProject}
                    className="mt-4 inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#158477] px-5 text-sm font-medium text-white hover:bg-[#11786c]"
                  >
                    <Plus size={16} aria-hidden />
                    Proyek baru
                  </button>
                ) : (
                  briefsListAvailable && (
                    <button
                      type="button"
                      onClick={() => setModalOpen(true)}
                      className="mt-4 inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#158477] px-5 text-sm font-medium text-white hover:bg-[#11786c]"
                    >
                      <Plus size={16} aria-hidden />
                      Posting Brief pertama
                    </button>
                  )
                )}
              </div>
            )}
          </section>
      )}

      {!isFreelancer && (
        <CreateBriefModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          onCreated={(item) => {
            setBriefCategory("all");
            setBriefCity("");
            void refreshBriefsBoard("all", "");
            setBriefBanner(`Brief "${item.title}" berhasil diposting ke Papan Brief.`);
            onBriefCreated();
          }}
        />
      )}
    </>
  );
}

// Kategori di luar tiga Kategori awal memakai ikon Briefcase (ADR 0008).
const BRIEF_CATEGORY_ICONS: Partial<Record<string, typeof Palette>> = {
  graphic_design: Palette,
  illustration: PenTool,
  product_photo_editing: Camera,
};

/**
 * Ikon kotak di atas kartu: thumbnail Gambar referensi pertama bila ada,
 * ikon kategori bila tidak ada atau URL-nya kedaluwarsa/gagal dimuat.
 */
function BriefCardIcon({ category, thumbnailUrl }: { category: Category; thumbnailUrl: string | null }) {
  const [failed, setFailed] = useState(false);
  const KnownIcon = BRIEF_CATEGORY_ICONS[category];
  const Icon = KnownIcon ?? Briefcase;
  return (
    <span className={`brief-tile-icon ${KnownIcon ? `brief-tile-icon-${category}` : ""}`} aria-hidden>
      {thumbnailUrl && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element -- presigned URL Garage
        <img src={thumbnailUrl} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <Icon size={20} strokeWidth={1.75} />
      )}
    </span>
  );
}

/** Tanggal hari ini dari browser setelah mount, agar render server (UTC) dan browser (WIB) tidak berbeda. */
function useBrowserToday(): Date | null {
  const [today, setToday] = useState<Date | null>(null);
  useEffect(() => setToday(new Date()), []);
  return today;
}

function BriefCardFooter({ brief, highlightOffers }: { brief: DashboardBriefItem; highlightOffers: boolean }) {
  const today = useBrowserToday();
  const chip = today ? briefDeadlineChip(brief.deadline, today) : null;
  return (
    <div className="brief-tile-footer">
      <span
        className={`brief-tile-offers ${highlightOffers && brief.offerCount > 0 ? "brief-tile-offers-active" : ""}`}
      >
        <FileText size={14} aria-hidden />
        <span className="tabular-nums">{brief.offerCount}</span> {STAGE_ACCENTS.offer.label}
      </span>
      <span
        className={`brief-tile-deadline brief-tile-deadline-${chip?.tone ?? "normal"}`}
        title={`Tenggat ${brief.deadlineLabel}`}
      >
        <Clock size={14} aria-hidden />
        {chip?.label ?? brief.deadlineLabel}
      </span>
    </div>
  );
}
