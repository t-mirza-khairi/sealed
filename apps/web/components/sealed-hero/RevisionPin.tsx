"use client";

import { motion } from "motion/react";
import { toTransform } from "./pose";
import { usePose } from "./useStageProgress";

// Pin satu Permintaan Klien di preview. Tahap 1: tetes ungu datar seperti prototipe.
export default function RevisionPin() {
  const transform = usePose((s) => toTransform(s.pin));
  const opacity = usePose((s) => s.pin.opacity);
  return (
    <motion.div
      aria-hidden
      className="absolute left-[62%] top-[30%] -m-[11px] size-[22px] rounded-[50%_50%_50%_0] bg-[#534AB7]"
      style={{ transform, opacity }}
    />
  );
}
