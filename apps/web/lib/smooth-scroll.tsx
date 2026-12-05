"use client";

import { ReactLenis } from "lenis/react";
import { useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import "lenis/dist/lenis.css";

// Lenis hanya untuk halaman landing; dimatikan saat prefers-reduced-motion.
export default function SmoothScroll({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  if (reduce) return children;
  return <ReactLenis root>{children}</ReactLenis>;
}
