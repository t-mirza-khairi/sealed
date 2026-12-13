"use client";

import { useState } from "react";
import { useDemo } from "./demoApi";

const CONCEPTS = ["concept-1.png", "concept-2.png", "concept-3.png"];

/** "Pakai gambar contoh": unggah gambar dari /public/demo lewat endpoint upload Milestone biasa. Hanya di Salinan Demo. */
export function SampleImageButton({
  projectId,
  milestoneId,
  isFinal,
  onUploaded,
}: {
  projectId: number;
  milestoneId: number;
  isFinal: boolean;
  onUploaded?: () => Promise<void> | void;
}) {
  const demo = useDemo();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  if (!demo) return null;

  async function upload() {
    setBusy(true);
    setMessage(null);
    try {
      for (const name of isFinal ? ["final.png"] : CONCEPTS) {
        const image = await fetch(`/demo/${name}`).then((r) => r.blob());
        const res = await fetch(
          `/api/projects/${projectId}/milestones/${milestoneId}/files?name=${encodeURIComponent(name)}`,
          { method: "POST", credentials: "include", body: image },
        );
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          throw new Error(data?.message ?? "Gambar contoh gagal diunggah.");
        }
      }
      await onUploaded?.();
      setMessage("Gambar contoh terunggah.");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={upload}
        disabled={busy}
        aria-busy={busy}
        className="inline-flex min-h-9 items-center rounded-lg border border-[#d2d2d7] bg-white px-3 text-xs font-medium text-[#1d1d1f] transition-colors motion-reduce:transition-none hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
      >
        {busy ? "Mengunggah…" : "Pakai gambar contoh"}
      </button>
      {message && (
        <p role="status" className="text-xs text-[#6e6e73]">
          {message}
        </p>
      )}
    </div>
  );
}
