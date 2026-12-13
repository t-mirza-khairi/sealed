"use client";

import { useState, type MouseEvent } from "react";
import Link from "next/link";
import { Layers, Lock } from "lucide-react";
import { postClientAction } from "./clientMilestoneApi";
import type { ClientRevisionRoundView } from "./types";
import { STAGE_ACCENTS } from "@/components/stageAccent";
import { useClientProject } from "./ClientProjectShell";
import {
  MILESTONE_STATUS_LABELS,
  clientProjectSectionHref,
  formatRevisionRoundStatusLabel,
  isRevisionItemPending,
  isRevisionRoundPending,
  resolveLowRevisionBadge,
  formatRupiah,
  summarizeProjectBilling,
} from "./billingModel";

type DraftPin = { file_id: number; x: number; y: number; comment: string };

const BUTTON =
  "inline-flex min-h-9 items-center rounded-lg px-3 text-xs font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] disabled:cursor-not-allowed disabled:opacity-50";
const PRIMARY = `${BUTTON} bg-[#1d1d1f] text-[#f5f5f7] hover:bg-[#48484d]`;
const SECONDARY = `${BUTTON} border border-[#d2d2d7] bg-white text-[#1d1d1f] hover:bg-[#f5f5f7]`;

export function ClientMilestoneSection({ milestoneId }: { milestoneId: number }) {
  const { token, project, setProject } = useClientProject();
  const [pins, setPins] = useState<DraftPin[]>([]);
  const [note, setNote] = useState("");
  const [pickedFileId, setPickedFileId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const selectedMilestone = project.milestones.find((m) => m.id === milestoneId);
  if (!selectedMilestone) return null;

  const isConcept =
    project.milestones.length > 1 && project.milestones[0].id === selectedMilestone.id;
  const hasOpenRound = selectedMilestone.revision_rounds.some((r) => r.status !== "done");
  const canReview = selectedMilestone.status === "submitted" && !hasOpenRound;

  async function act(path: string, body: unknown, notice: string) {
    setBusy(true);
    setMessage(null);
    const result = await postClientAction(token, path, body);
    setBusy(false);
    if (result.kind === "ok") {
      setProject(result.data);
      setPins([]);
      setNote("");
      setMessage(notice);
    } else {
      if (result.project) setProject(result.project);
      setMessage(result.message);
    }
  }

  async function download(fileId: number) {
    setBusy(true);
    setMessage(null);
    const result = await postClientAction<{ url: string }>(token, `/files/${fileId}/download`, {});
    setBusy(false);
    if (result.kind === "ok") return window.location.assign(result.data.url);
    if (result.project) setProject(result.project);
    setMessage(result.message);
  }

  function addPin(fileId: number, e: MouseEvent<HTMLButtonElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    setPins((prev) => [
      ...prev,
      {
        file_id: fileId,
        x: clamp((e.clientX - rect.left) / rect.width),
        y: clamp((e.clientY - rect.top) / rect.height),
        comment: "",
      },
    ]);
  }

  const roundPins = selectedMilestone.revision_rounds
    .filter((r) => r.status !== "done")
    .flatMap((r) => r.items)
    .filter((i) => i.file_id !== null && i.x !== null && i.y !== null);

  const summary = summarizeProjectBilling(project);
  const lowRevisionLabel = resolveLowRevisionBadge(project, summary.allFinalApprovedAndPaid);

  return (
    <section className="overflow-hidden rounded-2xl border border-[#e5e5ea] bg-white">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e5e5ea] bg-[#fbfbfd] px-6 py-5">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold text-balance text-[#1d1d1f]">
              Milestone: {selectedMilestone.title} ({selectedMilestone.percent}%)
            </h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                selectedMilestone.status === "approved"
                  ? "bg-verified-green-bg text-verified-green-text"
                  : selectedMilestone.status === "submitted"
                  ? "border border-pending-amber-border bg-pending-amber-bg text-pending-amber-text"
                  : "border border-[#d2d2d7] bg-[#f5f5f7] text-[#48484d]"
              }`}
            >
              {MILESTONE_STATUS_LABELS[selectedMilestone.status] ?? selectedMilestone.status}
            </span>
            {lowRevisionLabel && (
              <span className="rounded-full border border-pending-amber-border bg-pending-amber-bg px-2.5 py-0.5 text-xs font-medium text-pending-amber-text">
                {lowRevisionLabel}
              </span>
            )}
          </div>
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-stage-preview-accent">
            <Layers size={13} aria-hidden />
            {STAGE_ACCENTS.preview.label}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <dl className="flex divide-x divide-[#e5e5ea] rounded-xl border border-[#e5e5ea] bg-white text-center">
            <div className="px-4 py-2">
              <dt className="text-xs text-[#6e6e73]">Berkas</dt>
              <dd className="text-base font-semibold tabular-nums text-[#1d1d1f]">
                {selectedMilestone.files.length}
              </dd>
            </div>
            <div className="px-4 py-2">
              <dt className="text-xs text-[#6e6e73]">Sisa Putaran</dt>
              <dd className="text-base font-semibold tabular-nums text-stage-preview-accent">
                {project.remaining_revision_quota}/{project.contract.revision_quota}
              </dd>
            </div>
          </dl>
          {selectedMilestone.invoices.length > 0 && (
            <Link
              href={clientProjectSectionHref(token, "tagihan")}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#1d1d1f] px-4 text-sm font-medium text-[#f5f5f7] transition-colors motion-reduce:transition-none hover:bg-[#48484d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
            >
              Lihat Tagihan &amp; QRIS →
            </Link>
          )}
        </div>
      </header>
      <div className="grid gap-5 p-6">
        {selectedMilestone.files.length === 0 ? (
          <p className="text-sm text-[#6e6e73]">Belum ada file unggahan di Milestone ini.</p>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4">
            {selectedMilestone.files.map((file) => (
              <li key={file.id}>
                <figure className="overflow-hidden rounded-xl border border-[#e5e5ea] bg-white">
                  {file.preview_url && (
                    <div className="relative">
                      {canReview ? (
                        <button
                          type="button"
                          onClick={(e) => addPin(file.id, e)}
                          aria-label={`Tambah Permintaan di ${file.name}`}
                          className="block w-full cursor-crosshair"
                        >
                          <img
                            src={file.preview_url}
                            alt={file.name}
                            className="aspect-[4/3] w-full object-cover"
                          />
                        </button>
                      ) : (
                        <img
                          src={file.preview_url}
                          alt={file.name}
                          className="aspect-[4/3] w-full object-cover"
                        />
                      )}
                      {[...roundPins, ...pins]
                        .map((pin, i) => ({ pin, n: i + 1 }))
                        .filter(({ pin }) => pin.file_id === file.id)
                        .map(({ pin, n }) => (
                          <span
                            key={n}
                            aria-hidden
                            style={{ left: `${(pin.x ?? 0) * 100}%`, top: `${(pin.y ?? 0) * 100}%` }}
                            className="pointer-events-none absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-stage-preview-accent text-[11px] font-semibold text-white ring-2 ring-white"
                          >
                            {n}
                          </span>
                        ))}
                    </div>
                  )}
                  <figcaption className="flex items-center justify-between gap-2 border-t border-[#e5e5ea] px-3 py-2.5 text-xs">
                    <span className="truncate font-medium text-[#1d1d1f]">{file.name}</span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[#6e6e73]">
                      <Lock size={12} aria-hidden />
                      {file.locked ? "Terkunci" : "Terbuka"}
                    </span>
                  </figcaption>
                  {((canReview && isConcept && file.kind === "image") || !file.locked) && (
                    <div className="flex flex-wrap gap-2 border-t border-[#e5e5ea] px-3 py-2.5">
                      {canReview && isConcept && file.kind === "image" && (
                        <button
                          type="button"
                          aria-pressed={pickedFileId === file.id}
                          onClick={() => setPickedFileId(file.id)}
                          className={pickedFileId === file.id ? PRIMARY : SECONDARY}
                        >
                          {pickedFileId === file.id ? "Terpilih" : "Pilih"}
                        </button>
                      )}
                      {!file.locked && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => download(file.id)}
                          className={PRIMARY}
                        >
                          Unduh file asli
                        </button>
                      )}
                    </div>
                  )}
                </figure>
              </li>
            ))}
          </ul>
        )}

        {canReview && (
          <div className="space-y-3 border-t border-[#e5e5ea] pt-5">
            <h2 className="text-sm font-semibold text-[#1d1d1f]">Tinjau Milestone</h2>
            <p className="text-xs text-[#6e6e73]">
              Klik gambar untuk menaruh Permintaan, atau tulis catatan umum. Sisa Putaran:{" "}
              {project.remaining_revision_quota}.
            </p>
            {pins.length > 0 && (
              <ol className="space-y-2">
                {pins.map((pin, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <span className="w-6 shrink-0 text-center text-xs font-semibold tabular-nums">
                      {roundPins.length + i + 1}
                    </span>
                    <input
                      aria-label={`Komentar pin ${roundPins.length + i + 1}`}
                      placeholder="Apa yang perlu diubah di titik ini?"
                      value={pin.comment}
                      onChange={(e) =>
                        setPins((prev) =>
                          prev.map((p, j) => (j === i ? { ...p, comment: e.target.value } : p)),
                        )
                      }
                      className="min-h-9 min-w-0 flex-1 rounded-lg border border-[#d2d2d7] px-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setPins((prev) => prev.filter((_, j) => j !== i))}
                      className={SECONDARY}
                    >
                      Hapus
                    </button>
                  </li>
                ))}
              </ol>
            )}
            <textarea
              aria-label="Catatan umum (opsional)"
              placeholder="Catatan umum (opsional)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              className="w-full rounded-lg border border-[#d2d2d7] px-2 py-1.5 text-xs"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy || (pins.length === 0 && !note.trim()) || pins.some((p) => !p.comment.trim())}
                onClick={() =>
                  act(
                    `/milestones/${selectedMilestone.id}/revision-rounds`,
                    { pins, note: note.trim() || null },
                    "Paket Revisi terkirim. Freelancer akan mengonfirmasi labelnya.",
                  )
                }
                className={SECONDARY}
              >
                Kirim Paket Revisi
              </button>
              <button
                type="button"
                disabled={busy || (isConcept && pickedFileId === null)}
                onClick={() =>
                  act(
                    `/milestones/${selectedMilestone.id}/approve`,
                    isConcept ? { selected_file_id: pickedFileId } : {},
                    "Milestone disetujui. Tagihan sudah terbit.",
                  )
                }
                className={PRIMARY}
              >
                {isConcept ? "Setujui konsep terpilih" : "Setujui Milestone"}
              </button>
            </div>
          </div>
        )}

        {message && (
          <p role="status" className="text-sm text-[#48484d]">
            {message}
          </p>
        )}

        {selectedMilestone.revision_rounds.length > 0 && (
          <div className="space-y-3 border-t border-[#e5e5ea] pt-5">
            <h2 className="text-sm font-semibold text-[#1d1d1f]">
              Paket Revisi &amp; Permintaan
            </h2>
            <ul className="space-y-3">
              {selectedMilestone.revision_rounds.map((round, roundIdx) => {
                const pending = isRevisionRoundPending(round);
                const statusLabel = formatRevisionRoundStatusLabel(round);
                return (
                  <li
                    key={round.id}
                    className="space-y-2 rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#1d1d1f]">
                        Paket Revisi #{roundIdx + 1} · {round.items.length} Permintaan
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          pending
                            ? "border border-pending-amber-border bg-pending-amber-bg text-pending-amber-text"
                            : round.status === "done"
                            ? "bg-verified-green-bg text-verified-green-text"
                            : "border border-[#d2d2d7] bg-white text-[#48484d]"
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </div>
                    {round.items.length > 0 && (
                      <ul className="space-y-1.5 text-xs text-[#48484d]">
                        {round.items.map((item) => {
                          const itemPending = isRevisionItemPending(item.status);
                          return (
                            <li
                              key={item.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5"
                            >
                              <span className="min-w-0 flex-1 text-[#1d1d1f]">{item.comment}</span>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                  itemPending
                                    ? "border border-pending-amber-border bg-pending-amber-bg text-pending-amber-text"
                                    : item.status === "approved"
                                    ? "bg-verified-green-bg text-verified-green-text"
                                    : "bg-[#f5f5f7] text-[#48484d]"
                                }`}
                              >
                                {itemPending
                                  ? "Menunggu jawaban"
                                  : item.final_label === "out_of_scope"
                                  ? "Di luar scope"
                                  : "Dalam scope"}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {round.status === "awaiting_client" && (
                      <RespondForm
                        round={round}
                        busy={busy}
                        onSubmit={(body) =>
                          act(
                            `/revision-rounds/${round.id}/respond`,
                            body,
                            "Jawaban terkirim ke Freelancer.",
                          )
                        }
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

type Decision = "approved" | "rejected";

function RespondForm({
  round,
  busy,
  onSubmit,
}: {
  round: ClientRevisionRoundView;
  busy: boolean;
  onSubmit: (body: {
    items: Array<{ id: number; decision: Decision }>;
    extra_round?: Decision;
  }) => void;
}) {
  const asked = round.items.filter(
    (i) => i.final_label === "out_of_scope" && i.status === "pending",
  );
  const askExtra = round.extra_round_status === "pending";
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const keys = [...asked.map((i) => String(i.id)), ...(askExtra ? ["extra"] : [])];

  function choice(key: string, label: string, amount: number | null) {
    return (
      <fieldset key={key} className="flex flex-wrap items-center gap-3 rounded-lg bg-white px-2.5 py-2 text-xs">
        <legend className="sr-only">{label}</legend>
        <span className="min-w-0 flex-1 text-[#1d1d1f]">
          {label}
          {amount !== null && (
            <span className="ml-1 font-semibold tabular-nums">{formatRupiah(amount)}</span>
          )}
        </span>
        {(["approved", "rejected"] as const).map((d) => (
          <label key={d} className="inline-flex min-h-9 items-center gap-1.5">
            <input
              type="radio"
              name={`respond-${round.id}-${key}`}
              checked={decisions[key] === d}
              onChange={() => setDecisions((prev) => ({ ...prev, [key]: d }))}
            />
            {d === "approved" ? "Setuju" : "Tolak"}
          </label>
        ))}
      </fieldset>
    );
  }

  return (
    <form
      className="space-y-2 border-t border-[#e5e5ea] pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          items: asked.map((i) => ({ id: i.id, decision: decisions[String(i.id)] })),
          ...(askExtra ? { extra_round: decisions.extra } : {}),
        });
      }}
    >
      <p className="text-xs text-[#48484d]">
        Yang disetujui menjadi Addendum dengan Tagihan baru di Milestone ini.
      </p>
      {asked.map((i) => choice(String(i.id), `Di luar scope: ${i.comment}`, i.final_price))}
      {askExtra && choice("extra", "Biaya Putaran tambahan", round.extra_round_price)}
      <button
        type="submit"
        disabled={busy || keys.some((k) => !decisions[k])}
        className={PRIMARY}
      >
        Kirim jawaban
      </button>
    </form>
  );
}
