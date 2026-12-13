"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { createProject, validateCreateProjectInput } from "./dashboardModel";
import type { Category, CreateProjectField } from "./types";
import { useCategories } from "../category/useCategories";
import { CategoryCombobox } from "../category/CategoryCombobox";

type CreateProjectModalProps = {
  open: boolean;
  onClose: () => void;
};

/** Modal Proyek baru (jalur pintas Freelancer): POST /api/projects lalu ke halaman Proyek. */
export function CreateProjectModal({ open, onClose }: CreateProjectModalProps) {
  const router = useRouter();
  const nameInputRef = useRef<HTMLInputElement>(null);

  const [creating, setCreating] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [categories] = useCategories();
  const [projectCategory, setProjectCategory] = useState<Category>("");
  const selectedProjectCategory = projectCategory || categories[0]?.slug || "";
  const [clientName, setClientName] = useState("");
  const [clientWhatsapp, setClientWhatsapp] = useState("");
  const [projectPrice, setProjectPrice] = useState("1500000");
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<CreateProjectField, string>>
  >({});
  const [formError, setFormError] = useState<string | null>(null);

  function handleClose() {
    setFormError(null);
    setFieldErrors({});
    onClose();
  }

  useEffect(() => {
    if (!open) return;
    nameInputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !creating) {
        e.preventDefault();
        handleClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, creating]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (creating) return;

    const validation = validateCreateProjectInput({
      name: projectName,
      category: selectedProjectCategory,
      client_name: clientName,
      client_whatsapp: clientWhatsapp,
      price: Number(projectPrice),
    });

    if (!validation.ok) {
      setFieldErrors(validation.fieldErrors);
      setFormError(validation.message);
      return;
    }

    setFieldErrors({});
    setFormError(null);
    setCreating(true);

    let navigating = false;
    try {
      const result = await createProject(validation.payload);

      if (result.kind === "unauthenticated") {
        navigating = true;
        router.replace("/login");
        return;
      }

      if (result.kind === "error") {
        setFormError(result.message);
        return;
      }

      navigating = true;
      router.push(`/projects/${result.project.id}`);
    } finally {
      if (!navigating) {
        setCreating(false);
      }
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dash-create-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1d1d1f]/65 p-4 backdrop-blur-xs"
      onClick={() => !creating && handleClose()}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[#d2d2d7] bg-white p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#e5e5ea] pb-3.5">
          <div>
            <h2 id="dash-create-title" className="text-lg font-semibold text-[#1d1d1f]">
              Proyek baru
            </h2>
            <p className="text-xs text-[#6e6e73]">
              Otomatis menyiapkan draft Kontrak 8 butir bawaan kategori.
            </p>
          </div>
          <button
            type="button"
            disabled={creating}
            onClick={handleClose}
            aria-label="Tutup modal"
            className="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg border border-[#e5e5ea] text-[#1d1d1f] hover:bg-[#f5f5f7] disabled:opacity-50"
          >
            <X size={18} aria-hidden />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="dash-proj-name" className="block text-xs font-semibold text-[#1d1d1f]">
              Nama proyek
            </label>
            <input
              ref={nameInputRef}
              id="dash-proj-name"
              type="text"
              required
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="Contoh: Logo Kopi Senja"
              className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f] placeholder:text-[#6e6e73] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
            />
            {fieldErrors.name && (
              <p className="mt-1 text-xs text-[#b91c1c]">{fieldErrors.name}</p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="dash-proj-cat" className="block text-xs font-semibold text-[#1d1d1f]">
                Kategori
              </label>
              <CategoryCombobox
                id="dash-proj-cat"
                categories={categories}
                value={selectedProjectCategory}
                onChange={setProjectCategory}
                invalid={!!fieldErrors.category}
                className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f] placeholder:text-[#6e6e73] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
              />
              {fieldErrors.category && (
                <p className="mt-1 text-xs text-[#b91c1c]">{fieldErrors.category}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="dash-proj-price"
                className="block text-xs font-semibold text-[#1d1d1f]"
              >
                Harga disepakati (Rp)
              </label>
              <input
                id="dash-proj-price"
                type="number"
                min={1}
                step={1}
                required
                value={projectPrice}
                onChange={(e) => setProjectPrice(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm tabular-nums text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
              />
              {fieldErrors.price && (
                <p className="mt-1 text-xs text-[#b91c1c]">{fieldErrors.price}</p>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="dash-client-name"
                className="block text-xs font-semibold text-[#1d1d1f]"
              >
                Nama Klien
              </label>
              <input
                id="dash-client-name"
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Sari · Warung Mbak Sari"
                className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f] placeholder:text-[#6e6e73] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
              />
              {fieldErrors.client_name && (
                <p className="mt-1 text-xs text-[#b91c1c]">{fieldErrors.client_name}</p>
              )}
            </div>
            <div>
              <label
                htmlFor="dash-client-wa"
                className="block text-xs font-semibold text-[#1d1d1f]"
              >
                WhatsApp Klien (opsional)
              </label>
              <input
                id="dash-client-wa"
                type="tel"
                value={clientWhatsapp}
                onChange={(e) => setClientWhatsapp(e.target.value)}
                placeholder="081234567890"
                className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f] placeholder:text-[#6e6e73] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
              />
              {fieldErrors.client_whatsapp && (
                <p className="mt-1 text-xs text-[#b91c1c]">{fieldErrors.client_whatsapp}</p>
              )}
            </div>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-[#b91c1c]/30 bg-[#fef2f2] px-3 py-2 text-xs font-medium text-[#b91c1c]"
            >
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-[#e5e5ea] pt-4">
            <button
              type="button"
              disabled={creating}
              onClick={handleClose}
              className="inline-flex h-11 cursor-pointer items-center rounded-lg border border-[#d2d2d7] bg-white px-4 text-sm font-medium text-[#1d1d1f] hover:bg-[#f5f5f7] disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex h-11 cursor-pointer items-center rounded-lg bg-[#158477] px-5 text-sm font-medium text-white hover:bg-[#11786c] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {creating ? "Membuat proyek..." : "Buat proyek"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
