"use client";

import { motion, type MotionStyle } from "motion/react";
import type { ReactNode } from "react";

type Box = { left: number; top: number; width: number; height: number };

// Kartu kertas di unit dunia adegan (px prototipe). Tahap 1: kartu polos.
export default function PaperSurface({
  box,
  style,
  className = "",
  children,
}: {
  box: Box;
  style?: MotionStyle;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <motion.div
      className={`absolute rounded-xl border border-stone-300 bg-white text-stone-900 [transform-style:preserve-3d] ${className}`}
      style={{ ...box, ...style }}
    >
      {children}
    </motion.div>
  );
}
