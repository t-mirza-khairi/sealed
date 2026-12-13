"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import type {
  FreelancerRevisionRoundView,
  MilestoneView,
} from "../dashboard/types";
import {
  confirmRevisionRoundAndReload,
  fetchProject,
  submitMilestoneAndReload,
  uploadMilestoneFileAndReload,
  type ConfirmedRevisionItem,
  type ContractMutationResult,
} from "./contractApi";
import {
  milestoneUploadAccept,
  validateMilestoneUploadFile,
} from "./contractModel";

const BUTTON =
  "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] disabled:cursor-not-allowed disabled:opacity-50";
const PRIMARY = `${BUTTON} bg-[#1d1d1f] text-[#f5f5f7] hover:bg-[#48484d]`;
const SECONDARY = `${BUTTON} border border-[#d2d2d7] bg-white text-[#1d1d1f] hover:bg-[#f5f5f7]`;

type Apply = (result: ContractMutationResult, notice: string) => void;

function fileExtensionLabel(name: string): string {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return "FILE";
  return name.slice(dot + 1, dot + 5).toUpperCase();
}

/** Aksi Freelancer per Milestone: unggah hasil, tampilkan file terunggah, Kirim milestone, dan konfirmasi Penjaga Scope. */
export function MilestoneActions({
  projectId,
  milestone,
  contractApproved,
  isFinal,
  onResult,
}: {
  projectId: number;
  milestone: MilestoneView;
  contractApproved: boolean;
  isFinal: boolean;
  onResult: Apply;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const openRounds = (milestone.revision_rounds ?? []).filter((r) => r.status !== "done");
  const canUploadOrSubmit = contractApproved && milestone.status === "in_progress";

  async function run(action: () => Promise<ContractMutationResult>, notice: string) {
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      // Banner Shell ada di atas halaman; ulangi pesannya di dekat tombol supaya terlihat.
      if (result.kind === "conflict" || result.kind === "error") setError(result.message);
      onResult(result, notice);
    } finally {
      setBusy(false);
    }
  }

  async function handleFilesSelected(files: File[]) {
    if (files.length === 0 || busy || uploading) return;
    setUploading(true);
    setError(null);
    let lastSuccess: ContractMutationResult | null = null;
    let uploadedCount = 0;
    const errors: string[] = [];

    try {
      for (const file of files) {
        const problem = validateMilestoneUploadFile(file, isFinal);
        if (problem) {
          errors.push(`${file.name}: ${problem}`);
          continue;
        }
        const res = await uploadMilestoneFileAndReload(projectId, milestone.id, file);
        if (res.kind === "ok") {
          lastSuccess = res;
          uploadedCount += 1;
        } else if (res.kind === "unauthenticated" || res.kind === "not_found") {
          onResult(res, "");
          return;
        } else {
          if (res.kind === "conflict" && res.project) {
            lastSuccess = { kind: "ok", project: res.project };
          }
          errors.push(`${file.name}: ${res.message}`);
        }
      }

      if (lastSuccess) {
        const notice =
          uploadedCount > 1
            ? `${uploadedCount} file hasil Milestone terunggah.`
            : "File hasil Milestone terunggah.";
        onResult(lastSuccess, errors.length === 0 ? notice : "");
      }
      if (errors.length > 0) {
        setError(errors[0]);
      }
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="mt-2.5 space-y-2.5">
      {milestone.files.length > 0 && (
        <ul className="space-y-1.5" aria-label={`File hasil ${milestone.title}`}>
          {milestone.files.map((file) => {
            const isSelected = milestone.selected_file_id === file.id;
            return (
              <li
                key={file.id}
                className="flex items-center gap-2.5 rounded-lg border border-[#e5e5ea] bg-[#fbfbfd] p-1.5"
              >
                {file.kind === "image" && file.preview_url ? (
                  <a
                    href={file.preview_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="size-10 shrink-0 overflow-hidden rounded-md border border-[#e5e5ea] bg-white"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- presigned URL Garage */}
                    <img
                      src={file.preview_url}
                      alt={`Pratinjau ${file.name}`}
                      className="size-full object-cover"
                    />
                  </a>
                ) : (
                  <span className="inline-flex h-7 min-w-10 shrink-0 items-center justify-center rounded-md border border-[#d2d2d7] bg-white px-1.5 font-mono text-[10px] font-bold text-[#48484d]">
                    {fileExtensionLabel(file.name)}
                  </span>
                )}
                <span className="min-w-0 flex-1 truncate text-xs font-medium text-[#1d1d1f]">
                  {file.name}
                </span>
                {isSelected && (
                  <span className="shrink-0 rounded-full bg-verified-green-bg px-2 py-0.5 text-[10px] font-semibold text-verified-green-text">
                    Dipilih Klien
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {canUploadOrSubmit && (
        <div className="space-y-1.5">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={milestoneUploadAccept(isFinal)}
            aria-label={`Pilih file hasil untuk ${milestone.title}`}
            className="sr-only"
            onChange={(e) => {
              const selected = Array.from(e.target.files ?? []);
              e.target.value = "";
              void handleFilesSelected(selected);
            }}
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy || uploading}
              aria-busy={uploading}
              className={SECONDARY}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={13} aria-hidden />
              {uploading ? "Mengunggah..." : "Unggah hasil"}
            </button>
            <button
              type="button"
              disabled={busy || uploading}
              aria-busy={busy}
              className={PRIMARY}
              onClick={() =>
                run(
                  () => submitMilestoneAndReload(projectId, milestone.id),
                  "Milestone terkirim ke Klien.",
                )
              }
            >
              Kirim milestone
            </button>
          </div>
          <p className="text-[11px] text-[#6e6e73]">
            {isFinal
              ? "PNG/JPG atau lampiran final SVG, PDF, ZIP, maks 20 MB per file."
              : "PNG atau JPG, maks 20 MB per file."}
          </p>
        </div>
      )}

      {openRounds.map((round) =>
        round.status === "awaiting_freelancer" ? (
          <ConfirmRoundForm
            key={round.id}
            round={round}
            busy={busy}
            onConfirm={(items) =>
              run(
                () => confirmRevisionRoundAndReload(projectId, round.id, items),
                "Label Permintaan terkonfirmasi.",
              )
            }
          />
        ) : (
          <div key={round.id} className="flex flex-wrap items-center gap-2 text-xs text-[#6e6e73]">
            <p role="status">
              {round.status === "awaiting_label"
                ? "Paket Revisi masuk. Penjaga Scope sedang memberi saran label."
                : "Menunggu jawaban Klien atas Paket Revisi."}
            </p>
            <button
              type="button"
              disabled={busy}
              className={SECONDARY}
              onClick={() => run(() => fetchProject(projectId), "Data proyek dimuat ulang.")}
            >
              Muat ulang
            </button>
          </div>
        ),
      )}
      {error && (
        <p role="alert" className="text-xs text-[#b91c1c]">
          {error}
        </p>
      )}
    </div>
  );
}

type Row = { label: "in_scope" | "out_of_scope"; reason: string; price: string };

function ConfirmRoundForm({
  round,
  busy,
  onConfirm,
}: {
  round: FreelancerRevisionRoundView;
  busy: boolean;
  onConfirm: (items: ConfirmedRevisionItem[]) => void;
}) {
  // Saran AI hanya mengisi nilai awal; yang terkirim ke Klien selalu pilihan Freelancer.
  const [rows, setRows] = useState<Record<number, Row>>(() =>
    Object.fromEntries(
      round.items.map((item) => [
        item.id,
        {
          label: item.ai_label ?? "in_scope",
          reason: "",
          price: item.ai_suggested_price ? String(item.ai_suggested_price) : "",
        },
      ]),
    ),
  );

  function update(id: number, patch: Partial<Row>) {
    setRows((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  }

  return (
    <form
      className="space-y-2 rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] p-3"
      onSubmit={(e) => {
        e.preventDefault();
        onConfirm(
          round.items.map((item) => {
            const row = rows[item.id];
            return {
              id: item.id,
              final_label: row.label,
              final_reason: row.reason.trim() || null,
              final_price: row.label === "out_of_scope" ? Number(row.price) : null,
            };
          }),
        );
      }}
    >
      <p className="text-xs font-semibold text-[#1d1d1f]">Penjaga Scope: konfirmasi label</p>
      {round.ai_note && <p className="text-xs text-[#6e6e73]">{round.ai_note}</p>}
      {round.items.map((item) => {
        const row = rows[item.id];
        return (
          <fieldset key={item.id} className="space-y-1.5 rounded-lg bg-white p-2.5 text-xs">
            <legend className="sr-only">Permintaan {item.comment}</legend>
            <p className="font-medium text-[#1d1d1f]">{item.comment}</p>
            {item.ai_label && (
              <p className="text-[#6e6e73]">
                Saran AI: {item.ai_label === "out_of_scope" ? "Di luar scope" : "Dalam scope"}
                {item.ai_reason ? ` · ${item.ai_reason}` : ""}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Label final"
                value={row.label}
                onChange={(e) => update(item.id, { label: e.target.value as Row["label"] })}
                className="min-h-9 rounded-lg border border-[#d2d2d7] px-2"
              >
                <option value="in_scope">Dalam scope</option>
                <option value="out_of_scope">Di luar scope</option>
              </select>
              {row.label === "out_of_scope" && (
                <input
                  type="number"
                  min={1}
                  required
                  aria-label="Harga (Rp)"
                  placeholder="Harga (Rp)"
                  value={row.price}
                  onChange={(e) => update(item.id, { price: e.target.value })}
                  className="min-h-9 w-36 rounded-lg border border-[#d2d2d7] px-2 tabular-nums"
                />
              )}
              <input
                aria-label="Alasan (opsional)"
                placeholder="Alasan (opsional)"
                value={row.reason}
                onChange={(e) => update(item.id, { reason: e.target.value })}
                className="min-h-9 min-w-0 flex-1 rounded-lg border border-[#d2d2d7] px-2"
              />
            </div>
          </fieldset>
        );
      })}
      <button type="submit" disabled={busy} aria-busy={busy} className={PRIMARY}>
        Konfirmasi dan kirim ke Klien
      </button>
    </form>
  );
}
