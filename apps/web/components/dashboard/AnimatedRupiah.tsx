"use client";

import { useEffect, useState } from "react";
import { computeCountUpValue } from "./dashboardChartsModel";
import { formatRupiah } from "./dashboardModel";

type AnimatedRupiahProps = {
  value: number;
  durationMs?: number;
  delayMs?: number;
};

/**
 * Menampilkan nominal Rupiah dengan animasi hitung naik dari 0 sampai nilai akhir.
 * Menghormati `prefers-reduced-motion: reduce` dan aman dari mismatch hidrasi SSR.
 */
export function AnimatedRupiah({
  value,
  durationMs = 1100,
  delayMs = 420,
}: AnimatedRupiahProps) {
  const target = Math.max(0, Math.round(Number.isFinite(value) ? value : 0));
  const [displayed, setDisplayed] = useState<number>(target);

  useEffect(() => {
    if (target <= 0) {
      setDisplayed(0);
      return;
    }

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion || durationMs <= 0) {
      setDisplayed(target);
      return;
    }

    let frameId = 0;
    let startTime: number | null = null;
    setDisplayed(0);

    const timerId = window.setTimeout(() => {
      const tick = (now: number) => {
        if (startTime === null) {
          startTime = now;
        }
        const progress = Math.min(1, (now - startTime) / durationMs);
        setDisplayed(computeCountUpValue(target, progress));
        if (progress < 1) {
          frameId = window.requestAnimationFrame(tick);
        }
      };
      frameId = window.requestAnimationFrame(tick);
    }, Math.max(0, delayMs));

    return () => {
      window.clearTimeout(timerId);
      if (frameId) {
        window.cancelAnimationFrame(frameId);
      }
    };
  }, [target, durationMs, delayMs]);

  return <span aria-label={formatRupiah(target)}>{formatRupiah(displayed)}</span>;
}
