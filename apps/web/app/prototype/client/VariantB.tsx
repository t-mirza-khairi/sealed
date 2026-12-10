"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Clock,
  Eye,
  FileArchive,
  FileText,
  Layers,
  Lock,
  Receipt,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import { Logo, LogoMark } from "@/components/Logo";
import {
  CATEGORY_LABELS,
  CLIENT_SCENARIOS,
  CONTRACT_STATUS_META,
  type ClientScenarioPreset,
  type ClientVariantProps,
  type FileView,
  MILESTONE_STATUS_META,
  SCOPE_FIELDS,
  formatApprovedAt,
  formatRupiah,
  isConceptMilestone,
} from "./mockClientData";

/**
 * Varian B — Sidebar Selaras (Polished sesuai DESIGN.md & ui-ux-pro-max)
 * Sidebar langkah proyek di kiri, kanvas fokus tunggal di kanan, dan modal lightbox untuk preview ber-watermark.
 */
export function VariantB({
  preset,
  project,
  draftWaiting,
  approvalName,
  draftSelections,
  lastEvent,
  actions,
}: ClientVariantProps) {
  const [manualSection, setManualSection] = useState<string | null>(null);
  const [lightboxFile, setLightboxFile] = useState<{
    file: FileView;
    milestoneId: number;
    canPick: boolean;
  } | null>(null);
  const lightboxCloseRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!lightboxFile) return;
    lightboxCloseRef.current?.focus();

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setLightboxFile(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxFile]);

  function handleLoadScenario(nextPreset: ClientScenarioPreset) {
    setManualSection(null);
    setLightboxFile(null);
    actions.loadScenario(nextPreset);
  }

  // Kondisi 409 — Kontrak masih draft di sisi Freelancer
  if (draftWaiting || !project) {
    return (
      <div className="grid min-h-svh bg-[#f5f5f7] pb-24 text-[#1d1d1f] [color-scheme:light] lg:grid-cols-[300px_1fr]">
        <aside className="flex flex-col justify-between border-b border-[#e5e5ea] bg-white p-5 lg:sticky lg:top-0 lg:h-svh lg:border-r lg:border-b-0">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <Logo className="text-lg text-[#1d1d1f]" />
              <span className="rounded-full border border-[#4ad0be] bg-white px-2.5 py-0.5 text-xs font-medium text-[#11786c]">
                Akses Klien
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#6e6e73]">
              Tautan proyek ini terbuka tanpa login. Halaman otomatis siap setelah Freelancer mengirim Kontrak.
            </p>
          </div>

          <div className="mt-6 space-y-2 border-t border-[#e5e5ea] pt-4">
            <p className="text-xs font-medium text-[#6e6e73]">Simulasi kondisi Klien</p>
            <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-[#e5e5ea] bg-[#f5f5f7] p-1 text-xs">
              {CLIENT_SCENARIOS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleLoadScenario(item.id)}
                  className={`min-h-9 cursor-pointer rounded-md px-2 py-1 font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] ${
                    preset === item.id
                      ? "bg-white text-[#1d1d1f]"
                      : "text-[#6e6e73] hover:text-[#1d1d1f]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </aside>

        <main className="flex items-center justify-center px-4 py-12 sm:px-8">
          <section className="w-full max-w-lg rounded-2xl border border-[#d2d2d7] bg-white p-7 text-center shadow-[0_12px_32px_-16px_rgba(29,29,31,0.12)] sm:p-9">
            <div className="mx-auto flex items-center justify-center gap-2 text-[#1d1d1f]">
              <LogoMark className="h-7 w-auto" />
            </div>
            <div className="mx-auto mt-5 inline-flex size-11 items-center justify-center rounded-full border border-[#4ad0be] bg-[#fbfbfd] text-[#11786c]">
              <Clock size={20} aria-hidden />
            </div>
            <h1 className="mt-4 text-xl font-semibold text-balance text-[#1d1d1f]">
              Kontrak sedang disiapkan Freelancer.
            </h1>
            <p className="mx-auto mt-2 max-w-[44ch] text-sm leading-relaxed text-pretty text-[#6e6e73]">
              Freelancer sedang menyusun 8 butir scope, porsi Milestone, dan kuota Putaran. Muat ulang halaman ini setelah Freelancer mengirimkannya.
            </p>

            <ol className="mt-6 grid gap-2 text-left text-xs sm:grid-cols-3">
              <li className="rounded-lg border border-[#e5e5ea] bg-[#fbfbfd] p-3">
                <span className="font-mono font-semibold text-[#11786c]">01</span>
                <p className="mt-1 font-medium text-[#1d1d1f]">Kontrak dikirim</p>
                <p className="mt-0.5 text-[#6e6e73]">8 butir scope siap kamu baca.</p>
              </li>
              <li className="rounded-lg border border-[#e5e5ea] bg-[#fbfbfd] p-3">
                <span className="font-mono font-semibold text-[#6e6e73]">02</span>
                <p className="mt-1 font-medium text-[#1d1d1f]">Kamu setujui</p>
                <p className="mt-0.5 text-[#6e6e73]">Kontrak terkunci resmi.</p>
              </li>
              <li className="rounded-lg border border-[#e5e5ea] bg-[#fbfbfd] p-3">
                <span className="font-mono font-semibold text-[#6e6e73]">03</span>
                <p className="mt-1 font-medium text-[#1d1d1f]">Tinjau Milestone</p>
                <p className="mt-0.5 text-[#6e6e73]">Pilih konsep & setujui hasil.</p>
              </li>
            </ol>
          </section>
        </main>
      </div>
    );
  }

  const { contract, milestones } = project;
  const submittedMs = milestones.find((m) => m.status === "submitted");
  const defaultSection =
    contract.status === "sent"
      ? "kontrak"
      : submittedMs
      ? `milestone-${submittedMs.id}`
      : `milestone-${milestones[0]?.id ?? 101}`;

  const currentSection = manualSection ?? defaultSection;
  const activeMilestone =
    milestones.find((ms) => `milestone-${ms.id}` === currentSection) ??
    (currentSection.startsWith("milestone-") ? milestones[0] : null);
  const resolvedSection = activeMilestone
    ? `milestone-${activeMilestone.id}`
    : currentSection === "tagihan"
    ? "tagihan"
    : "kontrak";

  const contractMeta = CONTRACT_STATUS_META[contract.status];
  const allInvoices = milestones.flatMap((ms, idx) =>
    ms.invoices.map((inv) => ({
      ...inv,
      milestoneTitle: ms.title,
      milestoneIndex: idx + 1,
      percent: ms.percent,
    })),
  );

  const totalSteps = 1 + milestones.length;
  const completedSteps =
    (contract.status === "approved" ? 1 : 0) +
    milestones.filter((m) => m.status === "approved").length;
  const progressPercent = Math.round((completedSteps / totalSteps) * 100);
  const totalBilled = allInvoices.reduce((sum, inv) => sum + inv.amount, 0);
  const allPaid = allInvoices.length > 0 && allInvoices.every((inv) => inv.status === "paid");

  const navItems = [
    {
      key: "kontrak",
      label: "Kontrak",
      badge: contract.status === "sent" ? "Perlu setuju" : "Terkunci",
      needsAttention: contract.status === "sent",
      done: contract.status === "approved",
      icon: FileText,
    },
    ...milestones.map((ms, idx) => ({
      key: `milestone-${ms.id}`,
      label: `${idx + 1}. ${ms.title}`,
      badge:
        ms.status === "submitted"
          ? "Perlu tinjau"
          : ms.status === "approved"
          ? "Disetujui"
          : `${ms.percent}%`,
      needsAttention: ms.status === "submitted",
      done: ms.status === "approved",
      icon: Layers,
    })),
    {
      key: "tagihan",
      label: "Tagihan",
      badge: `${allInvoices.length}`,
      needsAttention: false,
      done: allPaid,
      icon: Receipt,
    },
  ];

  return (
    <div className="min-h-svh bg-[#f5f5f7] pb-24 text-[#1d1d1f] [color-scheme:light] lg:grid lg:grid-cols-[300px_1fr]">
      {/* Header & Navigasi Mobile (< lg) */}
      <header className="border-b border-[#e5e5ea] bg-white lg:hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Logo className="text-base text-[#1d1d1f]" />
            <span className="rounded-full border border-[#4ad0be] bg-white px-2.5 py-0.5 text-xs font-medium text-[#11786c]">
              Akses Klien
            </span>
          </div>
          <span className="font-mono text-xs tabular-nums text-[#6e6e73]">
            {completedSteps}/{totalSteps} selesai
          </span>
        </div>

        <div className="px-4 pb-3">
          <h1 className="text-base font-semibold text-[#1d1d1f]">{project.name}</h1>
          <p className="text-xs text-[#6e6e73]">
            {CATEGORY_LABELS[project.category]} · {project.freelancer_name}
          </p>

          <div className="mt-2.5 h-[3px] w-full overflow-hidden rounded-full bg-[#1d1d1f]/15">
            <div
              className="h-full rounded-full bg-[#4ad0be] transition-all duration-200 motion-reduce:transition-none"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <nav
            aria-label="Navigasi bagian proyek"
            className="mt-3 flex gap-2 overflow-x-auto pb-1"
          >
            {navItems.map((item) => {
              const active = resolvedSection === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => setManualSection(item.key)}
                  className={`inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3.5 text-xs font-medium whitespace-nowrap transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] ${
                    active
                      ? "border-[#1d1d1f] bg-[#1d1d1f] text-[#f5f5f7]"
                      : "border-[#d2d2d7] bg-white text-[#1d1d1f] hover:bg-[#f5f5f7]"
                  }`}
                >
                  <span>{item.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] tabular-nums ${
                      active
                        ? "bg-white/15 text-[#4ad0be]"
                        : item.needsAttention
                        ? "border border-[#4ad0be] text-[#11786c]"
                        : "bg-[#f5f5f7] text-[#6e6e73]"
                    }`}
                  >
                    {item.badge}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Sidebar Desktop (lg+) */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col lg:justify-between lg:overflow-y-auto lg:border-r lg:border-[#e5e5ea] lg:bg-white lg:p-5">
        <div className="space-y-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <Logo className="text-lg text-[#1d1d1f]" />
              <span className="rounded-full border border-[#4ad0be] bg-white px-2.5 py-0.5 text-xs font-medium text-[#11786c]">
                Tanpa Login
              </span>
            </div>
            <h1 className="mt-4 text-lg font-semibold leading-snug text-[#1d1d1f]">
              {project.name}
            </h1>
            <p className="mt-0.5 text-xs text-[#6e6e73]">
              {CATEGORY_LABELS[project.category]} · {project.freelancer_name}
            </p>

            {/* Progress Rail Selaras DESIGN.md */}
            <div className="mt-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#6e6e73]">Kemajuan persetujuan</span>
                <span className="font-mono font-medium tabular-nums text-[#1d1d1f]">
                  {completedSteps}/{totalSteps}
                </span>
              </div>
              <div className="h-[3px] w-full overflow-hidden rounded-full bg-[#1d1d1f]/15">
                <div
                  className="h-full rounded-full bg-[#4ad0be] transition-all duration-200 motion-reduce:transition-none"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </div>

          <nav aria-label="Tahap tinjauan Klien" className="space-y-1.5">
            <p className="px-2 text-[11px] font-semibold tracking-wider text-[#6e6e73] uppercase">
              Bagian Proyek
            </p>
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = resolvedSection === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => setManualSection(item.key)}
                  className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] ${
                    active
                      ? "bg-[#1d1d1f] text-[#f5f5f7]"
                      : "text-[#1d1d1f] hover:bg-[#f5f5f7]"
                  }`}
                >
                  <span className="inline-flex min-w-0 items-center gap-2.5">
                    <Icon
                      size={16}
                      className={active ? "text-[#4ad0be]" : "text-[#6e6e73]"}
                      aria-hidden
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums ${
                      active
                        ? "bg-white/15 text-[#4ad0be]"
                        : item.needsAttention
                        ? "border border-[#4ad0be] bg-white text-[#11786c]"
                        : item.done
                        ? "bg-[#eef6e7] text-[#27500a]"
                        : "bg-[#f5f5f7] text-[#6e6e73]"
                    }`}
                  >
                    {item.badge}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Skenario Uji Prototype + Status Terakhir */}
        <div className="mt-6 space-y-2.5 border-t border-[#e5e5ea] pt-4">
          <p className="text-xs font-medium text-[#6e6e73]">Simulasi kondisi Klien</p>
          <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-[#e5e5ea] bg-[#f5f5f7] p-1 text-xs">
            {CLIENT_SCENARIOS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleLoadScenario(item.id)}
                className={`min-h-9 cursor-pointer rounded-md px-2 py-1 font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] ${
                  preset === item.id
                    ? "bg-white text-[#1d1d1f]"
                    : "text-[#6e6e73] hover:text-[#1d1d1f]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="truncate text-xs text-[#6e6e73]" aria-live="polite" title={lastEvent}>
            {lastEvent}
          </p>
        </div>
      </aside>

      {/* Kanvas Fokus Tunggal di Kanan */}
      <main className="px-4 py-6 sm:px-8 lg:py-10">
        <div className="mx-auto max-w-4xl">
          {/* Mobile Scenario Switcher Bar */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e5e5ea] bg-white p-2.5 text-xs lg:hidden">
            <span className="font-medium text-[#6e6e73]">Simulasi:</span>
            <div className="flex flex-wrap gap-1">
              {CLIENT_SCENARIOS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleLoadScenario(item.id)}
                  className={`min-h-9 cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors motion-reduce:transition-none ${
                    preset === item.id
                      ? "bg-[#1d1d1f] text-[#f5f5f7]"
                      : "bg-[#f5f5f7] text-[#6e6e73]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* 1. Tampilan Kontrak */}
          {resolvedSection === "kontrak" && (
            <section aria-labelledby="client-b-contract" className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <span
                    className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${contractMeta.toneClass}`}
                  >
                    {contractMeta.label}
                  </span>
                  <h2
                    id="client-b-contract"
                    className="mt-2.5 text-2xl font-semibold tracking-tight text-balance text-[#1d1d1f]"
                  >
                    Kontrak Proyek (8 Butir Scope)
                  </h2>
                  <p className="mt-1 max-w-[60ch] text-sm text-pretty text-[#6e6e73]">
                    Kesepakatan tertulis antara {project.freelancer_name} dan {project.client_name}.
                  </p>
                </div>
              </div>

              {/* Lembar Dokumen Kontrak A4 (Tactile-Artifact Rule) */}
              <article className="rounded-xl border border-[#d2d2d7] bg-white p-6 shadow-[0_12px_32px_-16px_rgba(29,29,31,0.14)] sm:p-7">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e5e5ea] pb-5">
                  <div className="flex items-center gap-3">
                    <LogoMark className="h-7 w-auto text-[#1d1d1f]" />
                    <div>
                      <p className="text-sm font-bold tracking-tight text-[#1d1d1f]">KONTRAK</p>
                      <p className="text-xs text-[#6e6e73]">
                        {project.name} · {CATEGORY_LABELS[project.category]}
                      </p>
                    </div>
                  </div>

                  {contract.status === "approved" ? (
                    <div className="-rotate-2 rounded-md border-2 border-dashed border-[#0051a8] px-3 py-1 text-xs font-bold tracking-widest text-[#0051a8]">
                      TERKUNCI
                    </div>
                  ) : (
                    <span className="rounded-md border border-[#e5e5ea] bg-[#fbfbfd] px-2.5 py-1 font-mono text-xs font-medium text-[#48484d]">
                      8 BUTIR
                    </span>
                  )}
                </div>

                {/* Ringkasan Harga, Kuota Putaran, & Pembagian Milestone */}
                <div className="mt-5 rounded-lg border border-[#e5e5ea] bg-[#fbfbfd] p-4">
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <p className="text-xs text-[#6e6e73]">Total harga Kontrak</p>
                      <p className="mt-1 text-xl font-semibold tabular-nums text-[#1d1d1f]">
                        {formatRupiah(contract.price)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#6e6e73]">Kuota Putaran revisi</p>
                      <p className="mt-1 text-xl font-semibold tabular-nums text-[#1d1d1f]">
                        {contract.revision_quota}× Putaran
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#6e6e73]">Putaran tambahan (bila perlu)</p>
                      <p className="mt-1 text-xl font-semibold tabular-nums text-[#1d1d1f]">
                        {formatRupiah(contract.extra_revision_price)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 border-t border-[#e5e5ea] pt-4">
                    <div className="mb-2 flex items-center justify-between text-xs text-[#6e6e73]">
                      <span>Rencana Milestone</span>
                      <span className="font-mono tabular-nums">Total 100%</span>
                    </div>
                    <div className="flex h-2.5 overflow-hidden rounded-full bg-[#e5e5ea]">
                      {contract.milestones.map((plan, idx) => (
                        <div
                          key={plan.title}
                          style={{ width: `${plan.percent}%` }}
                          className={idx % 2 === 0 ? "bg-[#4ad0be]" : "bg-[#158477]"}
                          title={`${plan.title}: ${plan.percent}%`}
                        />
                      ))}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-4 text-xs text-[#48484d]">
                      {contract.milestones.map((plan, idx) => (
                        <span key={plan.title} className="inline-flex items-center gap-1.5 tabular-nums">
                          <span
                            className={`inline-block size-2 rounded-full ${
                              idx % 2 === 0 ? "bg-[#4ad0be]" : "bg-[#158477]"
                            }`}
                            aria-hidden
                          />
                          {plan.title} ({plan.percent}%)
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 8 Butir Scope */}
                <dl className="mt-6 grid gap-4 sm:grid-cols-2">
                  {SCOPE_FIELDS.map((field) => (
                    <div
                      key={field.key}
                      className="rounded-lg border border-[#e5e5ea] bg-white p-4"
                    >
                      <dt className="text-xs font-semibold text-[#1d1d1f]">{field.label}</dt>
                      <dd className="mt-1.5 text-sm leading-relaxed text-pretty text-[#48484d]">
                        {contract.scope[field.key]}
                      </dd>
                    </div>
                  ))}
                </dl>

                {/* Footer Tanda Tangan / Persetujuan */}
                {contract.status === "approved" && (
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#e5e5ea] pt-5">
                    <div>
                      <p className="text-xs text-[#6e6e73]">Tanda tangan digital Klien</p>
                      <p className="mt-0.5 text-base font-semibold italic text-[#0051a8]">
                        {contract.approved_name}
                      </p>
                      <p className="text-xs text-[#6e6e73]">
                        Disetujui {formatApprovedAt(contract.approved_at)} · Tercatat di Paket Bukti
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#27500a] bg-[#3b6d11] px-3.5 py-1.5 text-xs font-medium text-white">
                      <ShieldCheck size={14} aria-hidden />
                      Sah & Terkunci
                    </span>
                  </div>
                )}
              </article>

              {/* Kotak Aksi Setujui Kontrak (Flat Chrome) */}
              {contract.status === "sent" && (
                <div className="rounded-xl border border-[#4ad0be] bg-white p-5 sm:p-6">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="client-b-approve-name"
                      className="text-sm font-semibold text-[#1d1d1f]"
                    >
                      Ketik nama lengkap untuk menyetujui Kontrak
                    </label>
                    <p className="text-xs text-[#6e6e73]">
                      Setelah disetujui, Kontrak terkunci dan Freelancer dapat mulai mengunggah hasil Milestone 1.
                    </p>
                  </div>

                  <div className="mt-3.5 flex flex-col gap-3 sm:flex-row">
                    <input
                      id="client-b-approve-name"
                      type="text"
                      autoComplete="name"
                      value={approvalName}
                      onChange={(e) => actions.setApprovalName(e.target.value)}
                      placeholder="Contoh: Rina (Kopi Senja)"
                      className="h-11 flex-1 rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 text-sm text-[#1d1d1f] transition-colors motion-reduce:transition-none focus:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477]"
                    />
                    <button
                      type="button"
                      disabled={!approvalName.trim()}
                      onClick={actions.approveContract}
                      className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#158477] px-5 text-sm font-medium text-white transition-colors motion-reduce:transition-none hover:bg-[#11786c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <ShieldCheck size={16} aria-hidden />
                      Setujui Kontrak
                    </button>
                  </div>

                  {approvalName.trim() && (
                    <div className="mt-3 rounded-lg border border-[#e5e5ea] bg-[#fbfbfd] px-3.5 py-2 text-xs text-[#6e6e73]">
                      Pratinjau tanda tangan:{" "}
                      <span className="font-semibold italic text-[#0051a8]">
                        {approvalName.trim()}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* 2. Tampilan Per-Milestone */}
          {resolvedSection.startsWith("milestone-") && activeMilestone && (
            <section aria-labelledby="client-b-milestone" className="space-y-6">
              {(() => {
                const msIndex = milestones.findIndex((m) => m.id === activeMilestone.id);
                const needsPick = isConceptMilestone(project, msIndex);
                const pickedId =
                  activeMilestone.selected_file_id ?? draftSelections[activeMilestone.id] ?? null;
                const canApprove =
                  activeMilestone.status === "submitted" && (!needsPick || pickedId !== null);
                const expectedAmount = Math.floor((contract.price * activeMilestone.percent) / 100);
                const msMeta = MILESTONE_STATUS_META[activeMilestone.status];

                return (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <span
                          className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${msMeta.toneClass}`}
                        >
                          {msMeta.label}
                        </span>
                        <h2
                          id="client-b-milestone"
                          className="mt-2.5 text-2xl font-semibold tracking-tight text-balance text-[#1d1d1f]"
                        >
                          Milestone {msIndex + 1} · {activeMilestone.title}
                        </h2>
                        <p className="mt-1 text-sm tabular-nums text-[#6e6e73]">
                          Porsi {activeMilestone.percent}% dari Kontrak · Tagihan{" "}
                          {formatRupiah(expectedAmount)}
                        </p>
                      </div>

                      <div className="flex flex-col items-start gap-1 sm:items-end">
                        <button
                          type="button"
                          onClick={actions.refreshPreviews}
                          className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-[#6e6e73] bg-transparent px-4 text-sm font-medium text-[#1d1d1f] transition-colors motion-reduce:transition-none hover:bg-[#1d1d1f]/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                        >
                          <RefreshCw size={15} aria-hidden />
                          Segarkan preview
                        </button>
                        <span className="text-xs text-[#6e6e73]">
                          Tautan preview berlaku 10 menit
                        </span>
                      </div>
                    </div>

                    {/* Panduan Langkah untuk Milestone Konsep */}
                    {activeMilestone.status === "submitted" && needsPick && (
                      <div className="grid gap-2 rounded-xl border border-[#4ad0be] bg-white p-4 text-xs sm:grid-cols-3">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-[#11786c] font-semibold tabular-nums text-white">
                            1
                          </span>
                          <span className="text-[#1d1d1f]">Periksa preview ber-watermark</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full font-semibold tabular-nums ${
                              pickedId
                                ? "bg-[#3b6d11] text-white"
                                : "border border-[#4ad0be] text-[#11786c]"
                            }`}
                          >
                            {pickedId ? <Check size={13} aria-hidden /> : "2"}
                          </span>
                          <span className="font-medium text-[#1d1d1f]">
                            Pilih 1 konsep favoritmu
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-[#d2d2d7] font-semibold tabular-nums text-[#6e6e73]">
                            3
                          </span>
                          <span className="text-[#6e6e73]">Setujui & terbitkan Tagihan</span>
                        </div>
                      </div>
                    )}

                    {/* Galeri Kartu Print Preview */}
                    {activeMilestone.files.length > 0 ? (
                      <div className="grid gap-5 sm:grid-cols-2">
                        {activeMilestone.files.map((file) => {
                          const isSelected = pickedId === file.id;
                          return (
                            <article
                              key={file.id}
                              className={`flex flex-col overflow-hidden rounded-xl border bg-white shadow-[0_10px_28px_-16px_rgba(29,29,31,0.14)] transition-colors motion-reduce:transition-none ${
                                isSelected
                                  ? "border-[#3b6d11] ring-2 ring-[#3b6d11]/25"
                                  : "border-[#d2d2d7]"
                              }`}
                            >
                              {file.kind === "image" && file.preview_url ? (
                                <div className="group relative aspect-[16/10] bg-[#fbfbfd]">
                                  <img
                                    src={file.preview_url}
                                    alt={file.name}
                                    className="h-full w-full object-cover"
                                  />
                                  {isSelected && (
                                    <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full border border-[#27500a] bg-[#3b6d11] px-2.5 py-1 text-xs font-medium text-white">
                                      <Check size={12} aria-hidden />
                                      Dipilih
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setLightboxFile({
                                        file,
                                        milestoneId: activeMilestone.id,
                                        canPick:
                                          activeMilestone.status === "submitted" && needsPick,
                                      })
                                    }
                                    aria-label={`Perbesar preview ${file.name}`}
                                    className="absolute right-3 bottom-3 inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white/95 px-3 text-xs font-medium text-[#1d1d1f] transition-colors motion-reduce:transition-none hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                                  >
                                    <Eye size={14} aria-hidden />
                                    Perbesar
                                  </button>
                                </div>
                              ) : (
                                <div className="flex aspect-[16/10] flex-col items-center justify-center gap-2 bg-[#fbfbfd] px-4 text-center">
                                  <FileArchive size={28} className="text-[#6e6e73]" aria-hidden />
                                  <p className="text-xs font-medium text-[#48484d]">
                                    File asli (unduhan terbuka setelah seluruh Tagihan lunas)
                                  </p>
                                </div>
                              )}

                              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e5e5ea] px-4 py-3.5">
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-sm font-medium text-[#1d1d1f]">
                                    {file.name}
                                  </p>
                                  <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-[#e5e5ea] bg-[#fbfbfd] px-2.5 py-0.5 text-xs text-[#6e6e73]">
                                    <Lock size={11} aria-hidden />
                                    File asli terkunci
                                  </span>
                                </div>

                                {activeMilestone.status === "submitted" &&
                                  needsPick &&
                                  file.kind === "image" && (
                                    <button
                                      type="button"
                                      aria-pressed={isSelected}
                                      onClick={() =>
                                        actions.pickConceptFile(activeMilestone.id, file.id)
                                      }
                                      className={`inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-4 text-sm font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] ${
                                        isSelected
                                          ? "border-[#27500a] bg-[#3b6d11] text-white"
                                          : "border-[#6e6e73] bg-transparent text-[#1d1d1f] hover:bg-[#1d1d1f]/10"
                                      }`}
                                    >
                                      <Check size={15} aria-hidden />
                                      {isSelected ? "Dipilih" : "Pilih"}
                                    </button>
                                  )}
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-[#e5e5ea] bg-white p-10 text-center text-sm text-[#6e6e73]">
                        Freelancer belum mengirim hasil untuk Milestone ini.
                      </div>
                    )}

                    {/* Dock Persetujuan Milestone (Flat Chrome) */}
                    {activeMilestone.status === "submitted" && (
                      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#e5e5ea] bg-white p-5 sm:flex-row sm:items-center">
                        <div className="space-y-1">
                          <p className="text-sm font-medium text-[#1d1d1f]">
                            Tagihan Milestone yang akan diterbitkan:{" "}
                            <span className="font-semibold tabular-nums">
                              {formatRupiah(expectedAmount)}
                            </span>
                          </p>
                          <p className="text-xs text-[#6e6e73]">
                            {needsPick && !pickedId
                              ? "Pilih 1 gambar konsep di atas untuk mengaktifkan persetujuan."
                              : "Menyetujui akan mengunci Milestone ini. File asli terbuka setelah semua Tagihan lunas."}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={!canApprove}
                          onClick={() => actions.approveMilestone(activeMilestone.id)}
                          className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#158477] px-5 text-sm font-medium text-white transition-colors motion-reduce:transition-none hover:bg-[#11786c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Check size={16} aria-hidden />
                          Setujui Milestone
                        </button>
                      </div>
                    )}

                    {/* Status Milestone Sudah Disetujui + Tagihan Terkait */}
                    {activeMilestone.status === "approved" && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#27500a]/25 bg-[#eef6e7] px-5 py-4 text-sm">
                        <div className="flex items-center gap-2.5 text-[#27500a]">
                          <ShieldCheck size={18} aria-hidden />
                          <span className="font-medium">
                            Milestone ini sudah disetujui dan terkunci.
                          </span>
                        </div>
                        {activeMilestone.invoices.length > 0 && (
                          <div className="flex items-center gap-2.5">
                            <span className="font-semibold tabular-nums text-[#1d1d1f]">
                              Tagihan {formatRupiah(activeMilestone.invoices[0].amount)}
                            </span>
                            <span
                              className={`rounded-full px-3 py-0.5 text-xs font-medium ${
                                activeMilestone.invoices[0].status === "paid"
                                  ? "border border-[#27500a] bg-[#3b6d11] text-white"
                                  : "border border-[#d2d2d7] bg-white text-[#48484d]"
                              }`}
                            >
                              {activeMilestone.invoices[0].status === "paid"
                                ? "Lunas"
                                : "Belum lunas"}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                );
              })()}
            </section>
          )}

          {/* 3. Daftar Tagihan Non-Escrow */}
          {resolvedSection === "tagihan" && (
            <section aria-labelledby="client-b-invoices" className="space-y-6">
              <div>
                <h2
                  id="client-b-invoices"
                  className="text-2xl font-semibold tracking-tight text-balance text-[#1d1d1f]"
                >
                  Daftar Tagihan Proyek
                </h2>
                <p className="mt-1 max-w-[65ch] text-sm text-pretty text-[#6e6e73]">
                  Tagihan terbit langsung untuk setiap Milestone yang disetujui. Sealed tidak memegang saldo atau dana; pembayaran melunasi Tagihan Milestone yang bersangkutan.
                </p>
              </div>

              {/* Strip Ringkasan 3 Metrik */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[#e5e5ea] bg-white p-4">
                  <p className="text-xs text-[#6e6e73]">Total harga Kontrak</p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-[#1d1d1f]">
                    {formatRupiah(contract.price)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#e5e5ea] bg-white p-4">
                  <p className="text-xs text-[#6e6e73]">Tagihan sudah diterbitkan</p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-[#1d1d1f]">
                    {formatRupiah(totalBilled)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#e5e5ea] bg-white p-4">
                  <p className="text-xs text-[#6e6e73]">Akses file asli</p>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[#1d1d1f]">
                    <Lock size={15} className="text-[#6e6e73]" aria-hidden />
                    {allPaid ? "Terbuka setelah Milestone final" : "Terkunci sampai lunas"}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#e5e5ea] bg-white">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead className="border-b border-[#e5e5ea] bg-[#fbfbfd] text-xs font-semibold text-[#6e6e73]">
                    <tr>
                      <th className="px-5 py-3.5">Milestone</th>
                      <th className="px-5 py-3.5">Porsi</th>
                      <th className="px-5 py-3.5">Nominal Tagihan</th>
                      <th className="px-5 py-3.5">Status Pembayaran</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f5f5f7]">
                    {allInvoices.length > 0 ? (
                      allInvoices.map((inv) => (
                        <tr key={inv.id}>
                          <td className="px-5 py-4 font-medium text-[#1d1d1f]">
                            Milestone {inv.milestoneIndex} · {inv.milestoneTitle}
                          </td>
                          <td className="px-5 py-4 tabular-nums text-[#6e6e73]">{inv.percent}%</td>
                          <td className="px-5 py-4 font-semibold tabular-nums text-[#1d1d1f]">
                            {formatRupiah(inv.amount)}
                          </td>
                          <td className="px-5 py-4">
                            <span
                              className={`inline-flex rounded-full px-3 py-0.5 text-xs font-medium ${
                                inv.status === "paid"
                                  ? "border border-[#27500a] bg-[#3b6d11] text-white"
                                  : "border border-[#d2d2d7] bg-[#fbfbfd] text-[#48484d]"
                              }`}
                            >
                              {inv.status === "paid" ? "Lunas" : "Belum lunas"}
                            </span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={4} className="px-5 py-10 text-center text-sm text-[#6e6e73]">
                          Belum ada Tagihan. Tagihan otomatis terbit setelah kamu menyetujui sebuah Milestone.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      </main>

      {/* Modal Lightbox Preview Gambar Ber-Watermark */}
      {lightboxFile && lightboxFile.file.preview_url && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="lightbox-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1d1d1f]/75 p-4 backdrop-blur-xs"
          onClick={() => setLightboxFile(null)}
        >
          <div
            className="w-full max-w-3xl overflow-hidden rounded-2xl border border-[#d2d2d7] bg-white shadow-[0_24px_64px_-16px_rgba(0,0,0,0.45)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#e5e5ea] px-5 py-3.5">
              <div className="min-w-0">
                <h3 id="lightbox-title" className="truncate text-sm font-semibold text-[#1d1d1f]">
                  {lightboxFile.file.name}
                </h3>
                <p className="inline-flex items-center gap-1 text-xs text-[#6e6e73]">
                  <Lock size={11} aria-hidden />
                  Preview ber-watermark · File asli terkunci sampai seluruh Tagihan lunas
                </p>
              </div>
              <button
                ref={lightboxCloseRef}
                type="button"
                onClick={() => setLightboxFile(null)}
                aria-label="Tutup preview"
                className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#d2d2d7] bg-white text-[#1d1d1f] transition-colors motion-reduce:transition-none hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
              >
                <X size={18} aria-hidden />
              </button>
            </div>

            <div className="bg-[#fbfbfd] p-4 sm:p-6">
              <img
                src={lightboxFile.file.preview_url}
                alt={lightboxFile.file.name}
                className="mx-auto max-h-[60vh] w-full rounded-lg border border-[#e5e5ea] bg-white object-contain"
              />
            </div>

            {lightboxFile.canPick && (
              <div className="flex items-center justify-between gap-3 border-t border-[#e5e5ea] bg-white px-5 py-3.5">
                <span className="text-xs text-[#6e6e73]">
                  Pilih konsep ini untuk lanjut ke tahap finalisasi.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    actions.pickConceptFile(lightboxFile.milestoneId, lightboxFile.file.id);
                    setLightboxFile(null);
                  }}
                  className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#158477] px-5 text-sm font-medium text-white transition-colors motion-reduce:transition-none hover:bg-[#11786c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
                >
                  <Check size={16} aria-hidden />
                  Pilih konsep ini
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
