"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";
import { motion, useInView, useScroll, useTransform } from "motion/react";
import { Logo } from "../Logo";
import { ConcentricArcs } from "./ConcentricArcs";
import styles from "./hero.module.css";
import { HERO_COPY } from "./heroOverlay";
import {
  OUTRO_TYPING_CONFIG,
  type TypedWordItem,
  buildOutroTypingTimeline,
  countRevealedWordsAt,
  outroScrollStateAt,
} from "./outroMotion";

const OUTRO_EASE: readonly [number, number, number, number] = [0.22, 1, 0.36, 1];
const OUTRO_TIMELINE = buildOutroTypingTimeline(HERO_COPY.outroTitle, HERO_COPY.outroBody);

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

  const cardInView = useInView(cardRef, { once: true, amount: 0.28 });
  const [revealedCount, setRevealedCount] = useState(0);
  const [caretStage, setCaretStage] = useState<"idle" | "typing" | "fading" | "done">("idle");

  useEffect(() => {
    if (!cardInView || isReduced) return;

    let rafId = 0;
    const startedAt = performance.now();

    const tick = (now: number) => {
      const elapsed = (now - startedAt) / 1000;
      const nextCount = countRevealedWordsAt(OUTRO_TIMELINE, elapsed);
      setRevealedCount((prev) => (prev === nextCount ? prev : nextCount));

      if (nextCount > 0) {
        if (elapsed >= OUTRO_TIMELINE.caretDoneAt) {
          setCaretStage("done");
          return;
        }
        const nextStage = elapsed >= OUTRO_TIMELINE.caretFadeStartAt ? "fading" : "typing";
        setCaretStage((prev) => (prev === nextStage ? prev : nextStage));
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [cardInView, isReduced]);

  const effectiveRevealedCount = isReduced ? OUTRO_TIMELINE.totalWords : revealedCount;
  const effectiveCaretStage = isReduced ? "done" : caretStage;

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
        <motion.div
          initial={isReduced ? false : { opacity: 0, y: 12, scale: 0.96 }}
          animate={cardInView || isReduced ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 12, scale: 0.96 }}
          transition={isReduced ? { duration: 0 } : { duration: 0.45, delay: 0.06, ease: OUTRO_EASE }}
          className="mx-auto mb-4 flex justify-center"
        >
          <Logo className="text-xl text-[var(--hero-ink)]" />
        </motion.div>

        <h2
          id="outro-title"
          className="text-balance text-2xl font-semibold tracking-[-0.02em] text-[var(--hero-ink)] md:text-4xl"
        >
          <TypedWordRun
            text={HERO_COPY.outroTitle}
            words={OUTRO_TIMELINE.titleWords}
            revealedCount={effectiveRevealedCount}
            caretStage={effectiveCaretStage}
            reduceMotion={isReduced}
            caretWidthClassName="w-[2.5px]"
          />
        </h2>

        <p className="mx-auto mt-3 max-w-[46ch] text-pretty text-sm leading-relaxed text-[var(--hero-ink-secondary)] md:text-base">
          <TypedWordRun
            text={HERO_COPY.outroBody}
            words={OUTRO_TIMELINE.bodyWords}
            revealedCount={effectiveRevealedCount}
            caretStage={effectiveCaretStage}
            reduceMotion={isReduced}
            caretWidthClassName="w-[2px]"
          />
        </p>

        <motion.div
          initial={isReduced ? false : { opacity: 0, y: 14 }}
          animate={cardInView || isReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
          transition={
            isReduced ? { duration: 0 } : { duration: 0.45, delay: OUTRO_TIMELINE.ctaDelay, ease: OUTRO_EASE }
          }
          className="mt-7 flex flex-wrap justify-center gap-3"
        >
          <motion.div
            whileHover={isReduced ? undefined : { y: -1.5 }}
            whileTap={isReduced ? undefined : { scale: 0.98 }}
            transition={{ duration: 0.16, ease: OUTRO_EASE }}
          >
            <Link href="/register" className={styles.btnPrimaryPill}>
              Daftar
            </Link>
          </motion.div>
          <motion.div
            whileHover={isReduced ? undefined : { y: -1.5 }}
            whileTap={isReduced ? undefined : { scale: 0.98 }}
            transition={{ duration: 0.16, ease: OUTRO_EASE }}
          >
            <Link href="/login" className={styles.btnSecondaryPill}>
              Masuk
            </Link>
          </motion.div>
        </motion.div>

        <motion.p
          initial={isReduced ? false : { opacity: 0, y: 10 }}
          animate={cardInView || isReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
          transition={
            isReduced ? { duration: 0 } : { duration: 0.45, delay: OUTRO_TIMELINE.noteDelay, ease: OUTRO_EASE }
          }
          className="mt-5 text-xs text-[var(--hero-ink-muted)]"
        >
          {HERO_COPY.outroClientNote}
        </motion.p>
      </motion.div>
    </section>
  );
}

function TypedWordRun({
  text,
  words,
  revealedCount,
  caretStage,
  reduceMotion,
  caretWidthClassName,
}: {
  text: string;
  words: readonly TypedWordItem[];
  revealedCount: number;
  caretStage: "idle" | "typing" | "fading" | "done";
  reduceMotion: boolean;
  caretWidthClassName: string;
}) {
  return (
    <>
      <span className="sr-only select-none">{text}</span>
      <span aria-hidden="true">
        {words.map((item, idx) => {
          const isRevealed = reduceMotion || item.index < revealedCount;
          const showCaret =
            !reduceMotion &&
            (caretStage === "typing" || caretStage === "fading") &&
            item.index === revealedCount - 1;

          return (
            <Fragment key={`${item.index}-${item.word}`}>
              <span className="relative inline-block">
                <motion.span
                  initial={reduceMotion ? false : { opacity: 0, y: 4, clipPath: "inset(-15% 100% -20% 0%)" }}
                  animate={
                    isRevealed
                      ? { opacity: 1, y: 0, clipPath: "inset(-15% 0% -20% 0%)" }
                      : { opacity: 0, y: 4, clipPath: "inset(-15% 100% -20% 0%)" }
                  }
                  transition={
                    reduceMotion
                      ? { duration: 0 }
                      : { duration: OUTRO_TYPING_CONFIG.wordRevealDuration, ease: OUTRO_EASE }
                  }
                  className="inline-block"
                >
                  {item.word}
                </motion.span>
                {showCaret && (
                  <motion.span
                    aria-hidden="true"
                    initial={{ opacity: 1 }}
                    animate={caretStage === "fading" ? { opacity: 0 } : { opacity: [1, 1, 0.15, 1] }}
                    transition={
                      caretStage === "fading"
                        ? { duration: OUTRO_TYPING_CONFIG.caretFadeDuration, ease: "easeOut" }
                        : { duration: 0.72, repeat: Infinity, ease: "easeInOut" }
                    }
                    className={`pointer-events-none absolute -right-[3px] top-[0.14em] h-[0.94em] rounded-full bg-[var(--hero-cta-bg)] ${caretWidthClassName}`}
                  />
                )}
              </span>
              {idx < words.length - 1 ? " " : null}
            </Fragment>
          );
        })}
      </span>
    </>
  );
}
