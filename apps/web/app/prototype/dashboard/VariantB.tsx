"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Plus,
  Search,
  User,
  X,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import {
  CATEGORY_LABELS,
  CONTRACT_STATUS_META,
  type Category,
  type DashboardVariantProps,
  formatRupiah,
} from "./mockDashboardData";

type DrawerMode = "create" | "profile" | null;
type LedgerFilter = "all" | "action" | "done";

/**
 * Varian B — Ledger & Laci Aksi
 * Tanpa sidebar; fokus pada strip prioritas atas, tabel ledger proyek padat-informasi, dan slide-over drawer kanan.
 */
export function VariantB({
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
  const [drawer, setDrawer] = useState<DrawerMode>(null);
  const [filter, setFilter] = useState<LedgerFilter>("all");
  const [query, setQuery] = useState("");

  // Create form state
  const [projectName, setProjectName] = useState("");
  const [projectCategory, setProjectCategory] = useState<Category>("graphic_design");
  const [clientName, setClientName] = useState("");
  const [clientWhatsapp, setClientWhatsapp] = useState("");
  const [projectPrice, setProjectPrice] = useState("1500000");
  const [formError, setFormError] = useState<string | null>(null);

  // Profile drawer state
  const [profName, setProfName] = useState(profile.fullName);
  const [profCity, setProfCity] = useState(profile.city);
  const [profCategory, setProfCategory] = useState<Category>(profile.primaryCategory);
  const [profBio, setProfBio] = useState(profile.bio);

  const drawerCloseRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!drawer) return;
    drawerCloseRef.current?.focus();
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setDrawer(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawer]);

  const isFreelancer = role === "freelancer";

  const urgentProjects = projects.filter((p) =>
    isFreelancer ? p.needsFreelancerAction : p.needsClientAction,
  );

  const filteredProjects = projects.filter((p) => {
    const q = query.trim().toLowerCase();
    if (
      q &&
      !p.name.toLowerCase().includes(q) &&
      !p.clientName.toLowerCase().includes(q) &&
      !p.freelancerName.toLowerCase().includes(q)
    ) {
      return false;
    }
    if (filter === "action") {
      return isFreelancer ? p.needsFreelancerAction : p.needsClientAction;
    }
    if (filter === "done") {
      return p.completedMilestones === p.totalMilestones && p.unpaidAmount === 0;
    }
    return true;
  });

  function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    const err = actions.createProject({
      name: projectName,
      category: projectCategory,
      client_name: clientName,
      client_whatsapp: clientWhatsapp,
      price: Number(projectPrice),
    });
    if (err) {
      setFormError(err);
      return;
    }
    setProjectName("");
    setClientName("");
    setClientWhatsapp("");
    setProjectPrice("1500000");
    setFormError(null);
    setDrawer(null);
  }

  function handleProfileSubmit(e: React.FormEvent) {
    e.preventDefault();
    actions.updateProfile({
      fullName: profName,
      city: profCity,
      primaryCategory: profCategory,
      bio: profBio,
    });
    setDrawer(null);
  }

  return (
    <div className="min-h-svh bg-[#f5f5f7] pb-24 text-[#1d1d1f] [color-scheme:light]">
      {/* Top Navbar Penuh */}
      <header className="sticky top-0 z-20 border-b border-[#e5e5ea] bg-white">
        <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo className="text-lg text-[#1d1d1f]" />
            <div className="hidden h-4 w-px bg-[#d2d2d7] sm:block" aria-hidden />
            <span className="hidden text-xs font-medium text-[#6e6e73] sm:inline">
              {isFreelancer ? `${profile.fullName} · ${profile.city}` : clientUser.fullName}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Simulasi Peran & Kondisi */}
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
                onClick={() => {
                  setDrawer(null);
                  actions.setRole("client");
                }}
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

            {isFreelancer && (
              <button
                type="button"
                onClick={() => setDrawer("profile")}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-3 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
              >
                <User size={14} aria-hidden />
                Profil
              </button>
            )}

            <button
              type="button"
              onClick={() => (isFreelancer ? setDrawer("create") : actions.createSampleBrief())}
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-[#158477] px-3.5 text-xs font-medium text-white hover:bg-[#11786c]"
            >
              <Plus size={14} aria-hidden />
              {isFreelancer ? "Buat proyek baru" : "Posting Brief"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1160px] space-y-6 px-4 pt-7 sm:px-6">
        {/* Strip Perlu Perhatianmu */}
        {urgentProjects.length > 0 && (
          <section
            aria-label="Perlu perhatianmu"
            className="rounded-xl border border-[#4ad0be] bg-white p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-2 text-xs font-semibold text-[#11786c]">
                <AlertCircle size={15} aria-hidden />
                Perlu perhatianmu ({urgentProjects.length} proyek)
              </p>
              <span className="text-xs text-[#6e6e73]" aria-live="polite">
                {lastEvent}
              </span>
            </div>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {urgentProjects.map((p) => (
                <Link
                  key={p.id}
                  href={isFreelancer ? "/prototype/project?variant=B" : "/prototype/client?variant=B"}
                  className="flex items-center justify-between gap-3 rounded-lg border border-[#e5e5ea] bg-[#fbfbfd] px-3.5 py-2.5 text-xs transition-colors hover:border-[#158477] hover:bg-white"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#1d1d1f]">{p.name}</p>
                    <p className="truncate text-[#11786c]">
                      {isFreelancer ? p.actionHintFreelancer : p.actionHintClient}
                    </p>
                  </div>
                  <ExternalLink size={14} className="shrink-0 text-[#6e6e73]" aria-hidden />
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Tabel Ledger Proyek */}
        <section className="space-y-3">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-xl font-semibold text-[#1d1d1f]">
                {isFreelancer ? "Daftar Proyek & Status" : "Proyek Klien"}
              </h1>
              {!isFreelancer && (
                <p className="text-xs text-[#6e6e73]">
                  Klik tautan proyek untuk membuka halaman /p/{"{token}"} tanpa login ulang.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-[#d2d2d7] bg-white p-0.5 text-xs">
                {(
                  [
                    { id: "all", label: "Semua" },
                    { id: "action", label: "Perlu aksi" },
                    { id: "done", label: "Selesai" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFilter(item.id)}
                    className={`cursor-pointer rounded-md px-2.5 py-1 font-medium ${
                      filter === item.id ? "bg-[#1d1d1f] text-white" : "text-[#6e6e73]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search
                  size={14}
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#6e6e73]"
                  aria-hidden
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari proyek..."
                  aria-label="Cari di tabel proyek"
                  className="h-9 w-48 rounded-lg border border-[#d2d2d7] bg-white pr-3 pl-8 text-xs text-[#1d1d1f] focus-visible:outline-2 focus-visible:outline-[#158477]"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#e5e5ea] bg-white">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b border-[#e5e5ea] bg-[#fbfbfd] text-xs font-semibold text-[#6e6e73]">
                <tr>
                  <th className="px-5 py-3.5">Proyek</th>
                  <th className="px-4 py-3.5">{isFreelancer ? "Klien" : "Freelancer"}</th>
                  <th className="px-4 py-3.5">Kontrak</th>
                  <th className="px-4 py-3.5">Milestone</th>
                  <th className="px-4 py-3.5">Nilai & Tagihan</th>
                  <th className="px-5 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f5f5f7]">
                {filteredProjects.length > 0 ? (
                  filteredProjects.map((p) => {
                    const meta = CONTRACT_STATUS_META[p.contractStatus];
                    return (
                      <tr key={p.id} className="hover:bg-[#fbfbfd]">
                        <td className="px-5 py-4">
                          <p className="font-semibold text-[#1d1d1f]">{p.name}</p>
                          <p className="text-xs text-[#6e6e73]">
                            {CATEGORY_LABELS[p.category]} · {p.updatedAtLabel}
                          </p>
                        </td>
                        <td className="px-4 py-4 text-xs text-[#48484d]">
                          {isFreelancer ? p.clientName : p.freelancerName}
                        </td>
                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${meta.toneClass}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-xs text-[#48484d]">
                          <p className="font-medium text-[#1d1d1f]">{p.activeMilestoneLabel}</p>
                          <p className="text-[11px] text-[#6e6e73]">
                            {isFreelancer ? p.actionHintFreelancer : p.actionHintClient}
                          </p>
                        </td>
                        <td className="px-4 py-4">
                          <p className="font-semibold tabular-nums text-[#1d1d1f]">
                            {formatRupiah(p.price)}
                          </p>
                          <p className="text-[11px] tabular-nums text-[#6e6e73]">
                            {p.unpaidAmount > 0
                              ? `${formatRupiah(p.unpaidAmount)} belum lunas`
                              : p.paidAmount > 0
                              ? "Semua Tagihan lunas"
                              : "Belum ada Tagihan"}
                          </p>
                        </td>
                        <td className="px-5 py-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            {isFreelancer && (
                              <button
                                type="button"
                                onClick={() => actions.copyClientLink(p.id, p.clientLink)}
                                title="Salin link proyek Klien"
                                className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-[#d2d2d7] bg-white px-2.5 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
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
                              href={
                                isFreelancer
                                  ? "/prototype/project?variant=B"
                                  : "/prototype/client?variant=B"
                              }
                              className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#1d1d1f] px-3 text-xs font-medium text-white hover:bg-[#48484d]"
                            >
                              Buka
                              <ExternalLink size={12} aria-hidden />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center text-sm text-[#6e6e73]">
                      {projects.length === 0
                        ? isFreelancer
                          ? 'Belum ada proyek. Klik "Buat proyek baru" di kanan atas untuk memulai.'
                          : 'Belum ada proyek. Klik "Posting Brief" untuk menerima Penawaran.'
                        : "Tidak ada proyek yang sesuai pencarian/filter."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Papan Brief Ringkas */}
        {briefs.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-[#1d1d1f]">
              {isFreelancer ? "Brief Terbaru di Papan" : "Brief Aktifmu"}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {briefs.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#e5e5ea] bg-white p-4"
                >
                  <div>
                    <p className="text-xs text-[#6e6e73]">
                      {CATEGORY_LABELS[b.category]} · {b.city}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-[#1d1d1f]">{b.title}</p>
                    <p className="mt-0.5 text-xs tabular-nums text-[#6e6e73]">
                      Anggaran {formatRupiah(b.budget)} · {b.offerCount} Penawaran
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => (isFreelancer ? setDrawer("create") : actions.createSampleBrief())}
                    className="inline-flex h-9 shrink-0 cursor-pointer items-center rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                  >
                    {isFreelancer ? "Tawar" : "Tinjau"}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Slide-Over Drawer Kanan */}
      {drawer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="vb-drawer-title"
          className="fixed inset-0 z-50 flex justify-end bg-[#1d1d1f]/50 backdrop-blur-xs"
          onClick={() => setDrawer(null)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col justify-between overflow-y-auto border-l border-[#d2d2d7] bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between border-b border-[#e5e5ea] pb-4">
                <h2 id="vb-drawer-title" className="text-lg font-semibold text-[#1d1d1f]">
                  {drawer === "create" ? "Buat proyek baru" : "Profil Freelancer"}
                </h2>
                <button
                  ref={drawerCloseRef}
                  type="button"
                  onClick={() => setDrawer(null)}
                  aria-label="Tutup laci"
                  className="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg border border-[#e5e5ea] text-[#1d1d1f] hover:bg-[#f5f5f7]"
                >
                  <X size={18} aria-hidden />
                </button>
              </div>

              {drawer === "create" ? (
                <form id="vb-create-form" onSubmit={handleCreateSubmit} className="mt-5 space-y-4">
                  <div>
                    <label htmlFor="vb-name" className="block text-xs font-semibold text-[#1d1d1f]">
                      Nama proyek
                    </label>
                    <input
                      id="vb-name"
                      type="text"
                      required
                      value={projectName}
                      onChange={(e) => setProjectName(e.target.value)}
                      placeholder="Contoh: Logo Kopi Tuku"
                      className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f]"
                    />
                  </div>
                  <div>
                    <label htmlFor="vb-cat" className="block text-xs font-semibold text-[#1d1d1f]">
                      Kategori
                    </label>
                    <select
                      id="vb-cat"
                      value={projectCategory}
                      onChange={(e) => setProjectCategory(e.target.value as Category)}
                      className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f]"
                    >
                      {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="vb-client" className="block text-xs font-semibold text-[#1d1d1f]">
                      Nama Klien
                    </label>
                    <input
                      id="vb-client"
                      type="text"
                      required
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="Rina · Kopi Senja"
                      className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f]"
                    />
                  </div>
                  <div>
                    <label htmlFor="vb-wa" className="block text-xs font-semibold text-[#1d1d1f]">
                      WhatsApp Klien (opsional)
                    </label>
                    <input
                      id="vb-wa"
                      type="tel"
                      value={clientWhatsapp}
                      onChange={(e) => setClientWhatsapp(e.target.value)}
                      placeholder="081234567890"
                      className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f]"
                    />
                  </div>
                  <div>
                    <label htmlFor="vb-price" className="block text-xs font-semibold text-[#1d1d1f]">
                      Harga Kontrak (Rp)
                    </label>
                    <input
                      id="vb-price"
                      type="number"
                      min={1}
                      required
                      value={projectPrice}
                      onChange={(e) => setProjectPrice(e.target.value)}
                      className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm tabular-nums text-[#1d1d1f]"
                    />
                  </div>
                  {formError && (
                    <p role="alert" className="text-xs font-medium text-[#b91c1c]">
                      {formError}
                    </p>
                  )}
                </form>
              ) : (
                <form id="vb-prof-form" onSubmit={handleProfileSubmit} className="mt-5 space-y-4">
                  <div>
                    <label htmlFor="vb-pname" className="block text-xs font-semibold text-[#1d1d1f]">
                      Nama tampil
                    </label>
                    <input
                      id="vb-pname"
                      type="text"
                      value={profName}
                      onChange={(e) => setProfName(e.target.value)}
                      className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f]"
                    />
                  </div>
                  <div>
                    <label htmlFor="vb-pcity" className="block text-xs font-semibold text-[#1d1d1f]">
                      Kota
                    </label>
                    <input
                      id="vb-pcity"
                      type="text"
                      value={profCity}
                      onChange={(e) => setProfCity(e.target.value)}
                      className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f]"
                    />
                  </div>
                  <div>
                    <label htmlFor="vb-pcat" className="block text-xs font-semibold text-[#1d1d1f]">
                      Kategori utama
                    </label>
                    <select
                      id="vb-pcat"
                      value={profCategory}
                      onChange={(e) => setProfCategory(e.target.value as Category)}
                      className="mt-1 h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f]"
                    >
                      {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="vb-pbio" className="block text-xs font-semibold text-[#1d1d1f]">
                      Bio singkat
                    </label>
                    <textarea
                      id="vb-pbio"
                      rows={3}
                      value={profBio}
                      onChange={(e) => setProfBio(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] p-3 text-sm text-[#1d1d1f]"
                    />
                  </div>
                </form>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-2 border-t border-[#e5e5ea] pt-4">
              <button
                type="button"
                onClick={() => setDrawer(null)}
                className="inline-flex h-11 cursor-pointer items-center rounded-lg border border-[#d2d2d7] bg-white px-4 text-sm font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
              >
                Tutup
              </button>
              <button
                type="submit"
                form={drawer === "create" ? "vb-create-form" : "vb-prof-form"}
                className="inline-flex h-11 cursor-pointer items-center rounded-lg bg-[#158477] px-5 text-sm font-medium text-white hover:bg-[#11786c]"
              >
                {drawer === "create" ? "Buat proyek" : "Simpan profil"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
