"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform, type Variants } from "motion/react";
import { Check, CreditCard, FileText, LockOpen, ShieldCheck } from "lucide-react";
import { Logo } from "../Logo";
import {
  SHOWCASE_ANIMATION_CONFIG,
  SHOWCASE_COPY,
  type ShowcaseStepIconId,
  showcaseScrollStateAt,
} from "./showcaseMotion";

const VIEWPORT_SCROLL = { once: false, amount: 0.12, margin: "0px 0px -40px 0px" } as const;

const LEFT_CONTAINER_VARIANTS: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.04,
    },
  },
};

const PANEL_CONTAINER_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 30, scale: 0.97 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.58,
      ease: SHOWCASE_ANIMATION_CONFIG.ease,
      delayChildren: 0.14,
      staggerChildren: 0.13,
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
      ease: SHOWCASE_ANIMATION_CONFIG.ease,
    },
  },
};

const PILL_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 12, scale: 0.92 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.42,
      ease: SHOWCASE_ANIMATION_CONFIG.ease,
    },
  },
};

function ShowcaseStepIcon({ icon }: { icon: ShowcaseStepIconId }) {
  switch (icon) {
    case "brief":
      return <FileText size={18} strokeWidth={1.85} aria-hidden />;
    case "shield":
      return <ShieldCheck size={18} strokeWidth={1.85} aria-hidden />;
    case "card":
      return <CreditCard size={18} strokeWidth={1.85} aria-hidden />;
    case "unlock":
      return <LockOpen size={18} strokeWidth={1.85} aria-hidden />;
  }
}

export default function ShowcaseSection({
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

  const copyY = useTransform(scrollYProgress, (v) => showcaseScrollStateAt(v, isReduced).copyY);
  const panelY = useTransform(scrollYProgress, (v) => showcaseScrollStateAt(v, isReduced).panelY);
  const panelScale = useTransform(scrollYProgress, (v) => showcaseScrollStateAt(v, isReduced).panelScale);

  return (
    <section
      ref={sectionRef}
      id="cara-kerja"
      aria-labelledby="showcase-title"
      className="relative overflow-hidden border-t border-[#ebe5da] bg-[#fffdf9] px-6 py-7 md:px-10 md:py-7 lg:px-12"
    >
      <div className="mx-auto grid max-w-[1120px] grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.18fr)] lg:gap-14">
        {/* Kolom kiri: eyebrow -> 3 baris judul -> deskripsi -> 4 pill muncul satu per satu. */}
        <motion.div
          style={{ y: copyY }}
          variants={LEFT_CONTAINER_VARIANTS}
          initial={isReduced ? false : "hidden"}
          whileInView="visible"
          viewport={VIEWPORT_SCROLL}
          className="will-change-transform"
        >
          <motion.p
            variants={ITEM_VARIANTS}
            className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#11786c] sm:text-xs"
          >
            {SHOWCASE_COPY.eyebrow}
          </motion.p>

          <h2
            id="showcase-title"
            className="mt-3.5 text-3xl font-semibold leading-[1.09] tracking-[-0.03em] text-[var(--hero-ink)] sm:text-4xl md:text-[2.75rem]"
          >
            {SHOWCASE_COPY.titleLines.map((line) => (
              <motion.span key={line} variants={ITEM_VARIANTS} className="block">
                {line}
              </motion.span>
            ))}
          </h2>

          <motion.p
            variants={ITEM_VARIANTS}
            className="mt-5 max-w-[44ch] text-balance text-[0.9375rem] leading-[1.68] text-[#5c5c61]"
          >
            {SHOWCASE_COPY.description}
          </motion.p>

          <ul className="mt-7 flex flex-wrap gap-2.5" aria-label="Bidang kerja kreatif">
            {SHOWCASE_COPY.roles.map((role) => (
              <motion.li
                key={role}
                variants={PILL_VARIANTS}
                className="rounded-full border border-[#e3ded6] bg-white px-4 py-1.5 text-xs font-medium text-[#48484d] shadow-[0_1px_2px_rgba(29,29,31,0.03)]"
              >
                {role}
              </motion.li>
            ))}
          </ul>
        </motion.div>

        {/* Kolom kanan: panel -> header -> 4 langkah satu per satu -> catatan bawah. */}
        <motion.div
          style={{ y: panelY, scale: panelScale }}
          variants={PANEL_CONTAINER_VARIANTS}
          initial={isReduced ? false : "hidden"}
          whileInView="visible"
          viewport={VIEWPORT_SCROLL}
          className="rounded-[20px] border border-[#d8e0db] bg-[#f4f7f3] p-5 shadow-[0_22px_48px_-24px_rgba(29,29,31,0.14),0_2px_10px_-2px_rgba(29,29,31,0.04)] will-change-transform sm:p-6 md:p-7"
        >
          <motion.div
            variants={ITEM_VARIANTS}
            className="flex items-center justify-between gap-3 border-b border-[#e3e9e4] pb-4"
          >
            <Logo className="text-lg text-[var(--hero-ink)]" />
            <span className="text-xs font-medium text-[#63605b]">{SHOWCASE_COPY.panelBadge}</span>
          </motion.div>

          <div className="mt-5 grid grid-cols-1 overflow-hidden rounded-2xl border border-[#e4e9e5] bg-white sm:grid-cols-2">
            {SHOWCASE_COPY.steps.map((step, index) => {
              const cellBorder =
                index === 0
                  ? "border-b border-[#edf1ee] sm:border-r"
                  : index === 1
                    ? "border-b border-[#edf1ee]"
                    : index === 2
                      ? "border-b border-[#edf1ee] sm:border-b-0 sm:border-r"
                      : "";

              return (
                <motion.div
                  key={step.id}
                  variants={ITEM_VARIANTS}
                  className={`flex items-start gap-3.5 p-5 sm:p-6 ${cellBorder}`}
                >
                  <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#d8f3ef] text-[#11786c]">
                    <ShowcaseStepIcon icon={step.icon} />
                  </span>

                  <div className="min-w-0">
                    <h3 className="text-[0.9375rem] font-semibold leading-snug tracking-[-0.01em] text-[var(--hero-ink)]">
                      {step.title}
                    </h3>
                    <p className="mt-1 text-[0.8125rem] leading-[1.55] text-[#63605b]">{step.description}</p>
                  </div>
                </motion.div>
              );
            })}
          </div>

          <motion.p
            variants={ITEM_VARIANTS}
            className="mt-4 flex items-center gap-2.5 text-xs leading-relaxed text-[#5c5c61]"
          >
            <span
              aria-hidden
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#158477] text-white"
            >
              <Check size={12} strokeWidth={2.75} />
            </span>
            <span>{SHOWCASE_COPY.clientNote}</span>
          </motion.p>
        </motion.div>
      </div>
    </section>
  );
}
