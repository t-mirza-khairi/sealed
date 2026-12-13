"use client";

import { useState } from "react";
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

const BUTTON =
  "inline-flex min-h-9 items-center rounded-lg px-3 text-xs font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] disabled:cursor-not-allowed disabled:opacity-50";
const PRIMARY = `${BUTTON} bg-[#1d1d1f] text-[#f5f5f7] hover:bg-[#48484d]`;
const SECONDARY = `${BUTTON} border border-[#d2d2d7] bg-white text-[#1d1d1f] hover:bg-[#f5f5f7]`;

type Apply = (result: ContractMutationResult, notice: string) => void;

/** Aksi Freelancer per Milestone: Kirim milestone dan konfirmasi saran Penjaga Scope. */
export function MilestoneActions({
  projectId,
  milestone,
  contractApproved,
  onResult,
}: {
  projectId: number;
  milestone: MilestoneView;
  contractApproved: boolean;
  onResult: Apply;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const openRounds = (milestone.revision_rounds ?? []).filter((r) => r.status !== "done");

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

  return (
    <div className="mt-2.5 space-y-2.5">
      {milestone.files.length > 0 && (
        <ul className="space-y-0.5 text-xs text-[#6e6e73]">
          {milestone.files.map((f) => (
            <li key={f.id} className="truncate">
              {f.name}
            </li>
          ))}
        </ul>
      )}
      {contractApproved && milestone.status === "in_progress" && (
        <label className={`${SECONDARY} cursor-pointer has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50`}>
          {busy ? "Mengunggah…" : "Unggah hasil"}
          <input
            type="file"
            multiple
            accept=".png,.jpg,.jpeg,.svg,.pdf,.zip"
            disabled={busy}
            className="sr-only"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (files.length === 0) return;
              run(async () => {
                let result!: ContractMutationResult;
                for (const file of files) {
                  result = await uploadMilestoneFileAndReload(projectId, milestone.id, file);
                  if (result.kind !== "ok") break;
                }
                return result;
              }, "File terunggah.");
            }}
          />
        </label>
      )}
      {contractApproved && milestone.status === "in_progress" && (
        <button
          type="button"
          disabled={busy}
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
