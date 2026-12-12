"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ExternalLink, Upload } from "lucide-react";
import { extractApiErrorMessage } from "@/components/dashboard/dashboardModel";
import { PortfolioGallery } from "./PortfolioGallery";
import {
  validatePortfolioLink,
  validateProfileInput,
  type FreelancerProfile,
  type PortfolioItem,
  type ProfileField,
} from "./profileModel";
import { useCategories } from "@/components/category/useCategories";

const inputClass =
  "mt-1 block h-11 w-full rounded-lg border border-[#d2d2d7] bg-white px-3 text-sm text-[#1d1d1f] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#158477]";

async function readError(res: Response | null, fallback: string) {
  if (!res) return "Server API tidak terjangkau.";
  return extractApiErrorMessage(await res.json().catch(() => null), fallback);
}

export function FreelancerProfileEditor({ initialProfile }: { initialProfile: FreelancerProfile }) {
  const [categories] = useCategories();
  const router = useRouter();
  const [form, setForm] = useState<Record<ProfileField, string>>({
    full_name: initialProfile.full_name,
    city: initialProfile.city ?? "",
    category: initialProfile.category ?? "",
  });
  const [errors, setErrors] = useState<Partial<Record<ProfileField, string>>>({});
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>(initialProfile.portfolio);
  const [link, setLink] = useState("");
  const [status, setStatus] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    const result = validateProfileInput(form);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    const res = await fetch("/api/profile", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(result.payload),
    }).catch(() => null);
    setSaving(false);
    if (!res?.ok) {
      setStatus({ tone: "error", text: await readError(res, "Profil gagal disimpan.") });
      return;
    }
    setStatus({ tone: "ok", text: "Profil tersimpan." });
    router.refresh();
  }

  async function addItem(request: Promise<Response>, fallback: string) {
    const res = await request.catch(() => null);
    if (!res?.ok) {
      setStatus({ tone: "error", text: await readError(res, fallback) });
      return false;
    }
    const item = (await res.json()) as PortfolioItem;
    setPortfolio((items) => [...items, item]);
    setStatus(null);
    return true;
  }

  async function uploadImage(file: File) {
    setUploading(true);
    await addItem(
      fetch(`/api/profile/portfolio/images?name=${encodeURIComponent(file.name)}`, {
        method: "POST",
        headers: { "content-type": "application/octet-stream" },
        body: file,
      }),
      "Gambar gagal diunggah.",
    );
    setUploading(false);
  }

  async function addLink(e: FormEvent) {
    e.preventDefault();
    const result = validatePortfolioLink(link);
    if (!result.ok) {
      setStatus({ tone: "error", text: result.error });
      return;
    }
    const added = await addItem(
      fetch("/api/profile/portfolio/links", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: result.url }),
      }),
      "Link gagal disimpan.",
    );
    if (added) setLink("");
  }

  async function remove(id: number) {
    setBusyId(id);
    const res = await fetch(`/api/profile/portfolio/${id}`, { method: "DELETE" }).catch(() => null);
    setBusyId(null);
    if (!res?.ok) {
      setStatus({ tone: "error", text: await readError(res, "Portofolio gagal dihapus.") });
      return;
    }
    setPortfolio((items) => items.filter((i) => i.id !== id));
  }

  const fieldError = (field: ProfileField) =>
    errors[field] && (
      <p id={`profile-${field}-error`} className="mt-1 text-xs text-[#b91c1c]">
        {errors[field]}
      </p>
    );

  return (
    <div className="space-y-4">
      <form onSubmit={save} noValidate className="rounded-2xl border border-[#e5e5ea] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#f0f0f3] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#1d1d1f]">Profil Freelancer</h2>
            <p className="text-xs text-[#6e6e73]">Klien melihat profil ini saat menilai Penawaranmu.</p>
          </div>
          <Link
            href={`/freelancers/${initialProfile.id}`}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#d2d2d7] px-3 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
          >
            <ExternalLink size={14} aria-hidden />
            Lihat seperti Klien
          </Link>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="profile-full_name" className="block text-xs font-semibold text-[#1d1d1f]">
              Nama
            </label>
            <input
              id="profile-full_name"
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              aria-invalid={!!errors.full_name}
              aria-describedby={errors.full_name ? "profile-full_name-error" : undefined}
              className={inputClass}
            />
            {fieldError("full_name")}
          </div>
          <div>
            <label htmlFor="profile-city" className="block text-xs font-semibold text-[#1d1d1f]">
              Kota
            </label>
            <input
              id="profile-city"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              aria-invalid={!!errors.city}
              aria-describedby={errors.city ? "profile-city-error" : undefined}
              className={inputClass}
            />
            {fieldError("city")}
          </div>
          <div>
            <label htmlFor="profile-category" className="block text-xs font-semibold text-[#1d1d1f]">
              Kategori
            </label>
            <select
              id="profile-category"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              aria-invalid={!!errors.category}
              aria-describedby={errors.category ? "profile-category-error" : undefined}
              className={inputClass}
            >
              <option value="">Pilih kategori</option>
              {/* Kategori nonaktif (atau daftar belum termuat) tetap tampil sebagai slug agar profil bisa disimpan. */}
              {form.category && !categories.some((c) => c.slug === form.category) && (
                <option value={form.category}>{form.category}</option>
              )}
              {categories.map(({ slug: value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            {fieldError("category")}
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-11 cursor-pointer items-center rounded-lg bg-[#158477] px-5 text-sm font-medium text-white hover:bg-[#11786c] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Menyimpan…" : "Simpan profil"}
          </button>
        </div>
      </form>

      <section className="space-y-4 rounded-2xl border border-[#e5e5ea] bg-white p-6" aria-labelledby="portfolio-title">
        <div>
          <h2 id="portfolio-title" className="text-base font-semibold text-[#1d1d1f]">
            Portofolio
          </h2>
          <p className="text-xs text-[#6e6e73]">Gambar PNG atau JPG (maks 20 MB) atau link karya.</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-[#d2d2d7] bg-white px-4 text-sm font-medium text-[#1d1d1f] hover:bg-[#f5f5f7] has-[:disabled]:opacity-50">
            <Upload size={16} aria-hidden />
            {uploading ? "Mengunggah…" : "Unggah gambar"}
            <input
              type="file"
              accept="image/png,image/jpeg"
              disabled={uploading}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void uploadImage(file);
              }}
            />
          </label>
          <form onSubmit={addLink} className="flex min-w-0 flex-1 gap-2">
            <label htmlFor="portfolio-link" className="sr-only">
              Link portofolio
            </label>
            <input
              id="portfolio-link"
              type="url"
              placeholder="https://www.behance.net/namamu"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              className={`${inputClass} mt-0`}
            />
            <button
              type="submit"
              className="inline-flex h-11 shrink-0 cursor-pointer items-center rounded-lg bg-[#1d1d1f] px-4 text-sm font-medium text-white hover:bg-[#48484d]"
            >
              Tambah link
            </button>
          </form>
        </div>
        <PortfolioGallery items={portfolio} onDelete={(id) => void remove(id)} busyId={busyId} />
      </section>

      {status && (
        <p
          role={status.tone === "error" ? "alert" : "status"}
          className={`text-xs ${status.tone === "error" ? "text-[#b91c1c]" : "text-[#11786c]"}`}
        >
          {status.text}
        </p>
      )}
    </div>
  );
}
