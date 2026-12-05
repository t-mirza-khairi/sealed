"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import styles from "./hero.module.css";
import { cameraPerspectiveOrigin, cameraTransform } from "./pose";
import { usePose } from "./useStageProgress";

// Adegan di unit dunia 300×300 px (ukuran prototipe); skalanya mengikuti viewport lewat .stage di CSS.
export default function Scene({ children }: { children: ReactNode }) {
  const camera = usePose((s) => cameraTransform(s.camera));
  const perspectiveOrigin = usePose((s) => cameraPerspectiveOrigin(s.camera));
  return (
    // Seluruh adegan visual; pembaca layar mendapat deskripsi sr-only alur di SealedHero, bukan teks kartu yang tumpang tindih.
    <div aria-hidden className={`absolute inset-0 flex items-center justify-center ${styles.desk}`}>
      <div aria-hidden className={`pointer-events-none absolute inset-0 ${styles.keyLight}`} />
      <div aria-hidden className={`pointer-events-none absolute inset-0 ${styles.vignette}`} />
      <motion.div
        className={`size-[300px] [perspective:1100px] ${styles.stage}`}
        style={{ perspectiveOrigin }}
      >
        <motion.div className="relative size-full [transform-style:preserve-3d]" style={{ transform: camera }}>
          {children}
        </motion.div>
      </motion.div>
    </div>
  );
}
