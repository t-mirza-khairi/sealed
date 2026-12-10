"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  FileArchive,
  FileText,
  ImagePlus,
  Layers,
  Lock,
  Receipt,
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
 * Varian B — Sidebar Tahap & Fokus
 * Sidebar navigasi tahap di kiri, area kerja fokus tunggal di kanan (Kontrak, per-Milestone, atau Tagihan).
 */
export function VariantB({ project, actions, copied, lastEvent }: VariantProps) {
  const { contract, milestones } = project;
  const [section, setSection] = useState<string>("milestone-102");

  const activeMilestone =
    milestones.find((ms) => `milestone-${ms.id}` === section) ??
    (section.startsWith("milestone-") ? milestones[0] : null);
  const resolvedSection = activeMilestone
    ? `milestone-${activeMilestone.id}`
    : section === "tagihan"
    ? "tagihan"
    : "kontrak";

  const isDraft = contract.status === "draft";
  const isSent = contract.status === "sent";
  const isApproved = contract.status === "approved";
  const contractMeta = CONTRACT_STATUS_META[contract.status];
  const allInvoices = milestones.flatMap((ms, idx) =>
    ms.invoices.map((inv) => ({ ...inv, milestoneTitle: ms.title, milestoneIndex: idx + 1, percent: ms.percent })),
  );
  const fullClientUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${project.client_link}`
      : `https://sealed.my.id${project.client_link}`;

  return (
    <div className="grid min-h-svh bg-[#f5f5f7] pb-20 text-[#1d1d1f] [color-scheme:light] lg:grid-cols-[296px_1fr]">
      {/* Sidebar Tahap Proyek */}
      <aside className="flex flex-col justify-between border-b border-[#e5e5ea] bg-white p-5 lg:border-r lg:border-b-0">
        <div className="space-y-6">
          <div>
            <Logo className="text-lg text-[#1d1d1f]" />
            <h1 className="mt-4 text-lg font-semibold text-[#1d1d1f]">{project.name}</h1>
            <p className="text-xs text-[#6e6e73]">
              {CATEGORY_LABELS[project.category]} · {project.client_name}
            </p>
            {project.client_whatsapp && (
              <p className="mt-0.5 font-mono text-[11px] text-[#6e6e73]">
                WA {project.client_whatsapp}
              </p>
            )}
          </div>

          {/* Box Salin Link Klien */}
          <div className="rounded-lg border border-[#e5e5ea] bg-[#fbfbfd] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#1d1d1f]">Link Klien</span>
              <button
                type="button"
                onClick={actions.copyClientLink}
                className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[#11786c] hover:underline"
              >
                {copied ? <Check size={12} aria-hidden /> : <Copy size={12} aria-hidden />}
                {copied ? "Tersalin" : "Salin"}
              </button>
            </div>
            <p className="mt-1 truncate font-mono text-[11px] text-[#6e6e73]">{fullClientUrl}</p>
          </div>

          {/* Navigasi Tahap */}
          <nav aria-label="Tahap proyek" className="space-y-1.5">
            <p className="px-2 text-[11px] font-semibold tracking-wider text-[#6e6e73] uppercase">
              Bagian Proyek
            </p>

            <button
              type="button"
              onClick={() => setSection("kontrak")}
              className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                resolvedSection === "kontrak"
                  ? "bg-[#1d1d1f] font-medium text-white"
                  : "text-[#1d1d1f] hover:bg-[#f5f5f7]"
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <FileText size={16} aria-hidden />
                Kontrak
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  resolvedSection === "kontrak"
                    ? "bg-white/15 text-white"
                    : "bg-[#f5f5f7] text-[#6e6e73]"
                }`}
              >
                {isApproved ? "Terkunci" : isSent ? "Terkirim" : "Draft"}
              </span>
            </button>

            {milestones.map((ms, idx) => {
              const key = `milestone-${ms.id}`;
              const active = resolvedSection === key;
              return (
                <button
                  key={ms.id}
                  type="button"
                  onClick={() => setSection(key)}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                    active
                      ? "bg-[#1d1d1f] font-medium text-white"
                      : "text-[#1d1d1f] hover:bg-[#f5f5f7]"
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Layers size={16} aria-hidden />
                    <span>
                      {idx + 1}. {ms.title}
                    </span>
                  </span>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? "text-[#4ad0be]" : "text-[#6e6e73]"
                    }`}
                  >
                    {ms.percent}% · {ms.files.length} file
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setSection("tagihan")}
              className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                resolvedSection === "tagihan"
                  ? "bg-[#1d1d1f] font-medium text-white"
                  : "text-[#1d1d1f] hover:bg-[#f5f5f7]"
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Receipt size={16} aria-hidden />
                Tagihan
              </span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  resolvedSection === "tagihan" ? "text-[#4ad0be]" : "text-[#6e6e73]"
                }`}
              >
                {allInvoices.length}
              </span>
            </button>
          </nav>
        </div>

        {/* Skenario Uji Prototype */}
        <div className="mt-6 space-y-2 border-t border-[#e5e5ea] pt-4">
          <p className="text-[11px] font-medium text-[#6e6e73]">Simulasi kondisi proyek</p>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#f5f5f7] p-1 text-xs">
            {SCENARIOS.map((item) => {
              const active = contract.status === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => actions.loadScenario(item.id)}
                  className={`cursor-pointer rounded-md py-1.5 font-medium transition-colors ${
                    active ? "bg-white text-[#1d1d1f] shadow-xs" : "text-[#6e6e73] hover:text-[#1d1d1f]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          <p className="truncate text-[11px] text-[#6e6e73]" title={lastEvent}>
            {lastEvent}
          </p>
        </div>
      </aside>

      {/* Kanvas Fokus Tunggal di Kanan */}
      <main className="p-6 lg:p-10">
        <div className="mx-auto max-w-4xl">
          {resolvedSection === "kontrak" && (
            <section aria-labelledby="variant-b-contract" className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span
                    className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${contractMeta.toneClass}`}
                  >
                    {contractMeta.label}
                  </span>
                  <h2 id="variant-b-contract" className="mt-2 text-2xl font-semibold text-[#1d1d1f]">
                    Kontrak Proyek (8 Butir Scope)
                  </h2>
                </div>

                <div className="flex flex-wrap gap-2">
                  {isDraft && (
                    <>
                      <button
                        type="button"
                        onClick={actions.saveDraft}
                        className="inline-flex h-11 cursor-pointer items-center rounded-lg border border-[#d2d2d7] bg-white px-4 text-sm font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                      >
                        Simpan draft
                      </button>
                      <button
                        type="button"
                        onClick={actions.sendContract}
                        className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#158477] px-5 text-sm font-medium text-white hover:bg-[#11786c]"
                      >
                        <Send size={16} aria-hidden />
                        Kirim kontrak
                      </button>
                    </>
                  )}
                  {isSent && (
                    <>
                      <button
                        type="button"
                        onClick={actions.withdrawContract}
                        className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-[#d2d2d7] bg-white px-4 text-sm font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                      >
                        <RotateCcw size={16} aria-hidden />
                        Tarik kembali
                      </button>
                      <button
                        type="button"
                        onClick={actions.simulateClientApproveContract}
                        className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#158477] px-5 text-sm font-medium text-white hover:bg-[#11786c]"
                      >
                        <Check size={16} aria-hidden />
                        Simulasikan Klien Setuju
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Ringkasan Angka & Pembagian Milestone */}
              <div className="rounded-xl border border-[#e5e5ea] bg-white p-5">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <p className="text-xs text-[#6e6e73]">Harga disepakati</p>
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
                    <p className="text-xs text-[#6e6e73]">Biaya Putaran tambahan</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums text-[#1d1d1f]">
                      {formatRupiah(contract.extra_revision_price)}
                    </p>
                  </div>
                </div>

                <div className="mt-5 border-t border-[#f5f5f7] pt-4">
                  <div className="mb-2 flex items-center justify-between text-xs text-[#6e6e73]">
                    <span>Pembagian rencana Milestone</span>
                    <span className="font-mono tabular-nums">Total 100%</span>
                  </div>
                  <div className="flex h-3 overflow-hidden rounded-full bg-[#f5f5f7]">
                    {contract.milestones.map((plan, i) => (
                      <div
                        key={plan.title}
                        style={{ width: `${plan.percent}%` }}
                        className={i % 2 === 0 ? "bg-[#4ad0be]" : "bg-[#158477]"}
                        title={`${plan.title}: ${plan.percent}%`}
                      />
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-4 text-xs text-[#48484d]">
                    {contract.milestones.map((plan, i) => (
                      <span key={plan.title} className="inline-flex items-center gap-1.5 tabular-nums">
                        <span
                          className={`inline-block size-2 rounded-full ${
                            i % 2 === 0 ? "bg-[#4ad0be]" : "bg-[#158477]"
                          }`}
                        />
                        {plan.title} ({plan.percent}%)
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Grid 2 Kolom 8 Butir Scope */}
              <div className="grid gap-4 sm:grid-cols-2">
                {SCOPE_FIELDS.map((field) => (
                  <div key={field.key} className="rounded-xl border border-[#e5e5ea] bg-white p-4">
                    <label
                      htmlFor={`b-${field.key}`}
                      className="block text-xs font-semibold text-[#1d1d1f]"
                    >
                      {field.label}
                    </label>
                    {isDraft ? (
                      <textarea
                        id={`b-${field.key}`}
                        rows={3}
                        value={contract.scope[field.key]}
                        onChange={(e) => actions.updateScopeField(field.key, e.target.value)}
                        className="mt-2 w-full resize-none rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] p-2.5 text-sm leading-relaxed text-[#1d1d1f] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#158477]"
                      />
                    ) : (
                      <p className="mt-2 text-sm leading-relaxed text-[#48484d]">
                        {contract.scope[field.key]}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {resolvedSection.startsWith("milestone-") && activeMilestone && (
            <section aria-labelledby="variant-b-milestone" className="space-y-6">
              {(() => {
                const msIndex = milestones.findIndex((m) => m.id === activeMilestone.id);
                const isFinal = msIndex === milestones.length - 1;
                const msMeta = MILESTONE_STATUS_META[activeMilestone.status];
                const canUpload = isApproved && activeMilestone.status === "in_progress";
                const shareAmount = Math.floor((contract.price * activeMilestone.percent) / 100);

                return (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <span
                          className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${msMeta.toneClass}`}
                        >
                          {msMeta.label}
                        </span>
                        <h2 id="variant-b-milestone" className="mt-2 text-2xl font-semibold text-[#1d1d1f]">
                          Milestone {msIndex + 1} · {activeMilestone.title}
                        </h2>
                        <p className="mt-1 text-sm tabular-nums text-[#6e6e73]">
                          Porsi {activeMilestone.percent}% dari Kontrak · Nilai Tagihan{" "}
                          {formatRupiah(shareAmount)}
                        </p>
                      </div>

                      {activeMilestone.status === "in_progress" && isApproved && (
                        <button
                          type="button"
                          disabled={activeMilestone.files.length === 0}
                          onClick={() => actions.submitMilestone(activeMilestone.id)}
                          className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#1d1d1f] px-5 text-sm font-medium text-white hover:bg-[#48484d] disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <Send size={16} aria-hidden />
                          Kirim milestone ke Klien
                        </button>
                      )}

                      {activeMilestone.status === "submitted" && (
                        <button
                          type="button"
                          onClick={() => actions.simulateClientApproveMilestone(activeMilestone.id)}
                          className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#158477] px-5 text-sm font-medium text-white hover:bg-[#11786c]"
                        >
                          <Check size={16} aria-hidden />
                          Simulasikan Klien Setujui
                        </button>
                      )}
                    </div>

                    {/* Panel Unggah */}
                    {canUpload && (
                      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-dashed border-[#4ad0be] bg-white p-5">
                        <div>
                          <p className="text-sm font-semibold text-[#1d1d1f]">
                            Unggah hasil Milestone (maks 20 MB per file)
                          </p>
                          <p className="mt-0.5 text-xs text-[#6e6e73]">
                            PNG/JPG otomatis mendapat preview ber-watermark; file asli tetap terkunci sampai seluruh Tagihan lunas.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => actions.addSampleFile(activeMilestone.id, "image")}
                            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                          >
                            <ImagePlus size={14} aria-hidden />
                            Tambah preview PNG
                          </button>
                          {isFinal && (
                            <button
                              type="button"
                              onClick={() => actions.addSampleFile(activeMilestone.id, "attachment")}
                              className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
                            >
                              <Upload size={14} aria-hidden />
                              Tambah file asli SVG
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Galeri Preview Besar */}
                    {activeMilestone.files.length > 0 ? (
                      <div className="grid gap-4 sm:grid-cols-2">
                        {activeMilestone.files.map((file) => {
                          const isSelected = activeMilestone.selected_file_id === file.id;
                          return (
                            <div
                              key={file.id}
                              className={`overflow-hidden rounded-xl border bg-white ${
                                isSelected
                                  ? "border-[#3b6d11] ring-2 ring-[#3b6d11]/25"
                                  : "border-[#e5e5ea]"
                              }`}
                            >
                              {file.kind === "image" && file.preview_url ? (
                                <div className="relative aspect-[16/10] bg-[#fbfbfd]">
                                  <img
                                    src={file.preview_url}
                                    alt={file.name}
                                    className="h-full w-full object-cover"
                                  />
                                  {isSelected && (
                                    <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-[#3b6d11] px-2.5 py-1 text-xs font-medium text-white">
                                      <Check size={12} aria-hidden />
                                      Dipilih Klien
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <div className="flex aspect-[16/10] flex-col items-center justify-center gap-2 bg-[#fbfbfd]">
                                  <FileArchive size={28} className="text-[#6e6e73]" aria-hidden />
                                  <p className="text-xs font-medium text-[#48484d]">
                                    File Vektor Final (tanpa preview)
                                  </p>
                                </div>
                              )}
                              <div className="flex items-center justify-between gap-2 border-t border-[#f5f5f7] px-4 py-3">
                                <span className="truncate text-sm font-medium text-[#1d1d1f]">
                                  {file.name}
                                </span>
                                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#f5f5f7] px-2.5 py-0.5 text-[11px] text-[#6e6e73]">
                                  <Lock size={11} aria-hidden />
                                  File asli terkunci
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-[#e5e5ea] bg-white p-10 text-center text-sm text-[#6e6e73]">
                        {isApproved
                          ? "Belum ada file pada Milestone ini."
                          : "Milestone ini menunggu persetujuan Kontrak oleh Klien."}
                      </div>
                    )}

                    {/* Tagihan Milestone */}
                    {activeMilestone.invoices.length > 0 && (
                      <div className="flex items-center justify-between rounded-xl border border-[#e5e5ea] bg-white p-5">
                        <div>
                          <p className="text-xs text-[#6e6e73]">Tagihan diterbitkan</p>
                          <p className="mt-0.5 text-lg font-semibold tabular-nums text-[#1d1d1f]">
                            {formatRupiah(activeMilestone.invoices[0].amount)}
                          </p>
                        </div>
                        <span className="rounded-full border border-[#d2d2d7] bg-[#fbfbfd] px-3 py-1 text-xs font-medium text-[#48484d]">
                          {activeMilestone.invoices[0].status === "paid" ? "Lunas" : "Belum lunas"}
                        </span>
                      </div>
                    )}
                  </>
                );
              })()}
            </section>
          )}

          {resolvedSection === "tagihan" && (
            <section aria-labelledby="variant-b-invoices" className="space-y-5">
              <div>
                <h2 id="variant-b-invoices" className="text-2xl font-semibold text-[#1d1d1f]">
                  Daftar Tagihan Proyek
                </h2>
                <p className="mt-1 text-sm text-[#6e6e73]">
                  Sealed hanya mencatat status Tagihan per Milestone — tanpa saldo atau dana yang ditahan.
                </p>
              </div>

              <div className="overflow-hidden rounded-xl border border-[#e5e5ea] bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#e5e5ea] bg-[#fbfbfd] text-xs font-semibold text-[#6e6e73]">
                    <tr>
                      <th className="px-5 py-3">Milestone</th>
                      <th className="px-5 py-3">Porsi</th>
                      <th className="px-5 py-3">Nominal Tagihan</th>
                      <th className="px-5 py-3">Status Pembayaran</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f5f5f7]">
                    {allInvoices.length > 0 ? (
                      allInvoices.map((inv) => (
                        <tr key={inv.id}>
                          <td className="px-5 py-3.5 font-medium text-[#1d1d1f]">
                            Milestone {inv.milestoneIndex} · {inv.milestoneTitle}
                          </td>
                          <td className="px-5 py-3.5 tabular-nums text-[#6e6e73]">{inv.percent}%</td>
                          <td className="px-5 py-3.5 font-semibold tabular-nums text-[#1d1d1f]">
                            {formatRupiah(inv.amount)}
                          </td>
                          <td className="px-5 py-3.5">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                inv.status === "paid"
                                  ? "bg-[#3b6d11] text-white"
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
                        <td colSpan={4} className="px-5 py-8 text-center text-sm text-[#6e6e73]">
                          Belum ada Tagihan. Tagihan otomatis terbit saat Klien menyetujui sebuah Milestone.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {isApproved && contract.approved_at && (
                <p className="text-xs text-[#6e6e73]">
                  Kontrak disetujui oleh {contract.approved_name} pada {formatApprovedAt(contract.approved_at)}.
                </p>
              )}
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
