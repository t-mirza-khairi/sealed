"use client";

import { motion } from "motion/react";
import { useLenis } from "lenis/react";
import type { RefObject } from "react";
import { STEPS } from "./timeline";
import { useProgress } from "./useStageProgress";

export default function ProgressRail({ step, sectionRef }: { step: number; sectionRef: RefObject<HTMLElement | null> }) {
  const p = useProgress();
  const lenis = useLenis();

  function goTo(captionAt: number, restAt: number) {
    const section = sectionRef.current;
    if (!section) return;
    // Dengan gerak: mendarat saat gerak tahap selesai, bukan saat mulai. Reduced-motion: pose tahap sudah utuh sejak captionAt.
    // +2px agar p pasti melewati ambang caption setelah pembulatan scroll.
    const at = lenis ? restAt : captionAt;
    const top = section.offsetTop + at * (section.offsetHeight - window.innerHeight) + 2;
    if (lenis) lenis.scrollTo(top);
    else window.scrollTo({ top }); // tanpa Lenis berarti reduced-motion: lompat langsung, tanpa smooth scroll
  }

  return (
    <div className="absolute left-4 right-4 top-[7.75rem] z-10 flex flex-col-reverse gap-1.5 md:bottom-6 md:left-auto md:right-6 md:top-20 md:flex-row md:items-center md:gap-3">
      <nav aria-label="Tahap cerita">
        <ol className="flex justify-between md:flex-col md:justify-start md:gap-1">
          {STEPS.map((s, i) => (
            <li key={s.captionAt}>
              <button
                type="button"
                onClick={() => goTo(s.captionAt, s.restAt)}
                aria-label={`Tahap ${i + 1}: ${s.caption}`}
                aria-current={i === step ? "step" : undefined}
                className="group relative flex size-6 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-[var(--hero-ink)]"
              >
                {/* Label visual; nama aksesibelnya sudah di aria-label. Desktop saja: di mobile rail horizontal di atas caption. */}
                <span
                  aria-hidden
                  className="pointer-events-none absolute right-full mr-2 hidden whitespace-nowrap rounded-md bg-[var(--hero-ink)] px-2 py-1 text-xs text-[var(--hero-chrome-on-ink,var(--hero-desk-base))] opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 md:block"
                >
                  {s.caption}
                </span>
                <span
                  className={`block size-2 rounded-full transition-[background-color,scale] duration-200 ${
                    // Aktif juga lebih besar, agar titik yang di-hover tidak terbaca sebagai tahap aktif.
                    i === step ? "scale-150 bg-[var(--hero-rail-active)]" : "bg-[var(--hero-rail-dot)] group-hover:bg-[var(--hero-ink)]"
                  }`}
                />
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <div aria-hidden className="relative h-[3px] w-full overflow-hidden rounded-full bg-[var(--hero-rail-track)] md:hidden">
        <motion.div className="absolute inset-0 origin-left rounded-full bg-[var(--hero-rail-active)]" style={{ scaleX: p }} />
      </div>
      <div aria-hidden className="relative hidden h-full w-[3px] overflow-hidden rounded-full bg-[var(--hero-rail-track)] md:block">
        <motion.div className="absolute inset-0 origin-top rounded-full bg-[var(--hero-rail-active)]" style={{ scaleY: p }} />
      </div>
    </div>
  );
}
