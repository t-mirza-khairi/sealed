"use client";

import {
  Check,
  Copy,
  FileArchive,
  ImagePlus,
  Lock,
  RotateCcw,
  Send,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { Logo, LogoMark } from "@/components/Logo";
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
 * Varian A — Meja Kerja Split
 * Lembar Kontrak A4 fisik melekat di kiri, aliran Link Klien, Milestone, dan Tagihan di kanan.
 */
export function VariantA({ project, actions, copied, lastEvent }: VariantProps) {
  const { contract, milestones } = project;
  const isDraft = contract.status === "draft";
  const isSent = contract.status === "sent";
  const isApproved = contract.status === "approved";
  const contractMeta = CONTRACT_STATUS_META[contract.status];
  const fullClientUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${project.client_link}`
      : `https://sealed.my.id${project.client_link}`;

  return (
    <div className="min-h-svh bg-[#f5f5f7] pb-24 text-[#1d1d1f] [color-scheme:light]">
      {/* Header Tipis */}
      <header className="border-b border-[#e5e5ea] bg-white">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo className="text-lg text-[#1d1d1f]" />
            <span className="text-[#d2d2d7]" aria-hidden>
              /
            </span>
            <div className="flex items-baseline gap-2">
              <h1 className="text-sm font-semibold text-[#1d1d1f] sm:text-base">{project.name}</h1>
              <span className="hidden text-xs text-[#6e6e73] sm:inline">
                {CATEGORY_LABELS[project.category]} · {project.client_name}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Skenario contoh"
              className="inline-flex items-center rounded-lg border border-[#e5e5ea] bg-[#f5f5f7] p-0.5 text-xs"
            >
              {SCENARIOS.map((item) => {
                const active = contract.status === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => actions.loadScenario(item.id)}
                    className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors ${
                      active
                        ? "bg-white text-[#1d1d1f] shadow-xs"
                        : "text-[#6e6e73] hover:text-[#1d1d1f]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <span
              className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${contractMeta.toneClass}`}
            >
              {contractMeta.label}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1320px] gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[440px_1fr] lg:items-start">
        {/* Kolom Kiri — Lembar Kontrak Fisik A4 */}
        <section aria-labelledby="variant-a-contract-heading" className="lg:sticky lg:top-6">
          <div className="rounded-xl border border-[#d2d2d7] bg-white p-6 shadow-[0_12px_32px_-16px_rgba(29,29,31,0.16)]">
            <div className="flex items-start justify-between gap-3 border-b border-[#e5e5ea] pb-4">
              <div className="flex items-center gap-2.5">
                <LogoMark className="h-6 w-auto text-[#1d1d1f]" />
                <div>
                  <h2
                    id="variant-a-contract-heading"
                    className="text-sm font-bold tracking-tight text-[#1d1d1f]"
                  >
                    KONTRAK
                  </h2>
                  <p className="text-xs text-[#6e6e73]">8 Butir Kesepakatan Awal</p>
                </div>
              </div>

              {isApproved ? (
                <div className="-rotate-3 rounded border-2 border-dashed border-[#0051a8] px-2.5 py-1 text-[11px] font-bold tracking-widest text-[#0051a8]">
                  TERKUNCI
                </div>
              ) : (
                <span className="rounded-md bg-[#f5f5f7] px-2 py-1 font-mono text-[11px] font-medium text-[#6e6e73]">
                  8 BUTIR
                </span>
              )}
            </div>

            {/* Ringkasan Nilai & Putaran */}
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-[#e5e5ea] bg-[#fbfbfd] p-3">
              <div>
                <p className="text-[11px] text-[#6e6e73]">Nilai proyek</p>
                {isDraft ? (
                  <input
                    type="number"
                    min={1}
                    value={contract.price}
                    onChange={(e) => actions.updateContractPrice(Number(e.target.value) || 0)}
                    aria-label="Nilai proyek rupiah"
                    className="mt-0.5 w-full rounded border border-[#d2d2d7] bg-white px-2 py-1 text-xs font-semibold tabular-nums text-[#1d1d1f] focus-visible:outline-2 focus-visible:outline-[#158477]"
                  />
                ) : (
                  <p className="mt-0.5 text-sm font-semibold tabular-nums text-[#1d1d1f]">
                    {formatRupiah(contract.price)}
                  </p>
                )}
              </div>
              <div>
                <p className="text-[11px] text-[#6e6e73]">Kuota Putaran</p>
                {isDraft ? (
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={contract.revision_quota}
                    onChange={(e) => actions.updateRevisionQuota(Number(e.target.value) || 0)}
                    aria-label="Kuota Putaran revisi"
                    className="mt-0.5 w-full rounded border border-[#d2d2d7] bg-white px-2 py-1 text-xs font-semibold tabular-nums text-[#1d1d1f] focus-visible:outline-2 focus-visible:outline-[#158477]"
                  />
                ) : (
                  <p className="mt-0.5 text-sm font-semibold tabular-nums text-[#1d1d1f]">
                    {contract.revision_quota} Putaran
                  </p>
                )}
              </div>
              <div>
                <p className="text-[11px] text-[#6e6e73]">Putaran ekstra</p>
                {isDraft ? (
                  <input
                    type="number"
                    min={0}
                    value={contract.extra_revision_price}
                    onChange={(e) => actions.updateExtraRevisionPrice(Number(e.target.value) || 0)}
                    aria-label="Biaya Putaran tambahan"
                    className="mt-0.5 w-full rounded border border-[#d2d2d7] bg-white px-2 py-1 text-xs font-semibold tabular-nums text-[#1d1d1f] focus-visible:outline-2 focus-visible:outline-[#158477]"
                  />
                ) : (
                  <p className="mt-0.5 text-sm font-semibold tabular-nums text-[#1d1d1f]">
                    {formatRupiah(contract.extra_revision_price)}
                  </p>
                )}
              </div>
            </div>

            {/* 8 Butir Scope */}
            <dl className="mt-4 max-h-[340px] space-y-3 overflow-y-auto pr-1 text-xs">
              {SCOPE_FIELDS.map((field) => (
                <div key={field.key} className="border-b border-[#f5f5f7] pb-2.5 last:border-b-0">
                  <dt className="font-semibold text-[#1d1d1f]">{field.label}</dt>
                  <dd className="mt-1 text-[#48484d]">
                    {isDraft ? (
                      <textarea
                        rows={2}
                        value={contract.scope[field.key]}
                        onChange={(e) => actions.updateScopeField(field.key, e.target.value)}
                        className="w-full resize-none rounded-md border border-[#d2d2d7] bg-[#fbfbfd] px-2.5 py-1.5 text-xs leading-relaxed text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
                      />
                    ) : (
                      <p className="leading-relaxed">{contract.scope[field.key]}</p>
                    )}
                  </dd>
                </div>
              ))}
            </dl>

            {/* Persetujuan & Aksi Kontrak */}
            <div className="mt-4 border-t border-[#e5e5ea] pt-4">
              {isApproved ? (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold text-[#0051a8]">{contract.approved_name}</p>
                    <p className="text-[#6e6e73]">
                      Disetujui {formatApprovedAt(contract.approved_at)}
                    </p>
                  </div>
                  <ShieldCheck size={18} className="shrink-0 text-[#3b6d11]" aria-hidden />
                </div>
              ) : isSent ? (
                <div className="flex flex-col gap-2">
                  <p className="text-xs text-[#6e6e73]">
                    Kontrak sedang dibaca Klien. Tarik kembali ke draft jika masih perlu diubah.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={actions.withdrawContract}
                      className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-3 text-xs font-medium text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7]"
                    >
                      <RotateCcw size={14} aria-hidden />
                      Tarik kembali
                    </button>
                    <button
                      type="button"
                      onClick={actions.simulateClientApproveContract}
                      className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#158477] px-3 text-xs font-medium text-white transition-colors hover:bg-[#11786c]"
                    >
                      <Check size={14} aria-hidden />
                      Simulasikan Klien Setuju
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={actions.saveDraft}
                    className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center rounded-lg border border-[#d2d2d7] bg-white px-3 text-xs font-medium text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7]"
                  >
                    Simpan draft
                  </button>
                  <button
                    type="button"
                    onClick={actions.sendContract}
                    className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#158477] px-3 text-xs font-medium text-white transition-colors hover:bg-[#11786c]"
                  >
                    <Send size={14} aria-hidden />
                    Kirim kontrak
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Kolom Kanan — Link Klien, Milestone & Tagihan */}
        <div className="space-y-5">
          {/* Strip Link Proyek Klien */}
          <section
            aria-label="Link proyek untuk Klien"
            className="flex flex-col justify-between gap-3 rounded-xl border border-[#e5e5ea] bg-white p-4 sm:flex-row sm:items-center"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1d1d1f]">Link Proyek Klien</p>
              <p className="truncate font-mono text-xs text-[#6e6e73]">{fullClientUrl}</p>
            </div>
            <button
              type="button"
              onClick={actions.copyClientLink}
              className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 text-xs font-medium text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7]"
            >
              {copied ? (
                <>
                  <Check size={14} className="text-[#3b6d11]" aria-hidden />
                  Tersalin
                </>
              ) : (
                <>
                  <Copy size={14} aria-hidden />
                  Salin link
                </>
              )}
            </button>
          </section>

          {/* Daftar Milestone */}
          <section aria-label="Milestone proyek" className="space-y-4">
            {milestones.map((ms, index) => {
              const isFinalMilestone = index === milestones.length - 1;
              const msMeta = MILESTONE_STATUS_META[ms.status];
              const canUpload = isApproved && ms.status === "in_progress";
              const milestoneShareAmount = Math.floor((contract.price * ms.percent) / 100);

              return (
                <article
                  key={ms.id}
                  className="rounded-xl border border-[#e5e5ea] bg-white p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#f5f5f7] pb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex size-6 items-center justify-center rounded-full bg-[#f5f5f7] text-xs font-semibold tabular-nums text-[#1d1d1f]">
                          {index + 1}
                        </span>
                        <h3 className="text-base font-semibold text-[#1d1d1f]">
                          Milestone {index + 1} · {ms.title}
                        </h3>
                      </div>
                      <p className="mt-1 text-xs tabular-nums text-[#6e6e73]">
                        Porsi {ms.percent}% · Estimasi Tagihan {formatRupiah(milestoneShareAmount)}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${msMeta.toneClass}`}
                    >
                      {msMeta.label}
                    </span>
                  </div>

                  {/* Galeri Preview & Lampiran */}
                  {ms.files.length > 0 ? (
                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                      {ms.files.map((file) => {
                        const isSelected = ms.selected_file_id === file.id;
                        return (
                          <div
                            key={file.id}
                            className={`overflow-hidden rounded-lg border bg-[#fbfbfd] ${
                              isSelected ? "border-[#3b6d11] ring-1 ring-[#3b6d11]" : "border-[#e5e5ea]"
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
                                  <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-[#3b6d11] px-2 py-0.5 text-[10px] font-medium text-white">
                                    <Check size={10} aria-hidden />
                                    Pilihan Klien
                                  </span>
                                )}
                              </div>
                            ) : (
                              <div className="flex aspect-[16/10] flex-col items-center justify-center gap-1.5 bg-[#f5f5f7] px-3 text-center">
                                <FileArchive size={22} className="text-[#6e6e73]" aria-hidden />
                                <span className="text-[11px] font-medium text-[#48484d]">
                                  Lampiran Final
                                </span>
                              </div>
                            )}

                            <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                              <span className="truncate text-xs font-medium text-[#1d1d1f]">
                                {file.name}
                              </span>
                              <span
                                title="File asli terkunci sampai seluruh Tagihan lunas"
                                className="inline-flex shrink-0 items-center gap-1 text-[10px] text-[#6e6e73]"
                              >
                                <Lock size={11} aria-hidden />
                                Terkunci
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="mt-4 rounded-lg border border-dashed border-[#d2d2d7] bg-[#fbfbfd] px-4 py-6 text-center text-xs text-[#6e6e73]">
                      {isApproved
                        ? "Belum ada file. Unggah preview PNG/JPG untuk dikirim ke Klien."
                        : "Unggah hasil dibuka setelah Klien menyetujui Kontrak."}
                    </div>
                  )}

                  {/* Aksi Upload & Kirim Milestone */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-2">
                      {canUpload && (
                        <>
                          <button
                            type="button"
                            onClick={() => actions.addSampleFile(ms.id, "image")}
                            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-3 text-xs font-medium text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7]"
                          >
                            <ImagePlus size={14} aria-hidden />
                            Tambah preview PNG
                          </button>
                          {isFinalMilestone && (
                            <button
                              type="button"
                              onClick={() => actions.addSampleFile(ms.id, "attachment")}
                              className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-3 text-xs font-medium text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7]"
                            >
                              <Upload size={14} aria-hidden />
                              Tambah file asli SVG
                            </button>
                          )}
                        </>
                      )}
                    </div>

                    {ms.status === "in_progress" && isApproved && (
                      <button
                        type="button"
                        disabled={ms.files.length === 0}
                        onClick={() => actions.submitMilestone(ms.id)}
                        className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-[#1d1d1f] px-4 text-xs font-medium text-white transition-colors hover:bg-[#48484d] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Send size={14} aria-hidden />
                        Kirim milestone
                      </button>
                    )}

                    {ms.status === "submitted" && (
                      <button
                        type="button"
                        onClick={() => actions.simulateClientApproveMilestone(ms.id)}
                        className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-[#158477] px-4 text-xs font-medium text-white transition-colors hover:bg-[#11786c]"
                      >
                        <Check size={14} aria-hidden />
                        Simulasikan Klien Setujui Milestone
                      </button>
                    )}
                  </div>

                  {/* Tagihan Terkait Milestone */}
                  {ms.invoices.length > 0 && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e5e5ea] bg-[#fbfbfd] px-3.5 py-2.5 text-xs">
                      <span className="font-medium text-[#48484d]">
                        Tagihan Milestone {index + 1}
                      </span>
                      <div className="flex items-center gap-2.5">
                        <span className="font-semibold tabular-nums text-[#1d1d1f]">
                          {formatRupiah(ms.invoices[0].amount)}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            ms.invoices[0].status === "paid"
                              ? "bg-[#3b6d11] text-white"
                              : "border border-[#d2d2d7] bg-white text-[#48484d]"
                          }`}
                        >
                          {ms.invoices[0].status === "paid" ? "Lunas" : "Belum lunas"}
                        </span>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </section>

          <p className="text-xs text-[#6e6e73]" aria-live="polite">
            Status aksi terakhir: <span className="font-medium text-[#1d1d1f]">{lastEvent}</span>
          </p>
        </div>
      </main>
    </div>
  );
}
