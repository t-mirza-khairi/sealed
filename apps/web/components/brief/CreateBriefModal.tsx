"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Plus, Sparkles, X } from "lucide-react";
import { CATEGORY_LABELS, extractApiErrorMessage } from "../dashboard/dashboardModel";
import type { DashboardBriefItem } from "../dashboard/types";
import {
  MISSING_ITEM_META,
  appendChecklistPrompt,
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

export function CreateBriefModal({
  open,
  onClose,
  onCreated,
}: CreateBriefModalProps) {
  const titleInputRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);

  const [category, setCategory] = useState("graphic_design");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [budget, setBudget] = useState("1500000");
  const [deadline, setDeadline] = useState("");
  const [city, setCity] = useState("");

  const [draftId, setDraftId] = useState<number | null>(null);
  const [missingItems, setMissingItems] = useState<ScopeMissingItemKey[]>([]);
  const [usedFallback, setUsedFallback] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<BriefFormField, string>>
  >({});

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => titleInputRef.current?.focus(), 20);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, submitting, onClose]);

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
    });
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

      const body = (await res.json().catch(() => null)) as
        | BriefApiResponse
        | { message?: string }
        | null;

      if (!res.ok || !body || !("id" in body)) {
        setFormError(
          extractApiErrorMessage(body, "Gagal memeriksa atau memposting Brief."),
        );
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
      setFormError("Gagal terhubung ke server, coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleAddChecklistItem(key: ScopeMissingItemKey) {
    setDescription((prev) => appendChecklistPrompt(prev, key));
    requestAnimationFrame(() => descriptionRef.current?.focus());
  }

  const hasChecklist = missingItems.length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="brief-create-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1d1d1f]/65 p-4 backdrop-blur-xs"
      onClick={() => !submitting && onClose()}
    >
      <div
        className="max-h-[92svh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#d2d2d7] bg-white p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#e5e5ea] pb-3.5">
          <div>
            <h2 id="brief-create-title" className="text-lg font-semibold text-[#1d1d1f]">
              Posting Brief
            </h2>
            <p className="text-xs text-[#6e6e73]">
              Brief diperiksa otomatis dari indikasi joki dan kelengkapan butir Kontrak.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Tutup modal"
            className="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg border border-[#e5e5ea] text-[#1d1d1f] hover:bg-[#f5f5f7] disabled:opacity-50"
          >
            <X size={18} aria-hidden />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitBrief(false);
          }}
          className="mt-4 space-y-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="brief-category" className="block text-xs font-semibold text-[#1d1d1f]">
                Kategori
              </label>
              <select
                id="brief-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
              {fieldErrors.category && (
                <p className="mt-1 text-xs text-[#b91c1c]">{fieldErrors.category}</p>
              )}
            </div>

            <div>
              <label htmlFor="brief-city" className="block text-xs font-semibold text-[#1d1d1f]">
                Kota
              </label>
              <input
                id="brief-city"
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Malang"
                className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
              />
              {fieldErrors.city && (
                <p className="mt-1 text-xs text-[#b91c1c]">{fieldErrors.city}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="brief-title" className="block text-xs font-semibold text-[#1d1d1f]">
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
              className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
            />
            {fieldErrors.title && (
              <p className="mt-1 text-xs text-[#b91c1c]">{fieldErrors.title}</p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="brief-budget" className="block text-xs font-semibold text-[#1d1d1f]">
                Anggaran (Rp)
              </label>
              <input
                id="brief-budget"
                type="number"
                min={1}
                required
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm tabular-nums text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
              />
              {fieldErrors.budget && (
                <p className="mt-1 text-xs text-[#b91c1c]">{fieldErrors.budget}</p>
              )}
            </div>

            <div>
              <label htmlFor="brief-deadline" className="block text-xs font-semibold text-[#1d1d1f]">
                Tenggat
              </label>
              <input
                id="brief-deadline"
                type="date"
                required
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
              />
              {fieldErrors.deadline && (
                <p className="mt-1 text-xs text-[#b91c1c]">{fieldErrors.deadline}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="brief-description" className="block text-xs font-semibold text-[#1d1d1f]">
              Deskripsi kebutuhan
            </label>
            <textarea
              ref={descriptionRef}
              id="brief-description"
              rows={4}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Jelaskan kebutuhan, gaya visual, format file yang diharapkan, dan hal yang tidak termasuk."
              className="mt-1 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] p-3 text-sm leading-relaxed text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
            />
            {fieldErrors.description && (
              <p className="mt-1 text-xs text-[#b91c1c]">{fieldErrors.description}</p>
            )}
          </div>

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

          <div className="flex flex-wrap justify-end gap-2 border-t border-[#e5e5ea] pt-4">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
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
