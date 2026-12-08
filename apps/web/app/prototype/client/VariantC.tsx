"use client";

import { useState } from "react";
import {
  Check,
  Clock,
  FileArchive,
  Lock,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { Logo, LogoMark } from "@/components/Logo";
import {
  CATEGORY_LABELS,
  CLIENT_SCENARIOS,
  CONTRACT_STATUS_META,
  type ClientScenarioPreset,
  type ClientVariantProps,
  MILESTONE_STATUS_META,
  SCOPE_FIELDS,
  formatApprovedAt,
  formatRupiah,
  isConceptMilestone,
} from "./mockClientData";

/**
 * Varian C — Studio Preview Split
 * Panggung preview besar di kiri (atau lembar Kontrak saat meninjau Kontrak) dan panel keputusan sticky di kanan.
 */
export function VariantC({
  preset,
  project,
  draftWaiting,
  approvalName,
  draftSelections,
  lastEvent,
  actions,
}: ClientVariantProps) {
  const [manualStage, setManualStage] = useState<string | null>(null);
  const [spotlightFileId, setSpotlightFileId] = useState<number | null>(null);

  function handleLoadScenario(nextPreset: ClientScenarioPreset) {
    setManualStage(null);
    setSpotlightFileId(null);
    actions.loadScenario(nextPreset);
  }

  if (draftWaiting || !project) {
    return (
      <div className="min-h-svh bg-[#f5f5f7] pb-24 text-[#1d1d1f] [color-scheme:light]">
        <header className="border-b border-[#e5e5ea] bg-white px-6 py-3.5">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <Logo className="text-lg text-[#1d1d1f]" />
            <div className="inline-flex rounded-lg border border-[#e5e5ea] bg-[#f5f5f7] p-0.5 text-[11px]">
              {CLIENT_SCENARIOS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleLoadScenario(item.id)}
                  className={`cursor-pointer rounded-md px-2 py-1 font-medium ${
                    preset === item.id
                      ? "bg-white text-[#1d1d1f] shadow-xs"
                      : "text-[#6e6e73]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </header>
        <main className="mx-auto flex max-w-lg items-center justify-center px-4 py-20">
          <div className="w-full rounded-2xl border border-[#e5e5ea] bg-white p-8 text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#eefaf8] text-[#11786c]">
              <Clock size={22} aria-hidden />
            </div>
            <h1 className="mt-4 text-xl font-semibold text-[#1d1d1f]">
              Kontrak sedang disiapkan Freelancer.
            </h1>
            <p className="mt-2 text-sm text-[#6e6e73]">
              Silakan kembali setelah Freelancer mengirim Kontrak.
            </p>
          </div>
        </main>
      </div>
    );
  }

  const { contract, milestones } = project;
  const submittedMs = milestones.find((m) => m.status === "submitted");
  const defaultStage =
    contract.status === "sent"
      ? "kontrak"
      : submittedMs
      ? `milestone-${submittedMs.id}`
      : `milestone-${milestones[0]?.id ?? 101}`;
  const stage = manualStage ?? defaultStage;

  const activeMsIndex = milestones.findIndex((m) => `milestone-${m.id}` === stage);
  const activeMs = activeMsIndex >= 0 ? milestones[activeMsIndex] : null;
  const isContractStage = stage === "kontrak" || !activeMs;

  const spotlightFile =
    activeMs?.files.find((f) => f.id === spotlightFileId) ?? activeMs?.files[0] ?? null;

  const needsPick = activeMs ? isConceptMilestone(project, activeMsIndex) : false;
  const pickedId = activeMs
    ? activeMs.selected_file_id ?? draftSelections[activeMs.id] ?? null
    : null;
  const canApproveMilestone =
    activeMs?.status === "submitted" && (!needsPick || pickedId !== null);
  const expectedAmount = activeMs
    ? Math.floor((contract.price * activeMs.percent) / 100)
    : 0;

  return (
    <div className="grid min-h-svh bg-[#f5f5f7] pb-20 text-[#1d1d1f] [color-scheme:light] lg:grid-cols-[1fr_380px]">
      {/* Kiri — Panggung Preview Studio / Dokumen Kontrak */}
      <div className="flex flex-col p-5 sm:p-7">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5e5ea] pb-4">
          <div className="flex items-center gap-3">
            <Logo className="text-lg text-[#1d1d1f]" />
            <span className="text-[#d2d2d7]" aria-hidden>
              /
            </span>
            <div>
              <h1 className="text-sm font-semibold text-[#1d1d1f]">{project.name}</h1>
              <p className="text-[11px] text-[#6e6e73]">
                {CATEGORY_LABELS[project.category]} · {project.freelancer_name}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#d2d2d7] bg-white p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setManualStage("kontrak")}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-medium ${
                  isContractStage ? "bg-[#1d1d1f] text-white" : "text-[#6e6e73]"
                }`}
              >
                Kontrak
              </button>
              {milestones.map((ms, idx) => (
                <button
                  key={ms.id}
                  type="button"
                  onClick={() => {
                    setManualStage(`milestone-${ms.id}`);
                    setSpotlightFileId(null);
                  }}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-medium ${
                    stage === `milestone-${ms.id}`
                      ? "bg-[#1d1d1f] text-white"
                      : "text-[#6e6e73]"
                  }`}
                >
                  {idx + 1}. {ms.title}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-lg border border-[#e5e5ea] bg-white p-0.5 text-[11px]">
              {CLIENT_SCENARIOS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleLoadScenario(item.id)}
                  className={`cursor-pointer rounded-md px-2 py-1 font-medium ${
                    preset === item.id
                      ? "bg-[#158477] text-white"
                      : "text-[#6e6e73] hover:text-[#1d1d1f]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </header>

        <div className="mt-6 flex-1">
          {isContractStage ? (
            <div className="mx-auto max-w-2xl rounded-2xl border border-[#d2d2d7] bg-white p-6 shadow-[0_12px_32px_-16px_rgba(29,29,31,0.14)]">
              <div className="flex items-start justify-between border-b border-[#e5e5ea] pb-4">
                <div className="flex items-center gap-2.5">
                  <LogoMark className="h-6 w-auto text-[#1d1d1f]" />
                  <div>
                    <h2 className="text-base font-bold text-[#1d1d1f]">KONTRAK PROYEK</h2>
                    <p className="text-xs text-[#6e6e73]">8 Butir Kesepakatan Awal</p>
                  </div>
                </div>
                {contract.status === "approved" ? (
                  <span className="-rotate-2 rounded border-2 border-dashed border-[#0051a8] px-2.5 py-0.5 text-xs font-bold tracking-widest text-[#0051a8]">
                    TERKUNCI
                  </span>
                ) : (
                  <span className="rounded bg-[#f5f5f7] px-2.5 py-1 font-mono text-xs text-[#48484d]">
                    8 BUTIR
                  </span>
                )}
              </div>

              <dl className="mt-4 divide-y divide-[#f5f5f7]">
                {SCOPE_FIELDS.map((field) => (
                  <div
                    key={field.key}
                    className="grid gap-1 py-3 sm:grid-cols-[190px_1fr] sm:gap-4"
                  >
                    <dt className="text-xs font-semibold text-[#1d1d1f]">{field.label}</dt>
                    <dd className="text-xs leading-relaxed text-[#48484d]">
                      {contract.scope[field.key]}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : activeMs && spotlightFile ? (
            <div className="mx-auto max-w-3xl space-y-4">
              {/* Spotlight Viewer */}
              <div className="overflow-hidden rounded-2xl border border-[#d2d2d7] bg-white shadow-[0_14px_34px_-18px_rgba(29,29,31,0.16)]">
                <div className="flex items-center justify-between border-b border-[#f5f5f7] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold text-[#1d1d1f]">
                      {spotlightFile.name}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#f5f5f7] px-2 py-0.5 text-[11px] text-[#6e6e73]">
                      <Lock size={11} aria-hidden />
                      File asli terkunci
                    </span>
                  </div>

                  {activeMs.status === "submitted" &&
                    needsPick &&
                    spotlightFile.kind === "image" && (
                      <button
                        type="button"
                        onClick={() => actions.pickConceptFile(activeMs.id, spotlightFile.id)}
                        className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                          pickedId === spotlightFile.id
                            ? "bg-[#3b6d11] text-white"
                            : "bg-[#158477] text-white hover:bg-[#11786c]"
                        }`}
                      >
                        <Check size={14} aria-hidden />
                        {pickedId === spotlightFile.id ? "Konsep Terpilih" : "Pilih Konsep Ini"}
                      </button>
                    )}
                </div>

                {spotlightFile.kind === "image" && spotlightFile.preview_url ? (
                  <div className="aspect-[16/10] bg-[#fbfbfd]">
                    <img
                      src={spotlightFile.preview_url}
                      alt={spotlightFile.name}
                      className="h-full w-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="flex aspect-[16/10] flex-col items-center justify-center gap-2 bg-[#fbfbfd]">
                    <FileArchive size={36} className="text-[#6e6e73]" aria-hidden />
                    <p className="text-sm font-medium text-[#1d1d1f]">{spotlightFile.name}</p>
                    <p className="text-xs text-[#6e6e73]">
                      File final tanpa preview; tautan unduh aktif setelah semua Tagihan lunas.
                    </p>
                  </div>
                )}
              </div>

              {/* Strip Thumbnail */}
              <div className="flex gap-3 overflow-x-auto pb-1">
                {activeMs.files.map((file) => {
                  const isSpot = spotlightFile.id === file.id;
                  const isPicked = pickedId === file.id;
                  return (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => setSpotlightFileId(file.id)}
                      className={`w-44 shrink-0 cursor-pointer overflow-hidden rounded-xl border bg-white text-left transition-all ${
                        isSpot
                          ? "border-[#1d1d1f] ring-2 ring-[#1d1d1f]/20"
                          : "border-[#e5e5ea] opacity-80 hover:opacity-100"
                      }`}
                    >
                      {file.kind === "image" && file.preview_url ? (
                        <div className="relative aspect-[16/10] bg-[#fbfbfd]">
                          <img
                            src={file.preview_url}
                            alt={file.name}
                            className="h-full w-full object-cover"
                          />
                          {isPicked && (
                            <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-[#3b6d11] px-2 py-0.5 text-[10px] font-medium text-white">
                              <Check size={10} aria-hidden />
                              Dipilih
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="flex aspect-[16/10] items-center justify-center bg-[#f5f5f7]">
                          <FileArchive size={20} className="text-[#6e6e73]" aria-hidden />
                        </div>
                      )}
                      <p className="truncate px-2.5 py-2 text-[11px] font-medium text-[#1d1d1f]">
                        {file.name}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-xl rounded-2xl border border-[#e5e5ea] bg-white p-10 text-center text-sm text-[#6e6e73]">
              Freelancer belum mengirim file pada Milestone ini.
            </div>
          )}
        </div>
      </div>

      {/* Kanan — Panel Keputusan Sticky */}
      <aside className="flex flex-col justify-between border-t border-[#e5e5ea] bg-white p-6 lg:sticky lg:top-0 lg:h-svh lg:border-t-0 lg:border-l">
        <div className="space-y-5">
          <div>
            <span
              className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                isContractStage
                  ? CONTRACT_STATUS_META[contract.status].toneClass
                  : activeMs
                  ? MILESTONE_STATUS_META[activeMs.status].toneClass
                  : ""
              }`}
            >
              {isContractStage
                ? CONTRACT_STATUS_META[contract.status].label
                : activeMs
                ? MILESTONE_STATUS_META[activeMs.status].label
                : ""}
            </span>
            <h2 className="mt-2 text-lg font-semibold text-[#1d1d1f]">
              {isContractStage
                ? "Persetujuan Kontrak"
                : `Milestone ${activeMsIndex + 1} · ${activeMs?.title}`}
            </h2>
          </div>

          {isContractStage ? (
            <div className="space-y-4">
              <div className="space-y-2 rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] p-4 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#6e6e73]">Harga Kontrak</span>
                  <span className="font-semibold tabular-nums text-[#1d1d1f]">
                    {formatRupiah(contract.price)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6e6e73]">Kuota Putaran</span>
                  <span className="font-semibold tabular-nums text-[#1d1d1f]">
                    {contract.revision_quota}× Putaran
                  </span>
                </div>
              </div>

              {contract.status === "sent" ? (
                <div className="space-y-3">
                  <label
                    htmlFor="client-c-approve-name"
                    className="block text-xs font-semibold text-[#1d1d1f]"
                  >
                    Ketik nama lengkap untuk menyetujui
                  </label>
                  <input
                    id="client-c-approve-name"
                    type="text"
                    value={approvalName}
                    onChange={(e) => actions.setApprovalName(e.target.value)}
                    placeholder="Contoh: Rina (Kopi Senja)"
                    className="h-11 w-full rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-sm text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
                  />
                  <button
                    type="button"
                    disabled={!approvalName.trim()}
                    onClick={actions.approveContract}
                    className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#158477] px-4 text-sm font-semibold text-white hover:bg-[#11786c] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <ShieldCheck size={16} aria-hidden />
                    Setujui Kontrak
                  </button>
                </div>
              ) : (
                <p className="text-xs leading-relaxed text-[#6e6e73]">
                  Kontrak sudah terkunci dan disetujui oleh{" "}
                  <strong className="text-[#0051a8]">{contract.approved_name}</strong> pada{" "}
                  {formatApprovedAt(contract.approved_at)}.
                </p>
              )}
            </div>
          ) : (
            activeMs && (
              <div className="space-y-4">
                {needsPick && (
                  <div className="rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] p-4 text-xs">
                    <p className="font-semibold text-[#1d1d1f]">Konsep terpilih</p>
                    <p className="mt-1 text-[#6e6e73]">
                      {pickedId
                        ? activeMs.files.find((f) => f.id === pickedId)?.name
                        : "Belum ada konsep yang dipilih."}
                    </p>
                  </div>
                )}

                <div className="rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] p-4 text-xs">
                  <p className="text-[#6e6e73]">Tagihan Milestone ({activeMs.percent}%)</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums text-[#1d1d1f]">
                    {formatRupiah(expectedAmount)}
                  </p>
                  <p className="mt-1 text-[11px] text-[#6e6e73]">
                    {activeMs.invoices.length > 0
                      ? `Status: ${
                          activeMs.invoices[0].status === "paid" ? "Lunas" : "Belum lunas"
                        }`
                      : "Terbit otomatis saat kamu menyetujui Milestone ini."}
                  </p>
                </div>

                {activeMs.status === "submitted" && (
                  <button
                    type="button"
                    disabled={!canApproveMilestone}
                    onClick={() => actions.approveMilestone(activeMs.id)}
                    className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#158477] px-4 text-sm font-semibold text-white hover:bg-[#11786c] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Check size={16} aria-hidden />
                    Setujui Milestone
                  </button>
                )}

                <button
                  type="button"
                  onClick={actions.refreshPreviews}
                  className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-3 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                >
                  <RefreshCw size={13} aria-hidden />
                  Muat ulang preview (10 menit)
                </button>
              </div>
            )
          )}
        </div>

        <p className="mt-6 border-t border-[#f5f5f7] pt-3 text-[11px] text-[#6e6e73]" aria-live="polite">
          State: <span className="font-medium text-[#1d1d1f]">{lastEvent}</span>
        </p>
      </aside>
    </div>
  );
}
