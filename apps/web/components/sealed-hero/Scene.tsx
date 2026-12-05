"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { RANGES as R, at, lerp } from "./timeline";
import { useStage } from "./useStageProgress";

// Adegan di unit dunia 300×300 px (ukuran prototipe); satu scale responsif dari CSS, tanpa JS.
export default function Scene({ children }: { children: ReactNode }) {
  const camera = useStage(
    (p) => `rotateX(${lerp(18, 6, p)}deg) rotateY(${lerp(-26, -6, p)}deg) translateY(${lerp(0, -40, at(p, R.camera.lift))}px)`,
  );
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-stone-100">
      <div className="size-[300px] scale-75 [perspective:1100px] md:scale-100 lg:[@media(min-height:760px)]:scale-[1.35]">
        <motion.div className="relative size-full [transform-style:preserve-3d]" style={{ transform: camera }}>
          {children}
        </motion.div>
      </div>
    </div>
  );
}
