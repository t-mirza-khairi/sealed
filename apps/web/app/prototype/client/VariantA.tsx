"use client";

import { useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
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
  type ClientVariantProps,
  MILESTONE_STATUS_META,
  SCOPE_FIELDS,
  formatApprovedAt,
  formatRupiah,
  isConceptMilestone,
} from "./mockClientData";

/**
 * Varian A — Dokumen & Galeri
 * Alur vertikal satu kolom yang ringan dibaca Klien langsung dari link WhatsApp (HP maupun desktop).
 */
export function VariantA({
  preset,
  project,
  draftWaiting,
  approvalName,
  draftSelections,
  lastEvent,
  actions,
}: ClientVariantProps) {
  const [contractExpanded, setContractExpanded] = useState(false);

  return (
    <div className="min-h-svh bg-[#f5f5f7] pb-28 text-[#1d1d1f] [color-scheme:light]">
      {/* Header Bersih */}
      <header className="border-b border-[#e5e5ea] bg-white">
        <div className="mx-auto flex max-w-[820px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo className="text-lg text-[#1d1d1f]" />
            <span className="rounded-full border border-[#4ad0be] bg-[#eefaf8] px-2.5 py-0.5 text-[11px] font-medium text-[#11786c]">
              Halaman Klien · Tanpa Login
            </span>
          </div>

          <div
            role="group"
            aria-label="Skenario Klien"
            className="inline-flex flex-wrap rounded-lg border border-[#e5e5ea] bg-[#f5f5f7] p-0.5 text-[11px]"
          >
            {CLIENT_SCENARIOS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => actions.loadScenario(item.id)}
                className={`cursor-pointer rounded-md px-2 py-1 font-medium transition-colors ${
                  preset === item.id
                    ? "bg-white text-[#1d1d1f] shadow-xs"
                    : "text-[#6e6e73] hover:text-[#1d1d1f]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[820px] space-y-5 px-4 pt-6 sm:px-6">
        {draftWaiting || !project ? (
          <section className="rounded-2xl border border-[#e5e5ea] bg-white p-8 text-center shadow-[0_12px_28px_-18px_rgba(29,29,31,0.14)]">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#eefaf8] text-[#11786c]">
              <Clock size={22} aria-hidden />
            </div>
            <h1 className="mt-4 text-xl font-semibold text-[#1d1d1f]">
              Kontrak sedang disiapkan Freelancer.
            </h1>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#6e6e73]">
              Freelancer sedang menyusun 8 butir scope, rencana Milestone, dan nilai Kontrak. Buka ulang link ini setelah Freelancer mengirimkannya.
            </p>
          </section>
        ) : (
          <>
            {/* Ringkasan Proyek & Aksi Berikutnya */}
            <section className="rounded-xl border border-[#e5e5ea] bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-[#6e6e73]">
                    {CATEGORY_LABELS[project.category]} · Dikerjakan oleh{" "}
                    <span className="font-medium text-[#1d1d1f]">{project.freelancer_name}</span>
                  </p>
                  <h1 className="mt-1 text-2xl font-semibold text-[#1d1d1f]">{project.name}</h1>
                </div>
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-medium ${
                    CONTRACT_STATUS_META[project.contract.status].toneClass
                  }`}
                >
                  {CONTRACT_STATUS_META[project.contract.status].label}
                </span>
              </div>
            </section>

            {/* Mode Persetujuan Kontrak */}
            {project.contract.status === "sent" && (
              <section
                aria-labelledby="client-a-contract-sign"
                className="rounded-2xl border border-[#d2d2d7] bg-white p-6 shadow-[0_12px_32px_-16px_rgba(29,29,31,0.16)]"
              >
                <div className="flex items-start justify-between gap-3 border-b border-[#e5e5ea] pb-4">
                  <div className="flex items-center gap-2.5">
                    <LogoMark className="h-6 w-auto text-[#1d1d1f]" />
                    <div>
                      <h2
                        id="client-a-contract-sign"
                        className="text-base font-bold tracking-tight text-[#1d1d1f]"
                      >
                        Tinjau & Setujui Kontrak
                      </h2>
                      <p className="text-xs text-[#6e6e73]">
                        Kontrak akan terkunci setelah kamu mengetik nama dan menyetujuinya.
                      </p>
                    </div>
                  </div>
                  <span className="rounded-md bg-[#f5f5f7] px-2.5 py-1 font-mono text-xs font-medium text-[#48484d]">
                    8 BUTIR
                  </span>
                </div>

                <div className="mt-4 grid gap-3 rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] p-4 sm:grid-cols-3">
                  <div>
                    <p className="text-xs text-[#6e6e73]">Total harga Kontrak</p>
                    <p className="mt-0.5 text-lg font-semibold tabular-nums text-[#1d1d1f]">
                      {formatRupiah(project.contract.price)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#6e6e73]">Kuota Putaran revisi</p>
                    <p className="mt-0.5 text-lg font-semibold tabular-nums text-[#1d1d1f]">
                      {project.contract.revision_quota}× Putaran
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#6e6e73]">Biaya Putaran ekstra</p>
                    <p className="mt-0.5 text-lg font-semibold tabular-nums text-[#1d1d1f]">
                      {formatRupiah(project.contract.extra_revision_price)}
                    </p>
                  </div>
                </div>

                <dl className="mt-5 divide-y divide-[#f5f5f7]">
                  {SCOPE_FIELDS.map((field) => (
                    <div key={field.key} className="grid gap-1 py-3 sm:grid-cols-[200px_1fr] sm:gap-4">
                      <dt className="text-xs font-semibold text-[#1d1d1f]">{field.label}</dt>
                      <dd className="text-sm leading-relaxed text-[#48484d]">
                        {project.contract.scope[field.key]}
                      </dd>
                    </div>
                  ))}
                </dl>

                {/* Kotak Tanda Tangan Nama Klien */}
                <div className="mt-6 rounded-xl border border-[#4ad0be] bg-[#eefaf8]/60 p-5">
                  <label
                    htmlFor="client-a-approve-name"
                    className="block text-sm font-semibold text-[#1d1d1f]"
                  >
                    Ketik nama lengkap untuk menyetujui Kontrak
                  </label>
                  <p className="mt-0.5 text-xs text-[#6e6e73]">
                    Persetujuan ini mengunci 8 butir Kontrak dan membuka pengerjaan Milestone 1.
                  </p>

                  <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                    <input
                      id="client-a-approve-name"
                      type="text"
                      value={approvalName}
                      onChange={(e) => actions.setApprovalName(e.target.value)}
                      placeholder="Contoh: Rina (Kopi Senja)"
                      className="h-11 flex-1 rounded-lg border border-[#d2d2d7] bg-white px-3.5 text-sm text-[#1d1d1f] focus-visible:outline-2 focus-visible:outline-[#158477]"
                    />
                    <button
                      type="button"
                      disabled={!approvalName.trim()}
                      onClick={actions.approveContract}
                      className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#158477] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#11786c] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <ShieldCheck size={16} aria-hidden />
                      Setujui Kontrak
                    </button>
                  </div>

                  {approvalName.trim() && (
                    <p className="mt-3 text-xs text-[#6e6e73]">
                      Tercatat sebagai persetujuan resmi:{" "}
                      <span className="font-semibold italic text-[#0051a8]">{approvalName}</span>
                    </p>
                  )}
                </div>
              </section>
            )}

            {/* Mode Milestone Aktif (Setelah Kontrak Disetujui) */}
            {project.contract.status === "approved" && (
              <>
                <div className="flex items-center justify-between gap-2 text-xs text-[#6e6e73]">
                  <span>Preview gambar ber-watermark berlaku 10 menit · File asli terkunci sampai Tagihan lunas.</span>
                  <button
                    type="button"
                    onClick={actions.refreshPreviews}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 font-medium text-[#11786c] hover:underline"
                  >
                    <RefreshCw size={12} aria-hidden />
                    Muat ulang preview
                  </button>
                </div>

                {project.milestones.map((ms, index) => {
                  const needsPick = isConceptMilestone(project, index);
                  const pickedId = ms.selected_file_id ?? draftSelections[ms.id] ?? null;
                  const canApprove = ms.status === "submitted" && (!needsPick || pickedId !== null);
                  const expectedInvoiceAmount = Math.floor((project.contract.price * ms.percent) / 100);
                  const msMeta = MILESTONE_STATUS_META[ms.status];

                  return (
                    <section
                      key={ms.id}
                      className="rounded-2xl border border-[#e5e5ea] bg-white p-5 sm:p-6"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#f5f5f7] pb-4">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="inline-flex size-6 items-center justify-center rounded-full bg-[#1d1d1f] text-xs font-semibold tabular-nums text-white">
                              {index + 1}
                            </span>
                            <h2 className="text-lg font-semibold text-[#1d1d1f]">
                              Milestone {index + 1} · {ms.title}
                            </h2>
                          </div>
                          <p className="mt-1 text-xs tabular-nums text-[#6e6e73]">
                            Porsi {ms.percent}% · Nilai Tagihan {formatRupiah(expectedInvoiceAmount)}
                          </p>
                        </div>

                        <span
                          className={`rounded-full border px-3 py-1 text-xs font-medium ${msMeta.toneClass}`}
                        >
                          {msMeta.label}
                        </span>
                      </div>

                      {ms.status === "submitted" && needsPick && (
                        <div className="mt-4 rounded-xl border border-[#4ad0be] bg-[#eefaf8] px-4 py-3 text-xs text-[#11786c]">
                          Pilih <strong>1 gambar konsep favoritmu</strong> dengan tombol{" "}
                          <strong>Pilih</strong> sebelum menyetujui Milestone ini.
                        </div>
                      )}

                      {ms.files.length > 0 ? (
                        <div className="mt-4 grid gap-4 sm:grid-cols-3">
                          {ms.files.map((file) => {
                            const isSelected = pickedId === file.id;
                            return (
                              <div
                                key={file.id}
                                className={`flex flex-col overflow-hidden rounded-xl border bg-[#fbfbfd] transition-all ${
                                  isSelected
                                    ? "border-[#3b6d11] ring-2 ring-[#3b6d11]/30"
                                    : "border-[#e5e5ea]"
                                }`}
                              >
                                {file.kind === "image" && file.preview_url ? (
                                  <div className="relative aspect-[16/10] bg-[#f5f5f7]">
                                    <img
                                      src={file.preview_url}
                                      alt={file.name}
                                      className="h-full w-full object-cover"
                                    />
                                    {isSelected && (
                                      <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-[#3b6d11] px-2.5 py-0.5 text-[11px] font-medium text-white">
                                        <Check size={11} aria-hidden />
                                        Dipilih
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <div className="flex aspect-[16/10] flex-col items-center justify-center gap-1.5 bg-[#f5f5f7] px-3 text-center">
                                    <FileArchive size={24} className="text-[#6e6e73]" aria-hidden />
                                    <span className="text-xs font-medium text-[#48484d]">
                                      File asli (tanpa preview)
                                    </span>
                                  </div>
                                )}

                                <div className="flex flex-1 flex-col justify-between gap-2.5 p-3">
                                  <div>
                                    <p className="truncate text-xs font-medium text-[#1d1d1f]">
                                      {file.name}
                                    </p>
                                    <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[#6e6e73]">
                                      <Lock size={11} aria-hidden />
                                      File asli terkunci
                                    </p>
                                  </div>

                                  {ms.status === "submitted" &&
                                    needsPick &&
                                    file.kind === "image" && (
                                      <button
                                        type="button"
                                        onClick={() => actions.pickConceptFile(ms.id, file.id)}
                                        className={`inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                                          isSelected
                                            ? "bg-[#3b6d11] text-white"
                                            : "border border-[#d2d2d7] bg-white text-[#1d1d1f] hover:bg-[#f5f5f7]"
                                        }`}
                                      >
                                        <Check size={13} aria-hidden />
                                        {isSelected ? "Konsep Dipilih" : "Pilih"}
                                      </button>
                                    )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="mt-4 rounded-xl border border-dashed border-[#d2d2d7] bg-[#fbfbfd] px-4 py-6 text-center text-xs text-[#6e6e73]">
                          Freelancer sedang menyiapkan hasil untuk Milestone ini.
                        </div>
                      )}

                      {ms.status === "submitted" && (
                        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#f5f5f7] pt-4">
                          <p className="text-xs text-[#48484d]">
                            Menyetujui akan mengunci Milestone ini dan menerbitkan Tagihan{" "}
                            <strong className="tabular-nums text-[#1d1d1f]">
                              {formatRupiah(expectedInvoiceAmount)}
                            </strong>
                            .
                          </p>
                          <button
                            type="button"
                            disabled={!canApprove}
                            onClick={() => actions.approveMilestone(ms.id)}
                            className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#158477] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#11786c] disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <Check size={16} aria-hidden />
                            Setujui Milestone
                          </button>
                        </div>
                      )}

                      {ms.invoices.length > 0 && (
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] px-4 py-3 text-xs">
                          <span className="font-medium text-[#48484d]">
                            Tagihan Milestone {index + 1} · Pembayaran langsung per Tagihan
                          </span>
                          <div className="flex items-center gap-2.5">
                            <span className="text-sm font-semibold tabular-nums text-[#1d1d1f]">
                              {formatRupiah(ms.invoices[0].amount)}
                            </span>
                            <span className="rounded-full border border-[#d2d2d7] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#48484d]">
                              {ms.invoices[0].status === "paid" ? "Lunas" : "Belum lunas"}
                            </span>
                          </div>
                        </div>
                      )}
                    </section>
                  );
                })}

                {/* Kontrak Terkunci (Ringkas + Bisa Dibuka) */}
                <section className="rounded-xl border border-[#e5e5ea] bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                    <div className="flex items-center gap-3">
                      <span className="rounded border border-dashed border-[#0051a8] px-2 py-0.5 text-[11px] font-bold tracking-wider text-[#0051a8]">
                        TERKUNCI
                      </span>
                      <div className="text-xs">
                        <p className="font-semibold text-[#1d1d1f]">
                          Kontrak · <span className="tabular-nums">{formatRupiah(project.contract.price)}</span> · Kuota {project.contract.revision_quota} Putaran
                        </p>
                        <p className="text-[#6e6e73]">
                          Disetujui oleh {project.contract.approved_name} ({formatApprovedAt(project.contract.approved_at)})
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setContractExpanded((prev) => !prev)}
                      className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-[#e5e5ea] bg-[#fbfbfd] px-3 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                    >
                      {contractExpanded ? (
                        <>
                          Sembunyikan <ChevronUp size={14} aria-hidden />
                        </>
                      ) : (
                        <>
                          Lihat 8 butir Kontrak <ChevronDown size={14} aria-hidden />
                        </>
                      )}
                    </button>
                  </div>

                  {contractExpanded && (
                    <dl className="divide-y divide-[#f5f5f7] border-t border-[#e5e5ea]">
                      {SCOPE_FIELDS.map((field) => (
                        <div
                          key={field.key}
                          className="grid gap-1 px-5 py-3 sm:grid-cols-[200px_1fr] sm:gap-4"
                        >
                          <dt className="text-xs font-semibold text-[#1d1d1f]">{field.label}</dt>
                          <dd className="text-xs leading-relaxed text-[#48484d]">
                            {project.contract.scope[field.key]}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </section>
              </>
            )}

            <p className="text-right text-xs text-[#6e6e73]" aria-live="polite">
              State: <span className="font-medium text-[#1d1d1f]">{lastEvent}</span>
            </p>
          </>
        )}
      </main>
    </div>
  );
}
