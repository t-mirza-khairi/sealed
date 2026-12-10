"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  RefreshCw,
  Send,
  Sparkles,
} from "lucide-react";
import {
  CATEGORY_LABELS,
  extractApiErrorMessage,
  formatRupiah,
} from "../dashboard/dashboardModel";
import type { CurrentUser } from "../dashboard/types";
import { STAGE_ACCENTS } from "../stageAccent";
import {
  MISSING_ITEM_META,
  formatBriefDeadlineLabel,
  formatMissingChecklistSummary,
  isImagePortfolioUrl,
  validateOfferInput,
  type BriefDetailApiResponse,
  type OfferApiResponse,
  type OfferFormField,
  type SelectOfferApiResponse,
} from "./briefModel";

type BriefDetailWorkspaceProps = {
  user: CurrentUser;
  initialBrief: BriefDetailApiResponse;
};

const FIELD_CLASS =
  "mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]";

function PortfolioPreview({ url }: { url: string }) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = isImagePortfolioUrl(url) && !imgFailed;

  return (
    <div className="space-y-2">
      {showImage && (
        <div className="overflow-hidden rounded-lg border border-[#e5e5ea] bg-[#fbfbfd]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt="Pratinjau portofolio Freelancer"
            onError={() => setImgFailed(true)}
            className="h-36 w-full object-cover"
          />
        </div>
      )}
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex max-w-full items-center gap-1.5 text-xs font-medium text-[#11786c] underline hover:no-underline"
      >
        <ExternalLink size={13} className="shrink-0" aria-hidden />
        <span className="truncate">{url}</span>
      </a>
    </div>
  );
}

export function BriefDetailWorkspace({
  user,
  initialBrief,
}: BriefDetailWorkspaceProps) {
  const router = useRouter();
  const isFreelancer = user.role === "freelancer";

  const [brief, setBrief] = useState<BriefDetailApiResponse>(initialBrief);
  const [showOfferForm, setShowOfferForm] = useState(false);

  const [price, setPrice] = useState(String(initialBrief.budget));
  const [durationDays, setDurationDays] = useState("7");
  const [revisionQuota, setRevisionQuota] = useState("3");
  const [extraRevisionPrice, setExtraRevisionPrice] = useState("50000");
  const [note, setNote] = useState("");
  const [portfolioUrl, setPortfolioUrl] = useState("");

  const [submittingOffer, setSubmittingOffer] = useState(false);
  const [offerFormError, setOfferFormError] = useState<string | null>(null);
  const [offerFieldErrors, setOfferFieldErrors] = useState<
    Partial<Record<OfferFormField, string>>
  >({});

  const [selectingOfferId, setSelectingOfferId] = useState<number | null>(null);
  const [selectError, setSelectError] = useState<string | null>(null);

  async function reloadBriefDetail() {
    try {
      const res = await fetch(`/api/briefs/${brief.id}`, { cache: "no-store" });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      if (!res.ok) return;
      const fresh = (await res.json().catch(() => null)) as BriefDetailApiResponse | null;
      if (fresh && "id" in fresh) {
        setBrief(fresh);
      }
    } catch {
      // Abaikan kegagalan muat ulang sementara
    }
  }

  async function handleSubmitOffer(e: React.FormEvent) {
    e.preventDefault();
    if (submittingOffer) return;

    setOfferFormError(null);
    setOfferFieldErrors({});

    const validation = validateOfferInput({
      price,
      duration_days: durationDays,
      revision_quota: revisionQuota,
      extra_revision_price: extraRevisionPrice,
      note,
      portfolio_url: portfolioUrl,
    });
    if (!validation.ok) {
      setOfferFieldErrors(validation.fieldErrors);
      setOfferFormError(validation.message);
      return;
    }

    setSubmittingOffer(true);
    try {
      const res = await fetch(`/api/briefs/${brief.id}/offers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validation.payload),
      });

      if (res.status === 401) {
        router.push("/login");
        return;
      }

      const body = (await res.json().catch(() => null)) as
        | OfferApiResponse
        | { message?: string }
        | null;

      if (!res.ok || !body || !("id" in body)) {
        if (res.status === 409) {
          await reloadBriefDetail();
        }
        setOfferFormError(extractApiErrorMessage(body, "Gagal mengirim Penawaran."));
        return;
      }

      setBrief((prev) => ({
        ...prev,
        offer_count: prev.offer_count + 1,
        my_offer: body,
      }));
      setShowOfferForm(false);
    } catch {
      setOfferFormError("Gagal terhubung ke server API.");
    } finally {
      setSubmittingOffer(false);
    }
  }

  async function handleSelectOffer(offerId: number) {
    if (selectingOfferId !== null) return;
    setSelectError(null);
    setSelectingOfferId(offerId);

    try {
      const res = await fetch(`/api/briefs/${brief.id}/offers/${offerId}/select`, {
        method: "POST",
      });

      if (res.status === 401) {
        router.push("/login");
        return;
      }

      const body = (await res.json().catch(() => null)) as
        | SelectOfferApiResponse
        | { message?: string }
        | null;

      if (!res.ok || !body || !("client_link" in body)) {
        if (res.status === 409) {
          await reloadBriefDetail();
        }
        setSelectError(extractApiErrorMessage(body, "Gagal memilih Penawaran."));
        return;
      }

      router.push(body.client_link);
    } catch {
      setSelectError("Gagal terhubung ke server API.");
    } finally {
      setSelectingOfferId(null);
    }
  }

  const deadlineLabel = formatBriefDeadlineLabel(brief.deadline);
  const categoryLabel = CATEGORY_LABELS[brief.category] ?? brief.category;

  return (
    <div className="space-y-6">
      {/* Ringkasan Brief */}
      <article
        className={`overflow-hidden rounded-2xl border border-[#e5e5ea] bg-white ${STAGE_ACCENTS.brief.accentBorderClass}`}
      >
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e5ea] px-6 py-3 ${STAGE_ACCENTS.brief.headerTintClass}`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${STAGE_ACCENTS.brief.badgeClass}`}
            >
              {STAGE_ACCENTS.brief.label}
            </span>
            <span className="text-xs font-medium text-[#48484d]">{categoryLabel}</span>
          </div>
          <span
            className={`rounded-full border px-3 py-0.5 text-xs font-medium ${
              brief.status === "open"
                ? "border-[#27500a]/25 bg-[#eef6e7] text-[#27500a]"
                : "border-[#d2d2d7] bg-white text-[#48484d]"
            }`}
          >
            {brief.status === "open" ? "Terbuka" : "Tertutup"}
          </span>
        </div>

        <div className="space-y-5 p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#1d1d1f]">
                {brief.title}
              </h1>
              <p className="text-xs text-[#6e6e73]">Diposting oleh {brief.client_name}</p>
            </div>
            <div className="rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] px-4 py-2.5 sm:text-right">
              <p className="text-[11px] font-medium text-[#6e6e73]">Anggaran Klien</p>
              <p className="text-lg font-bold tabular-nums text-[#1d1d1f]">
                {formatRupiah(brief.budget)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 border-y border-[#f0f0f3] py-3 text-xs text-[#48484d]">
            <span className="inline-flex items-center gap-1.5">
              <MapPin size={14} className="text-[#6e6e73]" aria-hidden />
              {brief.city}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock size={14} className="text-[#6e6e73]" aria-hidden />
              Tenggat {deadlineLabel}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium tabular-nums ${STAGE_ACCENTS.offer.badgeClass}`}
            >
              {brief.offer_count} {STAGE_ACCENTS.offer.label}
            </span>
          </div>

          <div className="space-y-2">
            <h2 className="text-xs font-semibold tracking-wide text-[#6e6e73] uppercase">
              Deskripsi kebutuhan
            </h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-[#1d1d1f]">
              {brief.description}
            </p>
          </div>

          {brief.missing_items.length > 0 && (
            <div className="rounded-xl border border-stage-brief-accent/50 bg-stage-brief-tint px-4 py-3 text-xs">
              <p className="flex items-center gap-1.5 font-semibold text-[#1d1d1f]">
                <Sparkles size={14} className="text-[#8a5b24]" aria-hidden />
                {formatMissingChecklistSummary(brief.missing_items)}
              </p>
              <p className="mt-1 text-[#48484d]">
                Butir yang belum tertulis di Brief ({brief.missing_items.map((k) => MISSING_ITEM_META[k]?.label ?? k).join(", ")}) dapat diperjelas lewat Penawaran dan draft Kontrak.
              </p>
            </div>
          )}
        </div>
      </article>

      {/* Sisi Freelancer: Ajukan Penawaran / Status Penawaran */}
      {isFreelancer && (
        <section
          aria-labelledby="freelancer-offer-heading"
          className={`rounded-2xl border border-[#e5e5ea] bg-white p-6 ${STAGE_ACCENTS.offer.accentBorderClass}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="freelancer-offer-heading" className="text-base font-semibold text-[#1d1d1f]">
                Penawaran Freelancer
              </h2>
              <p className="mt-0.5 text-xs text-[#6e6e73]">
                {brief.my_offer
                  ? "Penawaranmu sudah dikirim dan hanya dapat dilihat oleh pemilik Brief."
                  : brief.status === "open"
                  ? "Ajukan harga, durasi pengerjaan, kuota Putaran, dan portofolio relevan."
                  : "Brief ini sudah tertutup dan tidak lagi menerima Penawaran baru."}
              </p>
            </div>

            {brief.status === "open" && !brief.my_offer && !showOfferForm && (
              <button
                type="button"
                onClick={() => setShowOfferForm(true)}
                className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#158477] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#11786c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477]"
              >
                <Send size={15} aria-hidden />
                Ajukan penawaran
              </button>
            )}
          </div>

          {brief.my_offer && (
            <div className="mt-5 rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e5ea] pb-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#27500a]">
                  <CheckCircle2 size={15} aria-hidden />
                  Penawaranmu telah tercatat
                </span>
                <span className="text-base font-bold tabular-nums text-[#1d1d1f]">
                  {formatRupiah(brief.my_offer.price)}
                </span>
              </div>

              <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-3">
                <div>
                  <dt className="text-[#6e6e73]">Durasi pengerjaan</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-[#1d1d1f]">
                    {brief.my_offer.duration_days} hari
                  </dd>
                </div>
                <div>
                  <dt className="text-[#6e6e73]">Kuota Putaran</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-[#1d1d1f]">
                    {brief.my_offer.revision_quota} Putaran
                  </dd>
                </div>
                <div>
                  <dt className="text-[#6e6e73]">Putaran tambahan</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-[#1d1d1f]">
                    {formatRupiah(brief.my_offer.extra_revision_price)}/Putaran
                  </dd>
                </div>
              </dl>

              <div className="mt-4 space-y-2 border-t border-[#e5e5ea] pt-3 text-xs">
                <div>
                  <p className="font-medium text-[#6e6e73]">Catatan</p>
                  <p className="mt-0.5 whitespace-pre-line text-[#1d1d1f]">
                    {brief.my_offer.note}
                  </p>
                </div>
                <div>
                  <p className="font-medium text-[#6e6e73]">Portofolio</p>
                  <div className="mt-1">
                    <PortfolioPreview url={brief.my_offer.portfolio_url} />
                  </div>
                </div>
              </div>
            </div>
          )}

          {brief.status === "open" && !brief.my_offer && showOfferForm && (
            <form onSubmit={handleSubmitOffer} className="mt-5 space-y-4 border-t border-[#e5e5ea] pt-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="offer-price" className="block text-xs font-semibold text-[#1d1d1f]">
                    Harga total (Rp)
                  </label>
                  <input
                    id="offer-price"
                    type="number"
                    min={1}
                    step={1}
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className={`${FIELD_CLASS} tabular-nums`}
                  />
                  {offerFieldErrors.price && (
                    <p className="mt-1 text-xs text-[#b91c1c]">{offerFieldErrors.price}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="offer-duration" className="block text-xs font-semibold text-[#1d1d1f]">
                    Durasi (hari)
                  </label>
                  <input
                    id="offer-duration"
                    type="number"
                    min={1}
                    max={3650}
                    step={1}
                    required
                    value={durationDays}
                    onChange={(e) => setDurationDays(e.target.value)}
                    className={`${FIELD_CLASS} tabular-nums`}
                  />
                  {offerFieldErrors.duration_days && (
                    <p className="mt-1 text-xs text-[#b91c1c]">{offerFieldErrors.duration_days}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="offer-quota" className="block text-xs font-semibold text-[#1d1d1f]">
                    Kuota Putaran
                  </label>
                  <input
                    id="offer-quota"
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    required
                    value={revisionQuota}
                    onChange={(e) => setRevisionQuota(e.target.value)}
                    className={`${FIELD_CLASS} tabular-nums`}
                  />
                  {offerFieldErrors.revision_quota && (
                    <p className="mt-1 text-xs text-[#b91c1c]">{offerFieldErrors.revision_quota}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="offer-extra-price" className="block text-xs font-semibold text-[#1d1d1f]">
                    Harga per Putaran tambahan (Rp)
                  </label>
                  <input
                    id="offer-extra-price"
                    type="number"
                    min={1}
                    step={1}
                    required
                    value={extraRevisionPrice}
                    onChange={(e) => setExtraRevisionPrice(e.target.value)}
                    className={`${FIELD_CLASS} tabular-nums`}
                  />
                  {offerFieldErrors.extra_revision_price && (
                    <p className="mt-1 text-xs text-[#b91c1c]">
                      {offerFieldErrors.extra_revision_price}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="offer-note" className="block text-xs font-semibold text-[#1d1d1f]">
                  Catatan Penawaran
                </label>
                <textarea
                  id="offer-note"
                  rows={3}
                  required
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Jelaskan pendekatan kerja, jumlah konsep awal, dan hal yang termasuk dalam Penawaran."
                  className="mt-1 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] p-3 text-sm leading-relaxed text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
                />
                {offerFieldErrors.note && (
                  <p className="mt-1 text-xs text-[#b91c1c]">{offerFieldErrors.note}</p>
                )}
              </div>

              <div>
                <label htmlFor="offer-portfolio" className="block text-xs font-semibold text-[#1d1d1f]">
                  Link atau URL gambar portofolio
                </label>
                <input
                  id="offer-portfolio"
                  type="text"
                  required
                  value={portfolioUrl}
                  onChange={(e) => setPortfolioUrl(e.target.value)}
                  placeholder="https://portofolio.contoh.id/karya.png"
                  className={FIELD_CLASS}
                />
                {offerFieldErrors.portfolio_url && (
                  <p className="mt-1 text-xs text-[#b91c1c]">{offerFieldErrors.portfolio_url}</p>
                )}
              </div>

              {offerFormError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-[#b91c1c]/30 bg-[#fef2f2] px-3 py-2 text-xs font-medium text-[#b91c1c]"
                >
                  <AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden />
                  <span>{offerFormError}</span>
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={submittingOffer}
                  onClick={() => {
                    setShowOfferForm(false);
                    setOfferFormError(null);
                    setOfferFieldErrors({});
                  }}
                  className="inline-flex h-11 cursor-pointer items-center rounded-lg border border-[#d2d2d7] bg-white px-4 text-sm font-medium text-[#1d1d1f] hover:bg-[#f5f5f7] disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingOffer}
                  className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#158477] px-5 text-sm font-semibold text-white hover:bg-[#11786c] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send size={15} aria-hidden />
                  {submittingOffer ? "Mengirim..." : "Kirim penawaran"}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Sisi Klien Pemilik Brief: Bandingkan & Pilih Penawaran */}
      {!isFreelancer && brief.is_owner && (
        <section aria-labelledby="owner-offers-heading" className="space-y-4">
          {brief.status === "closed" && brief.client_link && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#27500a]/25 bg-[#eef6e7] px-5 py-4"
            >
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-[#27500a]">
                  Penawaran sudah dipilih dan Brief telah ditutup
                </p>
                <p className="text-xs text-[#27500a]/90">
                  Proyek dan draft Kontrak 8 butir sudah terbentuk. Buka halaman proyekmu lewat link berikut.
                </p>
              </div>
              <Link
                href={brief.client_link}
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#19514b] px-4 text-xs font-semibold text-white hover:bg-[#11786c]"
              >
                <ExternalLink size={14} aria-hidden />
                Buka halaman proyek
              </Link>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="owner-offers-heading" className="text-base font-semibold text-[#1d1d1f]">
                Perbandingan Penawaran ({brief.offers.length})
              </h2>
              <p className="text-xs text-[#6e6e73]">
                {brief.status === "open"
                  ? "Pilih satu Penawaran untuk menutup Brief dan membentuk draft Kontrak proyek."
                  : "Penawaran terpilih ditandai di bawah."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void reloadBriefDetail()}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-3 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
            >
              <RefreshCw size={13} aria-hidden />
              Muat ulang
            </button>
          </div>

          {selectError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#b91c1c]/30 bg-[#fef2f2] px-4 py-3 text-xs font-medium text-[#b91c1c]"
            >
              <AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden />
              <span>{selectError}</span>
            </div>
          )}

          {brief.offers.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {brief.offers.map((offer) => {
                const isSelected = brief.selected_offer_id === offer.id;
                const isBusy = selectingOfferId !== null;
                return (
                  <article
                    key={offer.id}
                    className={`flex flex-col justify-between rounded-2xl border bg-white p-5 ${
                      isSelected
                        ? "border-[#158477] ring-1 ring-[#158477]"
                        : "border-[#e5e5ea]"
                    } ${STAGE_ACCENTS.offer.accentBorderClass}`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-2 border-b border-[#f0f0f3] pb-3">
                        <div>
                          <p className="text-xs text-[#6e6e73]">Freelancer</p>
                          <h3 className="text-sm font-semibold text-[#1d1d1f]">
                            {offer.freelancer_name}
                          </h3>
                          <Link
                            href={`/freelancers/${offer.freelancer_id}`}
                            className="text-xs font-medium text-[#11786c] hover:underline"
                          >
                            Lihat profil
                          </Link>
                        </div>
                        {isSelected && (
                          <span className="rounded-full border border-[#27500a]/25 bg-[#eef6e7] px-2.5 py-0.5 text-[11px] font-semibold text-[#27500a]">
                            Terpilih
                          </span>
                        )}
                      </div>

                      <div>
                        <p className="text-[11px] text-[#6e6e73]">Harga total</p>
                        <p className="text-xl font-bold tabular-nums text-[#1d1d1f]">
                          {formatRupiah(offer.price)}
                        </p>
                      </div>

                      <dl className="grid grid-cols-2 gap-2.5 rounded-xl border border-[#f0f0f3] bg-[#fbfbfd] p-3 text-xs">
                        <div>
                          <dt className="text-[#6e6e73]">Durasi</dt>
                          <dd className="mt-0.5 font-semibold tabular-nums text-[#1d1d1f]">
                            {offer.duration_days} hari
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#6e6e73]">Kuota Putaran</dt>
                          <dd className="mt-0.5 font-semibold tabular-nums text-[#1d1d1f]">
                            {offer.revision_quota} Putaran
                          </dd>
                        </div>
                        <div className="col-span-2">
                          <dt className="text-[#6e6e73]">Putaran tambahan</dt>
                          <dd className="mt-0.5 font-semibold tabular-nums text-[#1d1d1f]">
                            {formatRupiah(offer.extra_revision_price)}/Putaran
                          </dd>
                        </div>
                      </dl>

                      <div className="space-y-1 text-xs">
                        <p className="font-medium text-[#6e6e73]">Catatan</p>
                        <p className="whitespace-pre-line leading-relaxed text-[#1d1d1f]">
                          {offer.note}
                        </p>
                      </div>

                      <div className="space-y-1 text-xs">
                        <p className="font-medium text-[#6e6e73]">Portofolio</p>
                        <PortfolioPreview url={offer.portfolio_url} />
                      </div>
                    </div>

                    {brief.status === "open" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSelectOffer(offer.id)}
                        className="mt-5 inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#158477] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#11786c] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {selectingOfferId === offer.id
                          ? "Membentuk proyek..."
                          : "Pilih Penawaran"}
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#d2d2d7] bg-white p-8 text-center">
              <p className="text-sm font-semibold text-[#1d1d1f]">
                Belum ada Penawaran masuk.
              </p>
              <p className="mx-auto mt-1 max-w-md text-xs text-[#6e6e73]">
                Freelancer yang melihat Brief ini di Papan Brief dapat mengajukan Penawaran di sini.
              </p>
            </div>
          )}
        </section>
      )}

      {/* Klien yang bukan pemilik Brief tidak melihat daftar Penawaran */}
      {!isFreelancer && !brief.is_owner && (
        <section className="rounded-2xl border border-[#e5e5ea] bg-white p-6 text-xs text-[#6e6e73]">
          Hanya Klien pemilik Brief yang dapat melihat dan memilih Penawaran untuk Brief ini.
        </section>
      )}
    </div>
  );
}
