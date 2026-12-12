"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, ImagePlus, Plus, Sparkles, X } from "lucide-react";
import { extractApiErrorMessage } from "../dashboard/dashboardModel";
import { createCategory } from "../category/categoryModel";
import { useCategories } from "../category/useCategories";
import type { Category, DashboardBriefItem } from "../dashboard/types";
import {
  MAX_REFERENCE_IMAGES,
  MISSING_ITEM_META,
  appendChecklistPrompt,
  checkReferenceImageFile,
  formatBudgetPreview,
  formatDeadlineDistance,
  formatMissingChecklistSummary,
  normalizeBriefApiToItem,
  validateBriefInput,
  type BriefApiResponse,
  type BriefDetailApiResponse,
  type BriefFormField,
  type BriefImageApi,
  type ScopeMissingItemKey,
} from "./briefModel";
import { CategoryCombobox } from "../category/CategoryCombobox";

type CreateBriefModalProps = {
  open: boolean;
  onClose: () => void;
  onCreated?: (item: DashboardBriefItem) => void;
  /** Mode ubah: form terisi dari Brief `open` ini dan disimpan lewat PATCH. */
  editing?: BriefDetailApiResponse;
  onUpdated?: () => void;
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
  editing,
  onUpdated,
}: CreateBriefModalProps) {
  const router = useRouter();
  const titleInputRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);

  const [categories, addCategory] = useCategories();
  const [category, setCategory] = useState<Category>(editing?.category ?? "");
  // Panel "Tambah Kategori": input nama Kategori baru, hanya untuk Klien.
  const [otherOpen, setOtherOpen] = useState(false);
  const [newCategoryLabel, setNewCategoryLabel] = useState("");
  const [newCategoryError, setNewCategoryError] = useState<string | null>(null);
  const [creatingCategory, setCreatingCategory] = useState(false);
  const selectedCategory = otherOpen ? "" : category || categories[0]?.slug || "";
  const [title, setTitle] = useState(editing?.title ?? "");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [budget, setBudget] = useState(editing ? String(editing.budget) : "1500000");
  const [deadline, setDeadline] = useState(editing?.deadline ?? "");
  const [city, setCity] = useState(editing?.city ?? "");
  // Re-read on focus so the Tenggat readout does not go stale while the form stays open.
  const [now, setNow] = useState(() => new Date());

  const [images, setImages] = useState<BriefImageApi[]>(editing?.images ?? []);
  const [uploadingImages, setUploadingImages] = useState(0);
  const [imageError, setImageError] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  // Slot terpakai (gambar terpasang + sedang diunggah), dibaca langsung agar pilihan file beruntun tidak melewati batas.
  const imageSlotsRef = useRef(editing?.images?.length ?? 0);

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
    setCategory("");
    setOtherOpen(false);
    setNewCategoryLabel("");
    setNewCategoryError(null);
    setTitle("");
    setDescription("");
    setBudget("1500000");
    setDeadline("");
    setCity("");
    setImages([]);
    imageSlotsRef.current = 0;
    setImageError(null);
    setDraftId(null);
    setMissingItems([]);
    setUsedFallback(false);
    setFormError(null);
    setFieldErrors({});
  }

  async function uploadReferenceImages(files: File[]) {
    setImageError(null);
    for (const file of files) {
      const problem = checkReferenceImageFile(file, imageSlotsRef.current);
      if (problem) {
        setImageError(`${file.name}: ${problem}`);
        if (imageSlotsRef.current >= MAX_REFERENCE_IMAGES) break;
        continue;
      }
      imageSlotsRef.current += 1;
      setUploadingImages((n) => n + 1);
      try {
        const res = await fetch(`/api/briefs/images?name=${encodeURIComponent(file.name)}`, {
          method: "POST",
          headers: { "Content-Type": "application/octet-stream" },
          body: file,
        });
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        const body = (await res.json().catch(() => null)) as
          | BriefImageApi
          | { message?: string }
          | null;
        if (!res.ok || !body || !("id" in body)) {
          imageSlotsRef.current -= 1;
          setImageError(`${file.name}: ${extractApiErrorMessage(body, "Gagal, coba lagi.")}`);
          continue;
        }
        setImages((prev) => [...prev, body]);
      } catch {
        imageSlotsRef.current -= 1;
        setImageError(`${file.name}: Gagal, coba lagi.`);
      } finally {
        setUploadingImages((n) => n - 1);
      }
    }
  }

  function removeReferenceImage(id: number) {
    setImages((prev) => prev.filter((img) => img.id !== id));
    imageSlotsRef.current = Math.max(0, imageSlotsRef.current - 1);
    setImageError(null);
  }

  async function handleCreateCategory() {
    if (creatingCategory) return;
    setNewCategoryError(null);
    setCreatingCategory(true);
    const result = await createCategory(newCategoryLabel, categories);
    setCreatingCategory(false);
    if (result.kind === "error") {
      setNewCategoryError(result.message);
      return;
    }
    addCategory(result.category);
    setCategory(result.category.slug);
    setOtherOpen(false);
    setNewCategoryLabel("");
  }

  async function submitBrief(confirm: boolean) {
    setFormError(null);
    setFieldErrors({});

    const validation = validateBriefInput({
      category: selectedCategory,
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
      const image_ids = images.map((img) => img.id);
      const payload = editing
        ? { ...validation.payload, image_ids }
        : {
            ...(draftId !== null ? { brief_id: draftId } : {}),
            ...validation.payload,
            image_ids,
            confirm,
          };
      const res = await fetch(editing ? `/api/briefs/${editing.id}` : "/api/briefs", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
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

      if (editing) {
        onUpdated?.();
        onClose();
        return;
      }

      if (res.status === 200 && body.status === "draft") {
        setDraftId(body.id);
        setMissingItems(body.missing_items ?? []);
        setUsedFallback(Boolean(body.fallback));
        return;
      }

      onCreated?.(normalizeBriefApiToItem(body));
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
  const busy = submitting || uploadingImages > 0;
  const canAddImage = images.length + uploadingImages < MAX_REFERENCE_IMAGES;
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
              {editing ? "Ubah Brief" : "Posting Brief"}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#48484d]">
              {editing
                ? "Isi baru diperiksa ulang dari indikasi joki dan kelengkapan butir Kontrak. Penawaran yang sudah masuk tetap tersimpan."
                : "Brief diperiksa otomatis dari indikasi joki dan kelengkapan butir Kontrak."}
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
                  <CategoryCombobox
                    id="brief-category"
                    categories={categories}
                    value={selectedCategory}
                    onChange={(next) => {
                      setOtherOpen(false);
                      setNewCategoryError(null);
                      setCategory(next);
                    }}
                    onCreate={(typed) => {
                      setOtherOpen(true);
                      setNewCategoryError(null);
                      setNewCategoryLabel(typed);
                    }}
                    invalid={!!fieldErrors.category}
                    className={`${FIELD_CLASS} mt-1.5`}
                  />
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

              {otherOpen && (
                <div className="rounded-lg border border-[#e5e5ea] bg-[#fbfbfd] p-3">
                  <label htmlFor="brief-new-category" className={LABEL_CLASS}>
                    Nama Kategori baru
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      id="brief-new-category"
                      autoFocus
                      type="text"
                      maxLength={40}
                      value={newCategoryLabel}
                      onChange={(e) => setNewCategoryLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleCreateCategory();
                        }
                      }}
                      placeholder="Contoh: Desain kemasan"
                      aria-invalid={!!newCategoryError}
                      aria-describedby="brief-new-category-note"
                      className="h-11 min-w-0 flex-1 rounded-lg border border-[#d2d2d7] bg-white px-3 text-sm text-[#1d1d1f] focus-visible:outline-2 focus-visible:outline-[#158477]"
                    />
                    <button
                      type="button"
                      disabled={creatingCategory || submitting}
                      onClick={() => void handleCreateCategory()}
                      className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[#158477] bg-white px-3 text-sm font-medium text-[#11786c] hover:bg-[#eefaf8] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Plus size={14} aria-hidden />
                      {creatingCategory ? "Membuat..." : "Buat Kategori"}
                    </button>
                  </div>
                  <p id="brief-new-category-note" className="mt-1 text-xs text-[#6e6e73]">
                    Hasil pekerjaan harus berupa file yang diunggah ke Sealed.
                  </p>
                  {newCategoryError && (
                    <p role="alert" className={ERROR_CLASS}>
                      {newCategoryError}
                    </p>
                  )}
                </div>
              )}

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

            <fieldset className="m-0 min-w-0 border-0 border-t border-[#e5e5ea] p-0 pt-6">
              <legend className={GROUP_LEGEND_CLASS}>Gambar referensi (opsional)</legend>
              <p className="-mt-1 text-xs leading-relaxed text-[#48484d]">
                Lampirkan hingga {MAX_REFERENCE_IMAGES} gambar PNG/JPG, misalnya logo lama, moodboard, atau foto produk. Papan Brief dilihat semua Freelancer, jadi jangan unggah KTP, nomor telepon, alamat, atau data pribadi lain.
              </p>
              <div className="mt-3 flex flex-wrap gap-3">
                {images.map((img, idx) => (
                  <div
                    key={img.id}
                    className="relative size-24 overflow-hidden rounded-lg border border-[#d2d2d7] bg-[#fbfbfd]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- presigned URL Garage */}
                    <img
                      src={img.thumbnail_url}
                      alt={`Gambar referensi ${idx + 1}`}
                      className="size-full object-cover"
                    />
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => removeReferenceImage(img.id)}
                      aria-label={`Hapus gambar referensi ${idx + 1}`}
                      className="absolute right-1 top-1 inline-flex size-7 cursor-pointer items-center justify-center rounded-full bg-[#1d1d1f]/75 text-white hover:bg-[#1d1d1f] disabled:opacity-50"
                    >
                      <X size={14} aria-hidden />
                    </button>
                  </div>
                ))}
                {Array.from({ length: uploadingImages }, (_, i) => (
                  <div
                    key={`uploading-${i}`}
                    className="flex size-24 items-center justify-center rounded-lg border border-dashed border-[#d2d2d7] bg-[#fbfbfd] text-[11px] text-[#6e6e73]"
                  >
                    Mengunggah...
                  </div>
                ))}
                {canAddImage && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => imageInputRef.current?.click()}
                    className="flex size-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-[#b9b9be] bg-white text-[11px] font-medium text-[#48484d] hover:bg-[#f5f5f7] disabled:opacity-50"
                  >
                    <ImagePlus size={18} aria-hidden />
                    Tambah gambar
                  </button>
                )}
              </div>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/png,image/jpeg"
                multiple
                hidden
                aria-label="Pilih gambar referensi"
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  if (files.length > 0) void uploadReferenceImages(files);
                }}
              />
              {imageError && <p role="alert" className={ERROR_CLASS}>{imageError}</p>}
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
                disabled={busy}
                onClick={() => void submitBrief(true)}
                className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-[#158477] bg-white px-4 text-sm font-medium text-[#11786c] hover:bg-[#eefaf8] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <CheckCircle2 size={15} aria-hidden />
                {submitting ? "Memposting..." : "Tetap posting"}
              </button>
            )}
            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-11 cursor-pointer items-center rounded-lg bg-[#158477] px-5 text-sm font-medium text-white hover:bg-[#11786c] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting
                ? "Memeriksa Brief..."
                : editing
                ? "Periksa & simpan"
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
