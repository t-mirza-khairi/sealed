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

export default function StepCaption({ step }: { step: number }) {
  return (
    <p aria-live="polite" className="absolute left-4 right-4 top-4 z-10 text-sm text-[var(--hero-ink)] md:left-8 md:right-auto md:top-6">
      {/* Satu node teks berlebar tetap: "9/11" → "10/11" tidak tercatat sebagai layout shift. */}
      <span className="mr-1.5 inline-block w-[5ch] tabular-nums text-[var(--hero-ink-muted)]">
        {`${step + 1}/${STEPS.length}`}
      </span>
      {STEPS[step].caption}
    </p>
  );
}
