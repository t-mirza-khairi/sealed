"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform, type Variants } from "motion/react";
import { Check, ShieldCheck } from "lucide-react";
import { Logo } from "../Logo";
import {
  FEATURES_ANIMATION_CONFIG,
  FEATURES_COPY,
  featuresScrollStateAt,
} from "./featuresMotion";

const VIEWPORT_SCROLL = { once: false, amount: 0.12, margin: "0px 0px -40px 0px" } as const;

const HEADER_VARIANTS: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.11,
      delayChildren: 0.04,
    },
  },
};

const CARD_CONTAINER_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 28, scale: 0.97 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.58,
      ease: FEATURES_ANIMATION_CONFIG.ease,
      delayChildren: 0.12,
      staggerChildren: 0.13,
    },
  },
};

const LIST_CONTAINER_VARIANTS: Variants = {
  hidden: {},
  visible: {
    transition: {
      delayChildren: 0.14,
      staggerChildren: 0.16,
    },
  },
};

const ITEM_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.54,
      ease: FEATURES_ANIMATION_CONFIG.ease,
    },
  },
};

export default function FeaturesSection({
  reduceMotion,
}: {
  reduceMotion: boolean | null;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const isReduced = reduceMotion === true;

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start end", "end start"],
  });

  const cardY = useTransform(scrollYProgress, (v) => featuresScrollStateAt(v, isReduced).cardY);
  const cardScale = useTransform(scrollYProgress, (v) => featuresScrollStateAt(v, isReduced).cardScale);
  const listY = useTransform(scrollYProgress, (v) => featuresScrollStateAt(v, isReduced).listY);

  return (
    <section
      ref={sectionRef}
      id="fitur"
      aria-labelledby="features-title"
      className="relative overflow-hidden border-t border-[#e8e7e2] bg-[#f6f6f4] px-6 py-7 md:px-10 md:py-7 lg:px-12"
    >
      <div className="mx-auto max-w-[1120px]">
        {/* Header: eyebrow -> judul baris 1 -> judul baris 2 muncul satu per satu. */}
        <motion.div
          variants={HEADER_VARIANTS}
          initial={isReduced ? false : "hidden"}
          whileInView="visible"
          viewport={VIEWPORT_SCROLL}
        >
          <motion.p
            variants={ITEM_VARIANTS}
            className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#11786c] sm:text-xs"
          >
            {FEATURES_COPY.eyebrow}
          </motion.p>

          <h2
            id="features-title"
            className="mt-3 max-w-3xl text-3xl font-semibold leading-[1.1] tracking-[-0.03em] text-[var(--hero-ink)] sm:text-4xl md:text-[2.75rem]"
          >
            <motion.span variants={ITEM_VARIANTS} className="block">
              {FEATURES_COPY.titleLine1}
            </motion.span>
            <motion.span variants={ITEM_VARIANTS} className="block">
              {FEATURES_COPY.titleLine2}
            </motion.span>
          </h2>
        </motion.div>

        {/* Konten 2 kolom: kartu status proyek kiri + daftar 01-03 kanan. */}
        <div className="mt-7 grid grid-cols-1 items-start gap-7 lg:mt-8 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] lg:gap-10">
          {/* Kartu proyek aktif: top bar -> header proyek -> 3 baris status -> total muncul satu per satu. */}
          <motion.div
            style={{ y: cardY, scale: cardScale }}
            variants={CARD_CONTAINER_VARIANTS}
            initial={isReduced ? false : "hidden"}
            whileInView="visible"
            viewport={VIEWPORT_SCROLL}
            className="rounded-[20px] border border-[#dfe4df] bg-[#f4f6f2] p-5 shadow-[0_22px_48px_-24px_rgba(29,29,31,0.12),0_2px_10px_-2px_rgba(29,29,31,0.04)] will-change-transform sm:p-6 md:p-7"
          >
            <motion.div
              variants={ITEM_VARIANTS}
              className="flex items-center justify-between gap-3 border-b border-[#e3e7e2] pb-4"
            >
              <Logo className="text-lg text-[var(--hero-ink)]" />
              <span className="text-xs font-medium text-[#6e6e73]">{FEATURES_COPY.cardBadge}</span>
            </motion.div>

            <motion.div
              variants={ITEM_VARIANTS}
              className="mt-5 flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <p className="text-xs font-medium text-[#737378]">{FEATURES_COPY.cardClient}</p>
                <h3 className="mt-0.5 text-xl font-semibold tracking-[-0.02em] text-[var(--hero-ink)] sm:text-[1.35rem]">
                  {FEATURES_COPY.cardProject}
                </h3>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#faecd4] px-3 py-1 text-xs font-medium text-[#925614]">
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-[#d97706]" />
                {FEATURES_COPY.cardStatus}
              </span>
            </motion.div>

            <div className="mt-5 overflow-hidden rounded-2xl border border-[#dfe4df] bg-white">
              {FEATURES_COPY.cardRows.map((row, index) => {
                if (row.highlighted) {
                  return (
                    <motion.div
                      key={row.id}
                      variants={ITEM_VARIANTS}
                      className="flex items-center justify-between gap-3 bg-[#18252b] px-4 py-4 text-white sm:px-5"
                    >
                      <span className="inline-flex items-center gap-3 text-sm font-semibold">
                        <ShieldCheck size={17} strokeWidth={1.9} className="shrink-0 text-[#4ad0be]" aria-hidden />
                        {row.label}
                      </span>
                      <span className="shrink-0 text-sm font-semibold tabular-nums text-[#4ad0be]">{row.meta}</span>
                    </motion.div>
                  );
                }

                return (
                  <motion.div
                    key={row.id}
                    variants={ITEM_VARIANTS}
                    className={`flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5 ${
                      index === 0 ? "border-b border-[#ecefed]" : ""
                    }`}
                  >
                    <span className="inline-flex items-center gap-3 text-sm font-medium text-[var(--hero-ink)]">
                      <span
                        aria-hidden
                        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#158477] text-white"
                      >
                        <Check size={12} strokeWidth={2.75} />
                      </span>
                      {row.label}
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-[#7a7a80]">{row.meta}</span>
                  </motion.div>
                );
              })}
            </div>

            <motion.div
              variants={ITEM_VARIANTS}
              className="mt-5 flex items-baseline justify-between gap-3 border-t border-[#e3e7e2] pt-4"
            >
              <span className="text-xs font-medium text-[#6e6e73]">{FEATURES_COPY.cardTotalLabel}</span>
              <span className="text-lg font-bold tracking-[-0.02em] tabular-nums text-[var(--hero-ink)] sm:text-xl">
                {FEATURES_COPY.cardTotalValue}
              </span>
            </motion.div>
          </motion.div>

          {/* Daftar 01 - 03 muncul satu per satu saat di-scroll. */}
          <motion.ol
            style={{ y: listY }}
            variants={LIST_CONTAINER_VARIANTS}
            initial={isReduced ? false : "hidden"}
            whileInView="visible"
            viewport={VIEWPORT_SCROLL}
            className="border-t border-[#e4e4df] will-change-transform"
          >
            {FEATURES_COPY.points.map((point) => (
              <motion.li
                key={point.number}
                variants={ITEM_VARIANTS}
                className="grid grid-cols-[2.25rem_minmax(0,1fr)] items-start gap-4 border-b border-[#e4e4df] py-6 sm:grid-cols-[2.75rem_minmax(0,1fr)] sm:gap-5 sm:py-7"
              >
                <span className="pt-0.5 text-xs font-semibold tabular-nums tracking-[0.04em] text-[#11786c]">
                  {point.number}
                </span>

                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.13em] text-[#11786c]">{point.eyebrow}</p>
                  <h3 className="mt-1.5 text-lg font-semibold leading-snug tracking-[-0.015em] text-[var(--hero-ink)]">
                    {point.title}
                  </h3>
                  <p className="mt-2 max-w-[46ch] text-balance text-sm leading-[1.65] text-[#5c5c61]">
                    {point.description}
                  </p>
                </div>
              </motion.li>
            ))}
          </motion.ol>
        </div>
      </div>
    </section>
  );
}
