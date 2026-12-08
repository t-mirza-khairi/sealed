"use client";

import { useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileArchive,
  ImagePlus,
  Lock,
  RotateCcw,
  Send,
  Upload,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import {
  CATEGORY_LABELS,
  CONTRACT_STATUS_META,
  MILESTONE_STATUS_META,
  SCOPE_FIELDS,
  type ScenarioPreset,
  type VariantProps,
  formatApprovedAt,
  formatRupiah,
} from "./mockProjectData";

const SCENARIOS: Array<{ id: ScenarioPreset; label: string }> = [
  { id: "draft", label: "Draft" },
  { id: "sent", label: "Terkirim" },
  { id: "approved", label: "Berjalan" },
];

/**
 * Varian C — Linimasa Vertikal
 * Kolom tunggal berurutan kronologis dengan bilah komando atas, Kontrak yang ringkas saat terkunci, dan linimasa filmstrip per Milestone.
 */
export function VariantC({ project, actions, copied, lastEvent }: VariantProps) {
  const { contract, milestones } = project;
  const [contractExpanded, setContractExpanded] = useState(false);

  const isDraft = contract.status === "draft";
  const isSent = contract.status === "sent";
  const isApproved = contract.status === "approved";
  const showFullContract = !isApproved || contractExpanded;
  const contractMeta = CONTRACT_STATUS_META[contract.status];

  const submittedMilestone = milestones.find((m) => m.status === "submitted");
  const activeUploadMilestone = milestones.find(
    (m) => m.status === "in_progress" && m.files.length > 0,
  );

  const fullClientUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${project.client_link}`
      : `https://sealed.my.id${project.client_link}`;

  return (
    <div className="min-h-svh bg-[#f5f5f7] pb-28 text-[#1d1d1f] [color-scheme:light]">
      {/* Bilah Komando Atas Sticky */}
      <header className="sticky top-0 z-20 border-b border-[#e5e5ea] bg-[#f5f5f7]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[880px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo className="text-base text-[#1d1d1f]" />
            <div className="h-4 w-px bg-[#d2d2d7]" aria-hidden />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-semibold text-[#1d1d1f]">{project.name}</h1>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${contractMeta.toneClass}`}
                >
                  {contractMeta.label}
                </span>
              </div>
              <p className="text-[11px] text-[#6e6e73]">
                {CATEGORY_LABELS[project.category]} · {project.client_name}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Skenario proyek"
              className="inline-flex rounded-lg border border-[#d2d2d7] bg-white p-0.5 text-[11px]"
            >
              {SCENARIOS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => actions.loadScenario(item.id)}
                  className={`cursor-pointer rounded-md px-2 py-1 font-medium transition-colors ${
                    contract.status === item.id
                      ? "bg-[#1d1d1f] text-white"
                      : "text-[#6e6e73] hover:text-[#1d1d1f]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {isDraft && (
              <button
                type="button"
                onClick={actions.sendContract}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#158477] px-3.5 text-xs font-medium text-white hover:bg-[#11786c]"
              >
                <Send size={13} aria-hidden />
                Kirim kontrak
              </button>
            )}
            {isSent && (
              <button
                type="button"
                onClick={actions.simulateClientApproveContract}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#158477] px-3.5 text-xs font-medium text-white hover:bg-[#11786c]"
              >
                <Check size={13} aria-hidden />
                Simulasikan Klien Setuju
              </button>
            )}
            {isApproved && submittedMilestone && (
              <button
                type="button"
                onClick={() => actions.simulateClientApproveMilestone(submittedMilestone.id)}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#158477] px-3.5 text-xs font-medium text-white hover:bg-[#11786c]"
              >
                <Check size={13} aria-hidden />
                Setujui {submittedMilestone.title}
              </button>
            )}
            {isApproved && !submittedMilestone && activeUploadMilestone && (
              <button
                type="button"
                onClick={() => actions.submitMilestone(activeUploadMilestone.id)}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#1d1d1f] px-3.5 text-xs font-medium text-white hover:bg-[#48484d]"
              >
                <Send size={13} aria-hidden />
                Kirim {activeUploadMilestone.title}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[880px] space-y-6 px-4 pt-6 sm:px-6">
        {/* Bagian 1 — Kontrak (Otomatis Ringkas Setelah Terkunci) */}
        <section
          aria-labelledby="variant-c-contract"
          className="rounded-xl border border-[#e5e5ea] bg-white"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div className="flex flex-wrap items-center gap-3">
              {isApproved ? (
                <span className="rounded border border-dashed border-[#0051a8] px-2 py-0.5 text-[11px] font-bold tracking-wider text-[#0051a8]">
                  TERKUNCI
                </span>
              ) : (
                <span className="rounded bg-[#f5f5f7] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#48484d]">
                  8 BUTIR
                </span>
              )}
              <div>
                <h2 id="variant-c-contract" className="text-sm font-semibold text-[#1d1d1f]">
                  Kontrak · <span className="tabular-nums">{formatRupiah(contract.price)}</span> · Kuota{" "}
                  <span className="tabular-nums">{contract.revision_quota}</span> Putaran
                </h2>
                <p className="text-xs text-[#6e6e73]">
                  {isApproved
                    ? `Disetujui ${contract.approved_name} (${formatApprovedAt(contract.approved_at)})`
                    : isSent
                    ? "Kontrak sudah dikirim ke Klien dan terkunci sementara."
                    : "Sunting 8 butir scope sebelum dikirim ke Klien."}
                </p>
              </div>
            </div>

            {isApproved ? (
              <button
                type="button"
                onClick={() => setContractExpanded((prev) => !prev)}
                className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-[#e5e5ea] bg-[#fbfbfd] px-3 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
              >
                {contractExpanded ? (
                  <>
                    Tutup detail <ChevronUp size={14} aria-hidden />
                  </>
                ) : (
                  <>
                    Lihat 8 butir <ChevronDown size={14} aria-hidden />
                  </>
                )}
              </button>
            ) : (
              <div className="flex items-center gap-2">
                {isDraft ? (
                  <button
                    type="button"
                    onClick={actions.saveDraft}
                    className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-[#d2d2d7] bg-white px-3 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                  >
                    Simpan draft
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={actions.withdrawContract}
                    className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-[#d2d2d7] bg-white px-3 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                  >
                    <RotateCcw size={13} aria-hidden />
                    Tarik kembali
                  </button>
                )}
              </div>
            )}
          </div>

          {showFullContract && (
            <div className="border-t border-[#e5e5ea]">
              <dl className="divide-y divide-[#f5f5f7]">
                {SCOPE_FIELDS.map((field) => (
                  <div
                    key={field.key}
                    className="grid gap-1 px-5 py-3 sm:grid-cols-[200px_1fr] sm:gap-4"
                  >
                    <dt className="text-xs font-semibold text-[#1d1d1f]">{field.label}</dt>
                    <dd className="text-xs leading-relaxed text-[#48484d]">
                      {isDraft ? (
                        <input
                          type="text"
                          value={contract.scope[field.key]}
                          onChange={(e) => actions.updateScopeField(field.key, e.target.value)}
                          className="w-full rounded border border-[#d2d2d7] bg-[#fbfbfd] px-2.5 py-1.5 text-xs text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
                        />
                      ) : (
                        contract.scope[field.key]
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </section>

        {/* Bagian 2 — Link Proyek Klien */}
        <section
          aria-label="Link proyek untuk Klien"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e5e5ea] bg-white px-5 py-3.5"
        >
          <div className="min-w-0">
            <span className="text-xs font-semibold text-[#1d1d1f]">Link Klien (tanpa login): </span>
            <span className="font-mono text-xs text-[#6e6e73]">{fullClientUrl}</span>
          </div>
          <button
            type="button"
            onClick={actions.copyClientLink}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
          >
            {copied ? (
              <>
                <Check size={13} className="text-[#3b6d11]" aria-hidden />
                Tersalin
              </>
            ) : (
              <>
                <Copy size={13} aria-hidden />
                Salin link
              </>
            )}
          </button>
        </section>

        {/* Bagian 3 — Linimasa Milestone Vertikal */}
        <section aria-label="Linimasa Milestone" className="relative space-y-6 pl-4 sm:pl-6">
          <div
            className="absolute top-3 bottom-3 left-[11px] w-px bg-[#d2d2d7] sm:left-[15px]"
            aria-hidden
          />

          {milestones.map((ms, index) => {
            const isFinal = index === milestones.length - 1;
            const msMeta = MILESTONE_STATUS_META[ms.status];
            const canUpload = isApproved && ms.status === "in_progress";
            const shareAmount = Math.floor((contract.price * ms.percent) / 100);

            return (
              <article key={ms.id} className="relative pl-5 sm:pl-6">
                <span
                  className={`absolute top-5 -left-[13px] flex size-6 items-center justify-center rounded-full border text-xs font-semibold tabular-nums sm:-left-[15px] ${
                    ms.status === "approved"
                      ? "border-[#3b6d11] bg-[#3b6d11] text-white"
                      : ms.status === "submitted"
                      ? "border-[#158477] bg-[#158477] text-white"
                      : "border-[#d2d2d7] bg-white text-[#1d1d1f]"
                  }`}
                >
                  {ms.status === "approved" ? <Check size={12} aria-hidden /> : index + 1}
                </span>

                <div className="overflow-hidden rounded-xl border border-[#e5e5ea] bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-[#1d1d1f]">
                          {ms.title}
                        </h3>
                        <span className="font-mono text-xs tabular-nums text-[#6e6e73]">
                          {ms.percent}% · {formatRupiah(shareAmount)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${msMeta.toneClass}`}
                      >
                        {msMeta.label}
                      </span>
                      {ms.status === "in_progress" && isApproved && (
                        <button
                          type="button"
                          disabled={ms.files.length === 0}
                          onClick={() => actions.submitMilestone(ms.id)}
                          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-[#1d1d1f] px-3 text-xs font-medium text-white hover:bg-[#48484d] disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <Send size={12} aria-hidden />
                          Kirim
                        </button>
                      )}
                      {ms.status === "submitted" && (
                        <button
                          type="button"
                          onClick={() => actions.simulateClientApproveMilestone(ms.id)}
                          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-[#158477] px-3 text-xs font-medium text-white hover:bg-[#11786c]"
                        >
                          <Check size={12} aria-hidden />
                          Simulasikan Setuju
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Filmstrip Horizontal Preview */}
                  <div className="border-t border-[#f5f5f7] px-5 py-4">
                    {ms.files.length > 0 ? (
                      <div className="flex gap-3 overflow-x-auto pb-1">
                        {ms.files.map((file) => {
                          const isSelected = ms.selected_file_id === file.id;
                          return (
                            <div
                              key={file.id}
                              className={`w-52 shrink-0 overflow-hidden rounded-lg border bg-[#fbfbfd] ${
                                isSelected
                                  ? "border-[#3b6d11] ring-1 ring-[#3b6d11]"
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
                                    <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-[#3b6d11] px-2 py-0.5 text-[10px] font-medium text-white">
                                      <Check size={10} aria-hidden />
                                      Pilihan Klien
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <div className="flex aspect-[16/10] flex-col items-center justify-center gap-1 bg-[#f5f5f7]">
                                  <FileArchive size={20} className="text-[#6e6e73]" aria-hidden />
                                  <span className="text-[11px] text-[#48484d]">File Asli</span>
                                </div>
                              )}
                              <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                                <span className="truncate text-[11px] font-medium text-[#1d1d1f]">
                                  {file.name}
                                </span>
                                <Lock size={11} className="shrink-0 text-[#6e6e73]" aria-hidden />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-[#6e6e73]">
                        {isApproved
                          ? "Belum ada file diunggah."
                          : "Menunggu Kontrak disetujui Klien."}
                      </p>
                    )}

                    {canUpload && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => actions.addSampleFile(ms.id, "image")}
                          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-2.5 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                        >
                          <ImagePlus size={13} aria-hidden />
                          Tambah preview PNG
                        </button>
                        {isFinal && (
                          <button
                            type="button"
                            onClick={() => actions.addSampleFile(ms.id, "attachment")}
                            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-2.5 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                          >
                            <Upload size={13} aria-hidden />
                            Tambah file asli SVG
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Baris Struk Tagihan di Bawah Milestone */}
                  {ms.invoices.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#d2d2d7] bg-[#fbfbfd] px-5 py-2.5 text-xs">
                      <span className="text-[#6e6e73]">
                        Tagihan #{ms.invoices[0].id} · Terbit otomatis saat Milestone disetujui
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold tabular-nums text-[#1d1d1f]">
                          {formatRupiah(ms.invoices[0].amount)}
                        </span>
                        <span className="rounded-full border border-[#d2d2d7] bg-white px-2 py-0.5 text-[11px] font-medium text-[#48484d]">
                          {ms.invoices[0].status === "paid" ? "Lunas" : "Belum lunas"}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </section>

        <p className="text-right text-xs text-[#6e6e73]" aria-live="polite">
          State: <span className="font-medium text-[#1d1d1f]">{lastEvent}</span>
        </p>
      </main>
    </div>
  );
}
