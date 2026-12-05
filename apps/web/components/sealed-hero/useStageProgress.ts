"use client";

import { createContext, useContext } from "react";
import { useTransform, type MotionValue } from "motion/react";
import type { ScenePose } from "./pose";

// Progress p yang sudah dihaluskan spring, dibagikan ke semua komponen tanpa prop drilling.
export const ProgressContext = createContext<MotionValue<number> | null>(null);
export const PoseContext = createContext<MotionValue<ScenePose> | null>(null);

export function useProgress() {
  const p = useContext(ProgressContext);
  if (!p) throw new Error("useProgress harus dipakai di dalam <SealedHero>");
  return p;
}

/** Turunkan satu nilai gaya dari ScenePose; tidak ada state React per frame. */
export function usePose<T>(select: (pose: ScenePose) => T) {
  const pose = useContext(PoseContext);
  if (!pose) throw new Error("usePose harus dipakai di dalam <SealedHero>");
  return useTransform(pose, select);
}
