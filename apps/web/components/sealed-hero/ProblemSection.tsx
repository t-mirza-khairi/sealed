"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform, type Variants } from "motion/react";
import { Lock, RefreshCw, SquareCheck } from "lucide-react";
import {
  PROBLEM_ANIMATION_CONFIG,
  PROBLEM_COPY,
  type ProblemCardIconId,
  problemScrollStateAt,
} from "./problemMotion";

const VIEWPORT_SCROLL = { once: false, amount: 0.12, margin: "0px 0px -40px 0px" } as const;

const SECTION_VARIANTS: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.13,
      delayChildren: 0.04,
    },
  },
};

const ITEM_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.58,
      ease: PROBLEM_ANIMATION_CONFIG.ease,
    },
  },
};

const CARD_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 34, scale: 0.97 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.62,
      ease: PROBLEM_ANIMATION_CONFIG.ease,
    },
  },
};

function ProblemIcon({ icon }: { icon: ProblemCardIconId }) {
  switch (icon) {
    case "lock":
      return <Lock size={18} strokeWidth={1.85} aria-hidden />;
    case "refresh":
      return <RefreshCw size={18} strokeWidth={1.85} aria-hidden />;
    case "check":
      return <SquareCheck size={18} strokeWidth={1.85} aria-hidden />;
  }
}

export default function ProblemSection({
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

  const contentY = useTransform(scrollYProgress, (v) => problemScrollStateAt(v, isReduced).contentY);
  const contentScale = useTransform(scrollYProgress, (v) => problemScrollStateAt(v, isReduced).contentScale);

  return (
    <section
      ref={sectionRef}
      id="masalah"
      aria-labelledby="problem-title"
      className="relative overflow-hidden bg-[#f4eee3] px-6 py-7 md:px-10 md:py-7 lg:px-12"
    >
      <motion.div
        style={{ y: contentY, scale: contentScale }}
        variants={SECTION_VARIANTS}
        initial={isReduced ? false : "hidden"}
        whileInView="visible"
        viewport={VIEWPORT_SCROLL}
        className="mx-auto max-w-[1120px] will-change-transform"
      >
        {/* 1. Eyebrow */}
        <motion.p
          variants={ITEM_VARIANTS}
          className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#11786c] sm:text-xs"
        >
          {PROBLEM_COPY.eyebrow}
        </motion.p>

        {/* 2–3. Judul utama muncul per baris */}
        <h2
          id="problem-title"
          className="mt-3.5 max-w-3xl text-3xl font-semibold leading-[1.12] tracking-[-0.03em] text-[var(--hero-ink)] sm:text-4xl md:text-[2.75rem]"
        >
          <motion.span variants={ITEM_VARIANTS} className="block">
            {PROBLEM_COPY.titleLine1}
          </motion.span>
          <motion.span variants={ITEM_VARIANTS} className="block">
            {PROBLEM_COPY.titleLine2}
          </motion.span>
        </h2>

        {/* 4–6. Tiga kartu masalah muncul satu per satu */}
        <div className="mt-7 grid grid-cols-1 gap-4 md:mt-8 md:grid-cols-3 md:gap-5">
          {PROBLEM_COPY.cards.map((card) => (
            <motion.article
              key={card.id}
              variants={CARD_VARIANTS}
              whileHover={
                isReduced
                  ? undefined
                  : {
                      y: -4,
                      transition: { duration: 0.22, ease: PROBLEM_ANIMATION_CONFIG.ease },
                    }
              }
              className="flex flex-col rounded-2xl border border-[#e3dccf] bg-[#fdf9f4] p-6 shadow-[0_1px_2px_rgba(29,29,31,0.03)] transition-[border-color,box-shadow] duration-200 hover:border-[#d3c9b7] hover:shadow-[0_14px_30px_-20px_rgba(29,29,31,0.16)] sm:p-7 md:p-8"
            >
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#cde5df] bg-[#e5f4f0] text-[#11786c]">
                <ProblemIcon icon={card.icon} />
              </span>

              <h3 className="mt-6 text-[1.0625rem] font-semibold leading-[1.32] tracking-[-0.015em] text-[var(--hero-ink)]">
                {card.title}
              </h3>

              <p className="mt-3 text-[0.875rem] leading-[1.65] text-[#63605b]">{card.description}</p>
            </motion.article>
          ))}
        </div>

        {/* 7. Kutipan penutup muncul terakhir */}
        <motion.blockquote
          variants={ITEM_VARIANTS}
          className="mx-auto mt-7 max-w-[800px] text-center text-balance text-[0.9375rem] leading-[1.7] text-[#48484d] md:mt-8 md:text-base"
        >
          <span
            aria-hidden
            className="mr-1.5 inline-block align-top font-serif text-2xl leading-none text-[#158477] select-none"
          >
            &ldquo;
          </span>
          {PROBLEM_COPY.quote}
          <span
            aria-hidden
            className="ml-1.5 inline-block align-bottom font-serif text-2xl leading-none text-[#158477] select-none"
          >
            &rdquo;
          </span>
        </motion.blockquote>
      </motion.div>
    </section>
  );
}
