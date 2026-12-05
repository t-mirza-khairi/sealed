"use client";

import { motion } from "motion/react";
import { Lock } from "lucide-react";
import { RANGES as R, at, lerp } from "./timeline";
import { useStage } from "./useStageProgress";

// Tahap 1: dua belahan lingkaran seperti prototipe; fragmen lilin menyusul di tahap 3.
export default function WaxSeal() {
  const half = (dir: -1 | 1) => (p: number) => {
    const o = at(p, R.seal.open);
    return `translateX(${lerp(0, 70 * dir, o)}px) rotateY(${lerp(0, 70 * dir, o)}deg) rotateZ(${lerp(0, 20 * dir, o)}deg)`;
  };
  const left = useStage(half(-1));
  const right = useStage(half(1));
  const opacity = useStage((p) => 1 - at(p, R.seal.open));
  const lock = useStage((p) => 1 - at(p, R.seal.lockOut));
  return (
    <div aria-hidden className="absolute left-1/2 top-[44%] -ml-[37px] -mt-[37px] size-[74px] [transform-style:preserve-3d] [transform:translateZ(40px)]">
      <motion.div className="absolute left-0 top-0 h-[74px] w-[37px] rounded-l-full bg-[#D85A30]" style={{ transform: left, opacity }} />
      <motion.div className="absolute right-0 top-0 h-[74px] w-[37px] rounded-r-full bg-[#D85A30]" style={{ transform: right, opacity }} />
      <motion.div className="absolute inset-0 flex items-center justify-center text-[#FAECE7]" style={{ opacity: lock }}>
        <Lock size={30} />
      </motion.div>
    </div>
  );
}
