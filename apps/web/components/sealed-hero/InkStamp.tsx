"use client";

import { motion, type MotionValue } from "motion/react";
import type { ReactNode } from "react";

// Stempel reusable ("Terkunci", "Lunas"). Tahap 1: kotak garis hijau polos.
export default function InkStamp({
  children,
  transform,
  opacity,
  className = "",
}: {
  children: ReactNode;
  transform: MotionValue<string>;
  opacity: MotionValue<number>;
  className?: string;
}) {
  return (
    <motion.div
      className={`absolute flex items-center gap-1 whitespace-nowrap rounded-lg border-2 border-[#3B6D11] bg-white font-medium text-[#3B6D11] ${className}`}
      style={{ transform, opacity }}
    >
      {children}
    </motion.div>
  );
}
