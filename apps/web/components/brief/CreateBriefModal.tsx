"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Plus, Sparkles, X } from "lucide-react";
import { CATEGORY_LABELS, extractApiErrorMessage } from "../dashboard/dashboardModel";
import type { Category, DashboardBriefItem } from "../dashboard/types";
import {
  MISSING_ITEM_META,
  appendChecklistPrompt,
  formatBudgetPreview,
  formatDeadlineDistance,
  formatMissingChecklistSummary,
  normalizeBriefApiToItem,
  validateBriefInput,
  type BriefApiResponse,
  type BriefFormField,
  type ScopeMissingItemKey,
} from "./briefModel";

type CreateBriefModalProps = {
  open: boolean;
  onClose: () => void;
  onCreated: (item: DashboardBriefItem) => void;
};

const LABEL_CLASS = "block text-[13px] font-medium text-[#1d1d1f]";
const GROUP_LEGEND_CLASS =
  "mb-3 text-[16px] font-semibold leading-[1.3] tracking-[-0.01em] text-[#1d1d1f]";
const ERROR_CLASS = "mt-1 text-xs text-[#b91c1c]";

const FIELD_CLASS =
  "mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]";

export function CreateBriefModal({
  open,
  onClose,
  onCreated,
}: CreateBriefModalProps) {
  const router = useRouter();
  const titleInputRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);

  const [category, setCategory] = useState<Category>("graphic_design");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [budget, setBudget] = useState("1500000");
  const [deadline, setDeadline] = useState("");
  const [city, setCity] = useState("");
  // Re-read on focus so the Tenggat readout does not go stale while the form stays open.
  const [now, setNow] = useState(() => new Date());

  const [draftId, setDraftId] = useState<number | null>(null);
  const [missingItems, setMissingItems] = useState<ScopeMissingItemKey[]>([]);
  const [usedFallback, setUsedFallback] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<BriefFormField, string>>
  >({});

  function handleClose() {
    setFormError(null);
    setFieldErrors({});
    onClose();
  }

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => titleInputRef.current?.focus(), 20);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) {
        handleClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, submitting]);

  if (!open) return null;

  function resetForm() {
    setCategory("graphic_design");
    setTitle("");
    setDescription("");
    setBudget("1500000");
    setDeadline("");
    setCity("");
    setDraftId(null);
    setMissingItems([]);
    setUsedFallback(false);
    setFormError(null);
    setFieldErrors({});
  }

  async function submitBrief(confirm: boolean) {
    setFormError(null);
    setFieldErrors({});

    const validation = validateBriefInput({
      category,
      title,
      description,
      budget,
      deadline,
      city,
    }, new Date());
    if (!validation.ok) {
      setFieldErrors(validation.fieldErrors);
      setFormError(validation.message);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/briefs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(draftId !== null ? { brief_id: draftId } : {}),
          ...validation.payload,
          confirm,
        }),
      });

      if (res.status === 401) {
        router.push("/login");
        return;
      }

      const body = (await res.json().catch(() => null)) as
        | BriefApiResponse
        | { message?: string }
        | null;

      if (!res.ok || !body || !("id" in body)) {
        if (res.status === 409) {
          setDraftId(null);
          setMissingItems([]);
          router.refresh();
        }
        setFormError(extractApiErrorMessage(body, "Gagal, coba lagi."));
        return;
      }

      if (res.status === 200 && body.status === "draft") {
        setDraftId(body.id);
        setMissingItems(body.missing_items ?? []);
        setUsedFallback(Boolean(body.fallback));
        return;
      }

      onCreated(normalizeBriefApiToItem(body));
      resetForm();
      onClose();
    } catch {
      setFormError("Gagal, coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleAddChecklistItem(key: ScopeMissingItemKey) {
    setDescription((prev) => appendChecklistPrompt(prev, key));
    requestAnimationFrame(() => descriptionRef.current?.focus());
  }

  const hasChecklist = missingItems.length > 0;
  const budgetPreview = formatBudgetPreview(budget);
  const deadlineDistance = formatDeadlineDistance(deadline, now);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="brief-create-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1d1d1f]/65 p-4 backdrop-blur-xs"
      onClick={() => !submitting && handleClose()}
    >
      <div
        className="flex max-h-[92svh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#d2d2d7] bg-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#d5bca3] bg-[#fcf9f5] px-6 py-5">
          <div className="min-w-0">
            <h2 id="brief-create-title" className="text-xl font-semibold tracking-tight text-[#1d1d1f]">
              Posting Brief
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#48484d]">
              Brief diperiksa otomatis dari indikasi joki dan kelengkapan butir Kontrak.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={handleClose}
            aria-label="Tutup modal"
            className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#e1d5c3] bg-white text-[#1d1d1f] hover:bg-[#fbfbfd] disabled:opacity-50"
          >
            <X size={18} aria-hidden />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitBrief(false);
          }}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 py-5">
            <fieldset className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
              <legend className={GROUP_LEGEND_CLASS}>Pekerjaan</legend>
              <div className="grid gap-x-3 gap-y-4 sm:grid-cols-[12rem_minmax(0,1fr)]">
                <div>
                  <label htmlFor="brief-category" className={LABEL_CLASS}>
                    Kategori
                  </label>
                  <select
                    id="brief-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as Category)}
                    className={`${FIELD_CLASS} mt-1.5`}
                  >
                    {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.category && <p className={ERROR_CLASS}>{fieldErrors.category}</p>}
                </div>

                <div>
                  <label htmlFor="brief-title" className={LABEL_CLASS}>
                    Judul Brief
                  </label>
                  <input
                    ref={titleInputRef}
                    id="brief-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Contoh: Logo untuk kedai Kopi Senja"
                    className={`${FIELD_CLASS} mt-1.5`}
                  />
                  {fieldErrors.title && <p className={ERROR_CLASS}>{fieldErrors.title}</p>}
                </div>
              </div>

              <div className="min-w-0">
                <label htmlFor="brief-description" className={LABEL_CLASS}>
                  Deskripsi kebutuhan
                </label>
                <textarea
                  ref={descriptionRef}
                  id="brief-description"
                  rows={5}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Jelaskan kebutuhan, gaya visual, format file yang diharapkan, dan hal yang tidak termasuk."
                  className="mt-1.5 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] p-3 text-sm leading-[1.6] text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
                />
                {fieldErrors.description && <p className={ERROR_CLASS}>{fieldErrors.description}</p>}
              </div>
            </fieldset>

            <fieldset className="m-0 min-w-0 border-0 border-t border-[#e5e5ea] p-0 pt-6">
              <legend className={GROUP_LEGEND_CLASS}>Anggaran dan jadwal</legend>
              <div className="grid gap-x-3 gap-y-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="brief-budget" className={LABEL_CLASS}>
                    Anggaran (Rp)
                  </label>
                  <input
                    id="brief-budget"
                    type="number"
                    min={1}
                    step={1}
                    required
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    className={`${FIELD_CLASS} mt-1.5 tabular-nums`}
                  />
                  {budgetPreview && !fieldErrors.budget && (
                    <p className="mt-1 text-xs tabular-nums text-[#6e6e73]">{budgetPreview}</p>
                  )}
                  {fieldErrors.budget && <p className={ERROR_CLASS}>{fieldErrors.budget}</p>}
                </div>

                <div>
                  <label htmlFor="brief-deadline" className={LABEL_CLASS}>
                    Tenggat
                  </label>
                  <input
                    id="brief-deadline"
                    type="date"
                    required
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    onFocus={() => setNow(new Date())}
                    className={`${FIELD_CLASS} mt-1.5`}
                  />
                  {deadlineDistance && !fieldErrors.deadline && (
                    <p
                      className={`mt-1 text-xs ${
                        deadlineDistance === "Tanggal sudah lewat" ? "text-[#b91c1c]" : "text-[#6e6e73]"
                      }`}
                    >
                      {deadlineDistance}
                    </p>
                  )}
                  {fieldErrors.deadline && <p className={ERROR_CLASS}>{fieldErrors.deadline}</p>}
                </div>

                <div>
                  <label htmlFor="brief-city" className={LABEL_CLASS}>
                    Kota
                  </label>
                  <input
                    id="brief-city"
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Malang"
                    className={`${FIELD_CLASS} mt-1.5`}
                  />
                  {fieldErrors.city && <p className={ERROR_CLASS}>{fieldErrors.city}</p>}
                </div>
              </div>
            </fieldset>

            {hasChecklist && (
              <section
                aria-live="polite"
                className="space-y-3 rounded-xl border border-stage-brief-accent/60 bg-stage-brief-tint p-4"
              >
                <div className="flex items-start gap-2.5">
                  <Sparkles size={16} className="mt-0.5 shrink-0 text-[#8a5b24]" aria-hidden />
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#1d1d1f]">
                      {formatMissingChecklistSummary(missingItems)}
                    </p>
                    <p className="text-xs leading-relaxed text-[#48484d]">
                      Lengkapi deskripsi langsung dari butir di bawah agar Freelancer bisa mengajukan Penawaran lebih akurat, atau tetap posting sekarang.
                    </p>
                    {usedFallback && (
                      <p className="text-[11px] text-[#6e6e73]">
                        Pemeriksaan AI sedang memakai pengecekan dasar; kamu tetap bisa melengkapi atau memposting Brief.
                      </p>
                    )}
                  </div>
                </div>

                <ul className="space-y-2">
                  {missingItems.map((key) => {
                    const meta = MISSING_ITEM_META[key];
                    return (
                      <li
                        key={key}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e5e5ea] bg-white px-3 py-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-[#1d1d1f]">{meta.label}</p>
                          <p className="text-[11px] text-[#6e6e73]">{meta.hint}</p>
                        </div>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleAddChecklistItem(key)}
                          className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[#d2d2d7] bg-[#fbfbfd] px-2.5 text-[11px] font-medium text-[#1d1d1f] hover:bg-[#f5f5f7] disabled:opacity-50"
                        >
                          <Plus size={12} aria-hidden />
                          Tambahkan ke deskripsi
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#b91c1c]/30 bg-[#fef2f2] px-3 py-2 text-xs font-medium text-[#b91c1c]"
              >
                <AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden />
                <span>{formError}</span>
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-[#e5e5ea] bg-[#fbfbfd] px-6 py-4">
            <button
              type="button"
              disabled={submitting}
              onClick={handleClose}
              className="inline-flex h-11 cursor-pointer items-center rounded-lg border border-[#d2d2d7] bg-white px-4 text-sm font-medium text-[#1d1d1f] hover:bg-[#f5f5f7] disabled:opacity-50"
            >
              Batal
            </button>
            {hasChecklist && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void submitBrief(true)}
                className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-[#158477] bg-white px-4 text-sm font-medium text-[#11786c] hover:bg-[#eefaf8] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <CheckCircle2 size={15} aria-hidden />
                {submitting ? "Memposting..." : "Tetap posting"}
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-11 cursor-pointer items-center rounded-lg bg-[#158477] px-5 text-sm font-medium text-white hover:bg-[#11786c] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting
                ? "Memeriksa Brief..."
                : hasChecklist
                ? "Periksa ulang & posting"
                : "Periksa & posting"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
