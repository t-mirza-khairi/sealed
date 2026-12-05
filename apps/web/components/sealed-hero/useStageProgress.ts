"use client";

import { createContext, useContext } from "react";
import { useTransform, type MotionValue } from "motion/react";

// Progress p yang sudah dihaluskan spring, dibagikan ke semua kartu tanpa prop drilling.
export const ProgressContext = createContext<MotionValue<number> | null>(null);

export function useProgress() {
  const p = useContext(ProgressContext);
  if (!p) throw new Error("useProgress harus dipakai di dalam <SealedHero>");
  return p;
}

/** Turunkan satu nilai gaya dari p; tidak ada state React per frame. */
export function useStage<T>(fn: (p: number) => T) {
  return useTransform(useProgress(), fn);
}
