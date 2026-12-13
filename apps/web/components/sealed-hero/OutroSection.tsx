"use client";

import Link from "next/link";
import { useRef } from "react";
import { motion, useInView, useScroll, useTransform, type Variants } from "motion/react";
import { Logo } from "../Logo";
import { ConcentricArcs } from "./ConcentricArcs";
import styles from "./hero.module.css";
import { HERO_COPY } from "./heroOverlay";
import { OUTRO_BODY_LINES, outroScrollStateAt } from "./outroMotion";

const EASE = [0.16, 1, 0.3, 1] as const;

const OUTRO_CARD_CONTENT_VARIANTS: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.12,
      delayChildren: 0.06,
    },
  },
};

const OUTRO_ITEM_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 22 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.56,
      ease: EASE,
    },
  },
};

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

  const cardInView = useInView(cardRef, { once: true, amount: "some" });
  const animateState = isReduced || cardInView ? "visible" : "hidden";

  return (
    <section
      ref={sectionRef}
      aria-labelledby="outro-title"
      className="relative overflow-hidden bg-[var(--hero-desk-base)] px-4 py-7 md:px-8 md:py-7"
    >
      <motion.div
        aria-hidden
        style={{ opacity: arcsOpacity, scale: arcsScale, y: arcsY }}
        className="pointer-events-none absolute inset-0 origin-center"
      >
        <ConcentricArcs align="center" className="absolute inset-0" opacity={1} />
      </motion.div>

      <div aria-hidden className={`pointer-events-none absolute inset-x-0 top-0 z-[5] h-14 ${entryMaskClassName}`} />

      <motion.div
        ref={cardRef}
        style={{ y: cardY, scale: cardScale, opacity: cardOpacity }}
        variants={OUTRO_CARD_CONTENT_VARIANTS}
        initial={isReduced ? false : "hidden"}
        animate={animateState}
        className={`relative z-10 mx-auto max-w-2xl p-8 text-center md:p-14 ${styles.elevatedCard}`}
      >
        <motion.div variants={OUTRO_ITEM_VARIANTS} className="mx-auto mb-4 flex justify-center">
          <Logo className="text-xl text-[var(--hero-ink)]" />
        </motion.div>

        <motion.h2
          id="outro-title"
          variants={OUTRO_ITEM_VARIANTS}
          className="text-balance text-2xl font-semibold tracking-[-0.02em] text-[var(--hero-ink)] md:text-4xl"
        >
          {HERO_COPY.outroTitle}
        </motion.h2>

        <p className="mx-auto mt-3 max-w-[46ch] text-balance text-sm leading-relaxed text-[var(--hero-ink-secondary)] md:text-base">
          <span className="sr-only select-none">{HERO_COPY.outroBody}</span>
          <span aria-hidden="true">
            {OUTRO_BODY_LINES.map((line) => (
              <motion.span key={line} variants={OUTRO_ITEM_VARIANTS} className="block">
                {line}
              </motion.span>
            ))}
          </span>
        </p>

        <motion.div variants={OUTRO_ITEM_VARIANTS} className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/register" className={styles.btnPrimaryPill}>
            Daftar
          </Link>
          <Link href="/login" className={styles.btnSecondaryPill}>
            Masuk
          </Link>
        </motion.div>

        <motion.p variants={OUTRO_ITEM_VARIANTS} className="mt-5 text-xs text-[var(--hero-ink-muted)]">
          {HERO_COPY.outroClientNote}
        </motion.p>
      </motion.div>
    </section>
  );
}
