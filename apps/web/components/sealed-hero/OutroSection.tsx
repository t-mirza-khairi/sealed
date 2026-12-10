"use client";

import Link from "next/link";
import { useRef } from "react";
import { motion, useInView, useScroll, useTransform } from "motion/react";
import { Logo } from "../Logo";
import { ConcentricArcs } from "./ConcentricArcs";
import styles from "./hero.module.css";
import { HERO_COPY } from "./heroOverlay";
import { OUTRO_BODY_LINES, outroScrollStateAt } from "./outroMotion";

export default function OutroSection({
  reduceMotion,
  entryMaskClassName,
}: {
  reduceMotion: boolean | null;
  entryMaskClassName: string;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const isReduced = reduceMotion === true;

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start end", "end end"],
  });

  const arcsOpacity = useTransform(scrollYProgress, (v) => outroScrollStateAt(v, isReduced).arcsOpacity);
  const arcsScale = useTransform(scrollYProgress, (v) => outroScrollStateAt(v, isReduced).arcsScale);
  const arcsY = useTransform(scrollYProgress, (v) => outroScrollStateAt(v, isReduced).arcsY);
  const cardY = useTransform(scrollYProgress, (v) => outroScrollStateAt(v, isReduced).cardY);
  const cardScale = useTransform(scrollYProgress, (v) => outroScrollStateAt(v, isReduced).cardScale);
  const cardOpacity = useTransform(scrollYProgress, (v) => outroScrollStateAt(v, isReduced).cardOpacity);

  const cardInView = useInView(cardRef, { once: true, amount: 0.25 });
  const liftClass = isReduced ? "" : cardInView ? styles.outroLiftActive : styles.outroLiftPending;
  const lineClass = isReduced ? "block" : cardInView ? styles.outroLineActive : styles.outroLinePending;
  const delayStyle = (ms: number) => (isReduced ? undefined : { animationDelay: `${ms}ms` });

  return (
    <section
      ref={sectionRef}
      aria-labelledby="outro-title"
      className="relative overflow-hidden bg-[var(--hero-desk-base)] px-4 py-20 md:px-8 md:py-28"
    >
      <motion.div
        aria-hidden
        style={{ opacity: arcsOpacity, scale: arcsScale, y: arcsY }}
        className="pointer-events-none absolute inset-0 origin-center"
      >
        <ConcentricArcs align="center" className="absolute inset-0" opacity={1} />
      </motion.div>

      <div aria-hidden className={`pointer-events-none absolute inset-x-0 top-0 z-[5] h-40 ${entryMaskClassName}`} />

      <motion.div
        ref={cardRef}
        style={{ y: cardY, scale: cardScale, opacity: cardOpacity }}
        className={`relative z-10 mx-auto max-w-2xl p-8 text-center md:p-14 ${styles.elevatedCard}`}
      >
        <div className={`mx-auto mb-4 flex justify-center ${liftClass}`} style={delayStyle(0)}>
          <Logo className="text-xl text-[var(--hero-ink)]" />
        </div>

        <h2
          id="outro-title"
          className={`text-balance text-2xl font-semibold tracking-[-0.02em] text-[var(--hero-ink)] md:text-4xl ${liftClass}`}
          style={delayStyle(90)}
        >
          {HERO_COPY.outroTitle}
        </h2>

        <p className="mx-auto mt-3 max-w-[46ch] text-pretty text-sm leading-relaxed text-[var(--hero-ink-secondary)] md:text-base">
          <span className="sr-only select-none">{HERO_COPY.outroBody}</span>
          <span aria-hidden="true">
            {OUTRO_BODY_LINES.map((line, idx) => (
              <span key={line} className={styles.outroLineClip}>
                <span className={lineClass} style={delayStyle(180 + idx * 115)}>
                  {line}
                </span>
              </span>
            ))}
          </span>
        </p>

        <div className={`mt-7 flex flex-wrap justify-center gap-3 ${liftClass}`} style={delayStyle(420)}>
          <Link href="/register" className={styles.btnPrimaryPill}>
            Daftar
          </Link>
          <Link href="/login" className={styles.btnSecondaryPill}>
            Masuk
          </Link>
        </div>

        <p className={`mt-5 text-xs text-[var(--hero-ink-muted)] ${liftClass}`} style={delayStyle(520)}>
          {HERO_COPY.outroClientNote}
        </p>
      </motion.div>
    </section>
  );
}
