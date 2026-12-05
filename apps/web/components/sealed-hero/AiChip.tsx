"use client";

import { motion } from "motion/react";
import { Check, Sparkles } from "lucide-react";
import { RANGES as R, at, lerp } from "./timeline";
import { useStage } from "./useStageProgress";

const chip = "absolute left-[62%] top-[30%] -mt-[46px] ml-3.5 flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs";

// Saran label dari AI lalu label final yang dikonfirmasi Freelancer.
export default function AiChip() {
  const aTransform = useStage((p) => {
    const a = at(p, R.aiChip.in);
    return `translateZ(${lerp(70, 30, a)}px) scale(${lerp(0.6, 1, a)})`;
  });
  const aOpacity = useStage((p) => at(p, R.aiChip.in) * (1 - at(p, R.confirmedChip.in)));
  const bTransform = useStage((p) => `translateZ(30px) scale(${lerp(1.15, 1, at(p, R.confirmedChip.in))})`);
  const bOpacity = useStage((p) => at(p, R.confirmedChip.in) * (1 - at(p, R.confirmedChip.out)));
  return (
    <>
      <motion.p className={`${chip} border border-dashed border-[#7F77DD] bg-white text-[#534AB7]`} style={{ transform: aTransform, opacity: aOpacity }}>
        <Sparkles aria-hidden size={14} /> Saran AI: di luar scope?
      </motion.p>
      <motion.p className={`${chip} border border-[#AFA9EC] bg-[#EEEDFE] text-[#3C3489]`} style={{ transform: bTransform, opacity: bOpacity }}>
        <Check aria-hidden size={14} /> Di luar scope
      </motion.p>
    </>
  );
}
