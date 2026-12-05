"use client";

import { createContext, useContext } from "react";
import type { MotionValue } from "motion/react";

// Progress p yang sudah dihaluskan spring, dibagikan ke komponen HTML hero tanpa prop drilling.
export const ProgressContext = createContext<MotionValue<number> | null>(null);

export function useProgress() {
  const p = useContext(ProgressContext);
  if (!p) throw new Error("useProgress harus dipakai di dalam <SealedHero>");
  return p;
}
