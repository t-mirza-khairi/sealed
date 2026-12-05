"use client";

import { motion } from "motion/react";
import { RANGES as R, at, clamp01, lerp } from "./timeline";
import { useStage } from "./useStageProgress";

// Pin satu Permintaan Klien di preview. Tahap 1: tetes ungu datar seperti prototipe.
export default function RevisionPin() {
  const transform = useStage((p) => `translateZ(${lerp(260, 6, at(p, R.pin.drop))}px) rotate(-45deg)`);
  const opacity = useStage((p) => Math.min(clamp01(at(p, R.pin.drop) * 4), 1 - at(p, R.pin.out)));
  return (
    <motion.div
      aria-hidden
      className="absolute left-[62%] top-[30%] -m-[11px] size-[22px] rounded-[50%_50%_50%_0] bg-[#534AB7]"
      style={{ transform, opacity }}
    />
  );
}
