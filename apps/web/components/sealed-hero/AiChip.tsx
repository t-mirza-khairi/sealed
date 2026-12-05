"use client";

import { motion } from "motion/react";
import { Check, Sparkles } from "lucide-react";
import { toTransform } from "./pose";
import { usePose } from "./useStageProgress";

const chip = "absolute left-[62%] top-[30%] -mt-[46px] ml-3.5 flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs";

// Saran label dari AI lalu label final yang dikonfirmasi Freelancer.
export default function AiChip() {
  const aTransform = usePose((s) => toTransform(s.aiChip));
  const aOpacity = usePose((s) => s.aiChip.opacity);
  const bTransform = usePose((s) => toTransform(s.confirmedChip));
  const bOpacity = usePose((s) => s.confirmedChip.opacity);
  return (
    <>
      <motion.p
        className={`${chip} border border-dashed border-[var(--hero-ai-border)] bg-[var(--hero-ai-bg)] text-[var(--hero-ai-ink)]`}
        style={{ transform: aTransform, opacity: aOpacity }}
      >
        <Sparkles aria-hidden size={14} /> Saran AI: di luar scope?
      </motion.p>
      <motion.p
        className={`${chip} border border-[var(--hero-ai-confirmed-border)] bg-[var(--hero-ai-confirmed-bg)] text-[var(--hero-ai-confirmed-ink)]`}
        style={{ transform: bTransform, opacity: bOpacity }}
      >
        <Check aria-hidden size={14} /> Di luar scope
      </motion.p>
    </>
  );
}
