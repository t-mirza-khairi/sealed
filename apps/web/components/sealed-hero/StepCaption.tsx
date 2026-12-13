"use client";

import { useState } from "react";
import { useMotionValueEvent } from "motion/react";
import { STEPS, stepAt } from "./timeline";
import { useProgress } from "./useStageProgress";

/** Indeks tahap aktif; state React hanya berubah saat melewati ambang, bukan per frame. */
export function useActiveStep() {
  const p = useProgress();
  const [step, setStep] = useState(() => stepAt(p.get()));
  useMotionValueEvent(p, "change", (v) => setStep(stepAt(v)));
  return step;
}

export default function StepCaption({ step, className = "" }: { step: number; className?: string }) {
  return (
    // Kolom nomor 5ch diukur di font caption, jadi catatan text-xs tetap sejajar dengan teks caption.
    <div
      aria-live="polite"
      className={`absolute left-4 right-4 top-14 z-10 grid grid-cols-[5ch_1fr] gap-x-1.5 text-sm text-[var(--hero-ink)] md:left-8 md:right-auto md:top-[4.5rem] md:max-w-sm ${className}`}
    >
      {/* Kolom berlebar tetap: "9/11" → "10/11" tidak tercatat sebagai layout shift. */}
      <span className="tabular-nums text-[var(--hero-ink-muted)]">{`${step + 1}/${STEPS.length}`}</span>
      <p>{STEPS[step].caption}</p>
      {/* Dua baris dipesan tetap agar catatan panjang/pendek tidak menggeser rail di bawahnya. */}
      <p className="col-start-2 mt-1 line-clamp-2 min-h-[2lh] text-balance text-xs text-[var(--hero-ink-muted)]">
        {STEPS[step].note}
      </p>
    </div>
  );
}
