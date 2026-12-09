"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  ExternalLink,
  Plus,
  ShieldCheck,
  User,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import {
  CATEGORY_LABELS,
  CONTRACT_STATUS_META,
  type Category,
  type DashboardProjectSummary,
  type DashboardVariantProps,
  formatRupiah,
} from "./mockDashboardData";

/**
 * Varian C — Meja Kerja Split
 * Kolom kiri mengelompokkan proyek per fase tindakan; kolom kanan selalu siap untuk membuat proyek baru (Jalur Pintas) & menyunting profil.
 */
export function VariantC({
  role,
  mode,
  profile,
  clientUser,
  projects,
  briefs,
  copiedProjectId,
  lastEvent,
  actions,
}: DashboardVariantProps) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState<Category>("graphic_design");
  const [clientName, setClientName] = useState("");
  const [clientWhatsapp, setClientWhatsapp] = useState("");
  const [price, setPrice] = useState("1500000");
  const [error, setError] = useState<string | null>(null);

  const isFreelancer = role === "freelancer";

  const bucketAction = projects.filter((p) =>
    isFreelancer ? p.needsFreelancerAction : p.needsClientAction,
  );
  const bucketWaiting = projects.filter(
    (p) =>
      !(isFreelancer ? p.needsFreelancerAction : p.needsClientAction) &&
      !(p.completedMilestones === p.totalMilestones && p.unpaidAmount === 0),
  );
  const bucketDone = projects.filter(
    (p) => p.completedMilestones === p.totalMilestones && p.unpaidAmount === 0,
  );

  function handleQuickCreate(e: React.FormEvent) {
    e.preventDefault();
    const err = actions.createProject({
      name,
      category,
      client_name: clientName,
      client_whatsapp: clientWhatsapp,
      price: Number(price),
    });
    if (err) {
      setError(err);
      return;
    }
    setName("");
    setClientName("");
    setClientWhatsapp("");
    setPrice("1500000");
    setError(null);
  }

  function renderBucket(title: string, items: DashboardProjectSummary[], accentDotClass: string) {
    if (items.length === 0) return null;
    return (
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <span className={`inline-block size-2 rounded-full ${accentDotClass}`} aria-hidden />
          <h2 className="text-sm font-semibold text-[#1d1d1f]">
            {title}{" "}
            <span className="font-mono text-xs font-normal tabular-nums text-[#6e6e73]">
              ({items.length})
            </span>
          </h2>
        </div>

        <div className="space-y-2.5">
          {items.map((p) => {
            const meta = CONTRACT_STATUS_META[p.contractStatus];
            const stepContractDone = p.contractStatus === "approved";
            const stepConceptDone = p.completedMilestones >= 1;
            const stepFinalDone = p.completedMilestones >= 2;

            return (
              <article
                key={p.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-[#e5e5ea] bg-white p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-[#1d1d1f]">{p.name}</h3>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.toneClass}`}
                    >
                      {meta.label}
                    </span>
                  </div>

                  <p className="text-xs text-[#6e6e73]">
                    {CATEGORY_LABELS[p.category]} ·{" "}
                    {isFreelancer ? p.clientName : `Oleh ${p.freelancerName}`} ·{" "}
                    <span className="font-semibold tabular-nums text-[#1d1d1f]">
                      {formatRupiah(p.price)}
                    </span>
                  </p>

                  {/* Mini 3-Langkah Lifecycle */}
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-[#6e6e73]">
                    <span className="inline-flex items-center gap-1">
                      <span
                        className={`size-2 rounded-full ${
                          stepContractDone ? "bg-[#3b6d11]" : "bg-[#d2d2d7]"
                        }`}
                      />
                      Kontrak
                    </span>
                    <span className="text-[#d2d2d7]">→</span>
                    <span className="inline-flex items-center gap-1">
                      <span
                        className={`size-2 rounded-full ${
                          stepConceptDone ? "bg-[#3b6d11]" : "bg-[#d2d2d7]"
                        }`}
                      />
                      Konsep
                    </span>
                    <span className="text-[#d2d2d7]">→</span>
                    <span className="inline-flex items-center gap-1">
                      <span
                        className={`size-2 rounded-full ${
                          stepFinalDone ? "bg-[#3b6d11]" : "bg-[#d2d2d7]"
                        }`}
                      />
                      Final
                    </span>
                    <span className="font-medium text-[#11786c]">
                      · {isFreelancer ? p.actionHintFreelancer : p.actionHintClient}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {isFreelancer && (
                    <button
                      type="button"
                      onClick={() => actions.copyClientLink(p.id, p.clientLink)}
                      className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-3 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                    >
                      {copiedProjectId === p.id ? (
                        <>
                          <Check size={13} className="text-[#3b6d11]" aria-hidden />
                          Tersalin
                        </>
                      ) : (
                        <>
                          <Copy size={13} aria-hidden />
                          Link
                        </>
                      )}
                    </button>
                  )}
                  <Link
                    href={isFreelancer ? "/prototype/project?variant=B" : "/prototype/client?variant=B"}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#1d1d1f] px-3.5 text-xs font-medium text-white hover:bg-[#48484d]"
                  >
                    {isFreelancer ? "Kelola" : "Buka link proyek"}
                    <ExternalLink size={12} aria-hidden />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <div className="min-h-svh bg-[#f5f5f7] pb-24 text-[#1d1d1f] [color-scheme:light]">
      <header className="border-b border-[#e5e5ea] bg-white">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo className="text-lg text-[#1d1d1f]" />
            <span className="text-[#d2d2d7]" aria-hidden>
              /
            </span>
            <h1 className="text-sm font-semibold text-[#1d1d1f]">
              Dashboard {isFreelancer ? profile.fullName : clientUser.fullName}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#e5e5ea] bg-[#f5f5f7] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => actions.setRole("freelancer")}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-medium ${
                  isFreelancer ? "bg-white text-[#1d1d1f]" : "text-[#6e6e73]"
                }`}
              >
                Freelancer
              </button>
              <button
                type="button"
                onClick={() => actions.setRole("client")}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-medium ${
                  !isFreelancer ? "bg-white text-[#1d1d1f]" : "text-[#6e6e73]"
                }`}
              >
                Klien
              </button>
            </div>

            <div className="inline-flex rounded-lg border border-[#e5e5ea] bg-[#f5f5f7] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => actions.setMode("populated")}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-medium ${
                  mode === "populated" ? "bg-white text-[#1d1d1f]" : "text-[#6e6e73]"
                }`}
              >
                Terisi
              </button>
              <button
                type="button"
                onClick={() => actions.setMode("empty")}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-medium ${
                  mode === "empty" ? "bg-white text-[#1d1d1f]" : "text-[#6e6e73]"
                }`}
              >
                Kosong
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1280px] gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[1fr_376px] lg:items-start">
        {/* Kolom Kiri — Kelompok Proyek */}
        <div className="space-y-6">
          {projects.length > 0 ? (
            <>
              {renderBucket("Perlu aksi sekarang", bucketAction, "bg-[#158477]")}
              {renderBucket("Sedang berjalan / menunggu Klien", bucketWaiting, "bg-[#4ad0be]")}
              {renderBucket("Selesai & Lunas", bucketDone, "bg-[#3b6d11]")}
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-[#d2d2d7] bg-white p-10 text-center">
              <p className="text-base font-semibold text-[#1d1d1f]">
                {isFreelancer
                  ? "Belum ada proyek yang berjalan."
                  : "Kamu belum memiliki proyek aktif."}
              </p>
              <p className="mx-auto mt-1.5 max-w-md text-xs text-[#6e6e73]">
                {isFreelancer
                  ? "Gunakan panel kanan untuk langsung membuat proyek baru bagi Klien WhatsApp."
                  : "Posting Brief baru agar Freelancer bisa mengirim Penawaran harga dan durasi."}
              </p>
            </div>
          )}

          <p className="text-xs text-[#6e6e73]" aria-live="polite">
            Status terbaru: <span className="font-medium text-[#1d1d1f]">{lastEvent}</span>
          </p>
        </div>

        {/* Kolom Kanan Sticky — Aksi Cepat & Profil */}
        <aside className="space-y-5 lg:sticky lg:top-6">
          {isFreelancer ? (
            <>
              {/* Form Buat Proyek Cepat (Jalur Pintas WhatsApp) */}
              <section className="rounded-xl border border-[#d2d2d7] bg-white p-5">
                <h2 className="text-base font-semibold text-[#1d1d1f]">Buat proyek cepat</h2>
                <p className="mt-0.5 text-xs text-[#6e6e73]">
                  Untuk Klien dari WhatsApp: langsung buat draft Kontrak & link `/p/{"{token}"}`.
                </p>

                <form onSubmit={handleQuickCreate} className="mt-4 space-y-3">
                  <div>
                    <label htmlFor="vc-name" className="block text-xs font-semibold text-[#1d1d1f]">
                      Nama proyek
                    </label>
                    <input
                      id="vc-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Contoh: Logo Kopi Senja"
                      className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f]"
                    />
                  </div>

                  <div>
                    <label htmlFor="vc-cat" className="block text-xs font-semibold text-[#1d1d1f]">
                      Kategori
                    </label>
                    <select
                      id="vc-cat"
                      value={category}
                      onChange={(e) => setCategory(e.target.value as Category)}
                      className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f]"
                    >
                      {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                    <div>
                      <label htmlFor="vc-client" className="block text-xs font-semibold text-[#1d1d1f]">
                        Nama Klien
                      </label>
                      <input
                        id="vc-client"
                        type="text"
                        required
                        value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        placeholder="Rina · Kopi Senja"
                        className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f]"
                      />
                    </div>
                    <div>
                      <label htmlFor="vc-wa" className="block text-xs font-semibold text-[#1d1d1f]">
                        WhatsApp (opsional)
                      </label>
                      <input
                        id="vc-wa"
                        type="tel"
                        value={clientWhatsapp}
                        onChange={(e) => setClientWhatsapp(e.target.value)}
                        placeholder="081234567890"
                        className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f]"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="vc-price" className="block text-xs font-semibold text-[#1d1d1f]">
                      Harga Kontrak (Rp)
                    </label>
                    <input
                      id="vc-price"
                      type="number"
                      min={1}
                      required
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm tabular-nums text-[#1d1d1f]"
                    />
                  </div>

                  {error && (
                    <p role="alert" className="text-xs font-medium text-[#b91c1c]">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#158477] px-4 text-sm font-medium text-white hover:bg-[#11786c]"
                  >
                    <Plus size={16} aria-hidden />
                    Buat proyek & dapatkan link
                  </button>
                </form>
              </section>

              {/* Kartu Profil Freelancer Ringkas */}
              <section className="rounded-xl border border-[#e5e5ea] bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex size-9 items-center justify-center rounded-full bg-[#f5f5f7] text-[#1d1d1f]">
                      <User size={16} aria-hidden />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-[#1d1d1f]">{profile.fullName}</p>
                      <p className="text-xs text-[#6e6e73]">
                        {profile.city} · {CATEGORY_LABELS[profile.primaryCategory]}
                      </p>
                    </div>
                  </div>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-[#48484d]">{profile.bio}</p>
              </section>
            </>
          ) : (
            <>
              <section className="rounded-xl border border-[#e5e5ea] bg-white p-5 space-y-3">
                <div className="flex items-center gap-2 text-[#11786c]">
                  <ShieldCheck size={18} aria-hidden />
                  <h2 className="text-sm font-semibold text-[#1d1d1f]">Satu Jalur Aksi Klien</h2>
                </div>
                <p className="text-xs leading-relaxed text-[#6e6e73]">
                  Seluruh persetujuan Kontrak, pilihan konsep Milestone, dan pengecekan Tagihan berlangsung melalui link unik{" "}
                  <code className="font-mono text-[#1d1d1f]">/p/{"{token}"}</code> agar sinkron antara kamu dan link WhatsApp.
                </p>
                <button
                  type="button"
                  onClick={actions.createSampleBrief}
                  className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#158477] px-4 text-sm font-medium text-white hover:bg-[#11786c]"
                >
                  <Plus size={16} aria-hidden />
                  Posting Brief Baru
                </button>
              </section>

              {briefs.length > 0 && (
                <section className="rounded-xl border border-[#e5e5ea] bg-white p-5 space-y-3">
                  <h3 className="text-xs font-semibold text-[#6e6e73] uppercase">
                    Brief Aktif ({briefs.length})
                  </h3>
                  {briefs.map((b) => (
                    <div key={b.id} className="border-t border-[#f5f5f7] pt-3 first:border-t-0 first:pt-0">
                      <p className="text-xs font-semibold text-[#1d1d1f]">{b.title}</p>
                      <p className="mt-0.5 text-[11px] tabular-nums text-[#6e6e73]">
                        {formatRupiah(b.budget)} · {b.offerCount} Penawaran masuk
                      </p>
                    </div>
                  ))}
                </section>
              )}
            </>
          )}
        </aside>
      </main>
    </div>
  );
}
