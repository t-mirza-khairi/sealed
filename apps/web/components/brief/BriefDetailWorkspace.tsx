"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Pencil,
  RefreshCw,
  Send,
  Trash2,
} from "lucide-react";
import { CreateBriefModal } from "./CreateBriefModal";
import {
  extractApiErrorMessage,
  formatRupiah,
} from "../dashboard/dashboardModel";
import type { CurrentUser } from "../dashboard/types";
import {
  MISSING_ITEM_META,
  briefAuthorLine,
  formatBriefDeadlineLabel,
  isImagePortfolioUrl,
  validateOfferInput,
  type BriefDetailApiResponse,
  type OfferApiResponse,
  type OfferFormField,
  type SelectOfferApiResponse,
} from "./briefModel";
import { categoryLabel as labelOf } from "../category/categoryModel";
import { useCategories } from "../category/useCategories";

type BriefDetailWorkspaceProps = {
  user: CurrentUser;
  initialBrief: BriefDetailApiResponse;
};

const FIELD_CLASS =
  "mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]";

function isInternalFreelancerProfileUrl(url: string): boolean {
  return /^\/freelancers\/\d+$/.test(url.trim());
}

function PortfolioPreview({ url }: { url: string }) {
  const [imgFailed, setImgFailed] = useState(false);
  if (isInternalFreelancerProfileUrl(url)) {
    return (
      <Link
        href={url.trim()}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#11786c] hover:underline"
      >
        Lihat portofolio di profil
      </Link>
    );
  }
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
  const [categories] = useCategories();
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

  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editNotice, setEditNotice] = useState<string | null>(null);
  const canManage = !isFreelancer && brief.is_owner && brief.status === "open";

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

  // Klien pemilik melihat Penawaran baru tanpa tombol muat ulang: ambil ulang saat tab kembali aktif.
  const reloadRef = useRef(reloadBriefDetail);
  reloadRef.current = reloadBriefDetail;
  const watchOffers = brief.is_owner && brief.status === "open";
  useEffect(() => {
    if (!watchOffers) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") void reloadRef.current();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [watchOffers]);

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

  async function handleDeleteBrief() {
    if (deleting) return;
    setDeleteError(null);
    setDeleting(true);
    try {
      const res = await fetch(`/api/briefs/${brief.id}`, { method: "DELETE" });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      // 404: Brief sudah terhapus (misalnya dari tab lain), jadi tetap kembali ke Papan Brief.
      if (!res.ok && res.status !== 404) {
        const body = await res.json().catch(() => null);
        if (res.status === 409) await reloadBriefDetail();
        setDeleteError(extractApiErrorMessage(body, "Gagal menghapus Brief."));
        return;
      }
      router.push("/briefs");
      router.refresh();
    } catch {
      setDeleteError("Gagal terhubung ke server API.");
    } finally {
      setDeleting(false);
    }
  }

  const deadlineLabel = formatBriefDeadlineLabel(brief.deadline);
  const categoryLabel = labelOf(categories, brief.category);

  const statusPill = (
    <span
      className={`inline-flex items-center gap-[5px] rounded-md border py-[3px] pr-[9px] text-xs font-semibold ${
        brief.status === "open"
          ? "border-[#3b6d11] bg-[#eef6e7] pl-[7px] text-[#27500a]"
          : "border-[#d2d2d7] bg-[#f5f5f7] pl-[9px] text-[#48484d]"
      }`}
    >
      {brief.status === "open" && <CheckCircle2 size={13} strokeWidth={2.25} aria-hidden />}
      {brief.status === "open" ? "Terbuka" : "Tertutup"}
    </span>
  );

  const missingChecklist = brief.missing_items.length > 0 && (
    <div className="brief-missing-box">
      <div className="brief-missing-head">
        <p className="brief-missing-title">
          Belum disebut di Brief ({brief.missing_items.length} butir)
        </p>
        <ul className="brief-missing-grid">
          {brief.missing_items.map((k) => (
            <li key={k} className="brief-missing-item">
              <span className="brief-missing-dot" aria-hidden />
              <span>{MISSING_ITEM_META[k]?.label ?? k}</span>
            </li>
          ))}
        </ul>
      </div>
      {(brief.is_owner || isFreelancer) && (
        <p className="brief-missing-body">
          {brief.is_owner
            ? "Freelancer bisa menanyakan butir ini lewat Penawaran; semuanya dikunci di draft Kontrak sebelum kamu setujui."
            : "Perjelas butir ini di Penawaranmu; semuanya dikunci di draft Kontrak."}
        </p>
      )}
    </div>
  );

  const freelancerSection = isFreelancer && (
    <section aria-labelledby="freelancer-offer-h" className="brief-card brief-pad">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="freelancer-offer-h" className="text-base font-semibold text-[#1d1d1f]">
            Penawaran Freelancer
          </h2>
          <p className="mt-0.5 text-sm text-[#6e6e73]">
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
              <dd className="mt-0.5 font-semibold tabular-nums text-[#1d1d1f]">{brief.my_offer.duration_days} hari</dd>
            </div>
            <div>
              <dt className="text-[#6e6e73]">Kuota Putaran</dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-[#1d1d1f]">{brief.my_offer.revision_quota} Putaran</dd>
            </div>
            <div>
              <dt className="text-[#6e6e73]">Putaran tambahan</dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-[#1d1d1f]">{formatRupiah(brief.my_offer.extra_revision_price)}/Putaran</dd>
            </div>
          </dl>
          <div className="mt-4 space-y-2 border-t border-[#e5e5ea] pt-3 text-xs">
            <div>
              <p className="font-medium text-[#6e6e73]">Catatan</p>
              <p className="mt-0.5 whitespace-pre-line text-[#1d1d1f]">{brief.my_offer.note}</p>
            </div>
            <div>
              <p className="font-medium text-[#6e6e73]">Portofolio</p>
              <div className="mt-1"><PortfolioPreview url={brief.my_offer.portfolio_url} /></div>
            </div>
          </div>
        </div>
      )}

      {brief.status === "open" && !brief.my_offer && showOfferForm && (
        <form onSubmit={handleSubmitOffer} className="mt-5 space-y-4 border-t border-[#e5e5ea] pt-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="offer-price" className="block text-xs font-semibold text-[#1d1d1f]">Harga total (Rp)</label>
              <input id="offer-price" type="number" min={1} step={1} required value={price} onChange={(e) => setPrice(e.target.value)} className={`${FIELD_CLASS} tabular-nums`} />
              {offerFieldErrors.price && <p className="mt-1 text-xs text-[#b91c1c]">{offerFieldErrors.price}</p>}
            </div>
            <div>
              <label htmlFor="offer-dur" className="block text-xs font-semibold text-[#1d1d1f]">Durasi (hari)</label>
              <input id="offer-dur" type="number" min={1} max={3650} step={1} required value={durationDays} onChange={(e) => setDurationDays(e.target.value)} className={`${FIELD_CLASS} tabular-nums`} />
              {offerFieldErrors.duration_days && <p className="mt-1 text-xs text-[#b91c1c]">{offerFieldErrors.duration_days}</p>}
            </div>
            <div>
              <label htmlFor="offer-quota" className="block text-xs font-semibold text-[#1d1d1f]">Kuota Putaran</label>
              <input id="offer-quota" type="number" min={0} max={100} step={1} required value={revisionQuota} onChange={(e) => setRevisionQuota(e.target.value)} className={`${FIELD_CLASS} tabular-nums`} />
              {offerFieldErrors.revision_quota && <p className="mt-1 text-xs text-[#b91c1c]">{offerFieldErrors.revision_quota}</p>}
            </div>
            <div>
              <label htmlFor="offer-extra" className="block text-xs font-semibold text-[#1d1d1f]">Harga per Putaran tambahan (Rp)</label>
              <input id="offer-extra" type="number" min={1} step={1} required value={extraRevisionPrice} onChange={(e) => setExtraRevisionPrice(e.target.value)} className={`${FIELD_CLASS} tabular-nums`} />
              {offerFieldErrors.extra_revision_price && <p className="mt-1 text-xs text-[#b91c1c]">{offerFieldErrors.extra_revision_price}</p>}
            </div>
          </div>
          <div>
            <label htmlFor="offer-note" className="block text-xs font-semibold text-[#1d1d1f]">Catatan Penawaran</label>
            <textarea id="offer-note" rows={3} required value={note} onChange={(e) => setNote(e.target.value)} placeholder="Jelaskan pendekatan kerja, jumlah konsep awal, dan hal yang termasuk dalam Penawaran." className="mt-1 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] p-3 text-sm leading-relaxed text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]" />
            {offerFieldErrors.note && <p className="mt-1 text-xs text-[#b91c1c]">{offerFieldErrors.note}</p>}
          </div>
          <div>
            <label htmlFor="offer-port" className="block text-xs font-semibold text-[#1d1d1f]">Link atau URL gambar portofolio</label>
            <input id="offer-port" type="text" required value={portfolioUrl} onChange={(e) => setPortfolioUrl(e.target.value)} placeholder="https://portofolio.contoh.id/karya.png" className={FIELD_CLASS} />
            {offerFieldErrors.portfolio_url && <p className="mt-1 text-xs text-[#b91c1c]">{offerFieldErrors.portfolio_url}</p>}
          </div>
          {offerFormError && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-[#b91c1c]/30 bg-[#fef2f2] px-3 py-2 text-xs font-medium text-[#b91c1c]">
              <AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden />
              <span>{offerFormError}</span>
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={submittingOffer}
              onClick={() => { setShowOfferForm(false); setOfferFormError(null); setOfferFieldErrors({}); }}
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
  );

  const ownerOffersSection = !isFreelancer && brief.is_owner && (
    <section aria-labelledby="owner-offers-h" className="brief-stack">
      {brief.status === "closed" && brief.client_link && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#27500a]/25 bg-[#eef6e7] px-5 py-4">
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-[#27500a]">Penawaran sudah dipilih dan Brief telah ditutup</p>
            <p className="text-xs text-[#27500a]/90">Proyek dan draft Kontrak 8 butir sudah terbentuk. Buka halaman proyekmu lewat link berikut.</p>
          </div>
          <Link href={brief.client_link} className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#19514b] px-4 text-xs font-semibold text-white hover:bg-[#11786c]">
            <ExternalLink size={14} aria-hidden />
            Buka halaman proyek
          </Link>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="owner-offers-h" className="text-base font-semibold text-[#1d1d1f]">
            Perbandingan Penawaran ({brief.offers.length})
          </h2>
          <p className="mt-0.5 text-sm text-[#6e6e73]">
            {brief.status === "open"
              ? "Pilih satu Penawaran untuk menutup Brief dan membentuk draft Kontrak proyek."
              : "Penawaran terpilih ditandai di bawah."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void reloadBriefDetail()}
          className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-[#11786c] hover:bg-[#eefaf8] focus-visible:outline-2 focus-visible:outline-[#158477]"
        >
          <RefreshCw size={14} aria-hidden />
          Perbarui
        </button>
      </div>

      {selectError && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-[#b91c1c]/30 bg-[#fef2f2] px-4 py-3 text-xs font-medium text-[#b91c1c]">
          <AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden />
          <span>{selectError}</span>
        </div>
      )}

      {brief.offers.length > 0 ? (
        <div className="brief-offer-rows">
          {brief.offers.map((offer) => {
            const isSelected = brief.selected_offer_id === offer.id;
            const isBusy = selectingOfferId !== null;
            return (
              <article
                key={offer.id}
                className={`brief-card brief-pad brief-offer-row ${isSelected ? "border-[#158477] ring-1 ring-[#158477]" : ""}`}
              >
                <div className="brief-offer-lead">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-[#1d1d1f]">{offer.freelancer_name}</h3>
                    {isSelected && (
                      <span className="rounded-full border border-[#27500a]/25 bg-[#eef6e7] px-2.5 py-0.5 text-[11px] font-semibold text-[#27500a]">Terpilih</span>
                    )}
                  </div>
                  <p className="mt-1 text-xl font-bold tabular-nums text-[#1d1d1f]">{formatRupiah(offer.price)}</p>
                  <Link href={`/freelancers/${offer.freelancer_id}`} className="mt-1 inline-block text-xs font-medium text-[#11786c] hover:underline">
                    Lihat profil
                  </Link>
                </div>
                <div className="min-w-0 flex-1 space-y-2.5">
                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs tabular-nums text-[#48484d]">
                    <span><strong className="text-[#1d1d1f]">{offer.duration_days} hari</strong> durasi</span>
                    <span><strong className="text-[#1d1d1f]">{offer.revision_quota} Putaran</strong> kuota</span>
                    <span>Tambahan <strong className="text-[#1d1d1f]">{formatRupiah(offer.extra_revision_price)}</strong>/Putaran</span>
                  </div>
                  <p className="whitespace-pre-line text-xs leading-relaxed text-[#1d1d1f]">{offer.note}</p>
                  {offer.portfolio_url.trim() !== `/freelancers/${offer.freelancer_id}` && (
                    <PortfolioPreview url={offer.portfolio_url} />
                  )}
                </div>
                {brief.status === "open" && (
                  <div className="brief-offer-act">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSelectOffer(offer.id)}
                      className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#158477] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#11786c] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {selectingOfferId === offer.id ? "Membentuk proyek..." : "Pilih Penawaran"}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-[#d2d2d7] bg-white p-8 text-center">
          <p className="text-base font-semibold text-[#1d1d1f]">Belum ada Penawaran masuk</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-[#6e6e73]">
            Brief ini sudah tampil di Papan Brief. Begitu Freelancer menawar, harga, durasi, dan Kuota Putaran tiap Penawaran muncul di sini untuk kamu bandingkan.
          </p>
        </div>
      )}
    </section>
  );

  const nonOwnerNote = !isFreelancer && !brief.is_owner && (
    <section className="rounded-2xl border border-[#e5e5ea] bg-white p-6 text-sm text-[#6e6e73]">
      Hanya Klien pemilik Brief yang dapat melihat dan memilih Penawaran untuk Brief ini.
    </section>
  );

  return (
    <div className="brief-ledger-shell brief-stack">
      <article className="brief-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e5ea] bg-stage-brief-tint px-6 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-[#48484d]">{categoryLabel}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canManage && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditNotice(null);
                    setEditOpen(true);
                  }}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-3 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-[#158477]"
                >
                  <Pencil size={13} aria-hidden />
                  Ubah Brief
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteError(null);
                    setConfirmDelete(true);
                  }}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#b91c1c]/30 bg-white px-3 text-xs font-medium text-[#b91c1c] hover:bg-[#fef2f2] focus-visible:outline-2 focus-visible:outline-[#b91c1c]"
                >
                  <Trash2 size={13} aria-hidden />
                  Hapus Brief
                </button>
              </>
            )}
            {statusPill}
          </div>
        </div>
        {editNotice && (
          <p role="status" className="border-b border-[#e5e5ea] bg-[#eef6e7] px-6 py-2 text-xs font-medium text-[#27500a]">
            {editNotice}
          </p>
        )}
        <div className="brief-dossier-root">
          <div className="brief-dossier-head">
            <h1 className="brief-dossier-title">{brief.title}</h1>
            <p className="brief-dossier-author">{briefAuthorLine(brief.is_owner, brief.client_name, brief.created_at)}</p>
          </div>
          <dl className={`brief-dossier-spec ${brief.is_owner ? "brief-dossier-spec-3" : ""}`}>
            <div className="brief-dossier-cell">
              <dt className="brief-dossier-dt">Anggaran</dt>
              <dd className="brief-dossier-dd brief-dossier-dd-hero">{formatRupiah(brief.budget)}</dd>
            </div>
            <div className="brief-dossier-cell">
              <dt className="brief-dossier-dt">Kota</dt>
              <dd className="brief-dossier-dd">{brief.city}</dd>
            </div>
            <div className="brief-dossier-cell">
              <dt className="brief-dossier-dt">Tenggat</dt>
              <dd className="brief-dossier-dd">{deadlineLabel}</dd>
            </div>
            {!brief.is_owner && (
              <div className="brief-dossier-cell">
                <dt className="brief-dossier-dt">Penawaran</dt>
                <dd className="brief-dossier-dd">{brief.offer_count}</dd>
              </div>
            )}
          </dl>
          <div className="brief-dossier-desc">
            <h2 className="brief-dossier-desc-label">Deskripsi kebutuhan</h2>
            <p className="brief-dossier-desc-body">{brief.description}</p>
          </div>
          {brief.images && brief.images.length > 0 && (
            <div className="brief-dossier-desc">
              <h2 className="brief-dossier-desc-label">Gambar referensi ({brief.images.length})</h2>
              <div className="brief-gallery">
                {brief.images.map((img, idx) => (
                  <a key={img.id} href={img.url} target="_blank" rel="noopener noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element -- presigned URL Garage */}
                    <img
                      src={img.thumbnail_url}
                      alt={`Gambar referensi ${idx + 1} untuk ${brief.title}`}
                      loading="lazy"
                    />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
        {missingChecklist}
      </article>
      {freelancerSection}
      {ownerOffersSection}
      {nonOwnerNote}
      {editOpen && (
        <CreateBriefModal
          open
          editing={brief}
          onClose={() => setEditOpen(false)}
          onUpdated={() => {
            setEditNotice("Brief berhasil diubah.");
            void reloadBriefDetail();
          }}
        />
      )}
      {confirmDelete && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="brief-delete-title"
          aria-describedby="brief-delete-body"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1d1d1f]/65 p-4 backdrop-blur-xs"
          onClick={() => !deleting && setConfirmDelete(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && !deleting) setConfirmDelete(false);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#d2d2d7] bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="brief-delete-title" className="text-lg font-semibold text-[#1d1d1f]">
              Hapus Brief ini?
            </h2>
            <p id="brief-delete-body" className="mt-2 text-sm leading-relaxed text-[#48484d]">
              Brief &ldquo;{brief.title}&rdquo; hilang dari Papan Brief dan tidak bisa menerima atau dipilih Penawarannya lagi.
              {brief.offer_count > 0 && ` ${brief.offer_count} Penawaran yang sudah masuk ikut tidak bisa dipilih.`}
            </p>
            {deleteError && (
              <div role="alert" className="mt-4 flex items-start gap-2 rounded-lg border border-[#b91c1c]/30 bg-[#fef2f2] px-3 py-2 text-xs font-medium text-[#b91c1c]">
                <AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden />
                <span>{deleteError}</span>
              </div>
            )}
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                autoFocus
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
                className="inline-flex h-11 cursor-pointer items-center rounded-lg border border-[#d2d2d7] bg-white px-4 text-sm font-medium text-[#1d1d1f] hover:bg-[#f5f5f7] disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDeleteBrief()}
                className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#b91c1c] px-5 text-sm font-semibold text-white hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 size={15} aria-hidden />
                {deleting ? "Menghapus..." : "Hapus Brief"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
