"use client";

// THROWAWAY PROTOTYPE — Variant B: Split Galeri (kartu putih terpusat ala /login di p=0, melebar penuh ke panggung 3D saat scroll).

import Link from "next/link";
import { type RefObject, useEffect, useState } from "react";
import { type MotionStyle, type MotionValue, motion, useMotionValueEvent, useTransform } from "motion/react";
import { ArrowDown } from "lucide-react";
import { Logo } from "@/components/Logo";
import ProgressRail from "@/components/sealed-hero/ProgressRail";
import { STEPS, sg } from "@/components/sealed-hero/timeline";
import { useProgress } from "@/components/sealed-hero/useStageProgress";
import { ConcentricArcs } from "./ConcentricArcs";
import styles from "./prototype-hero.module.css";

type IntroMotionStyle = MotionStyle & Record<"--intro-x" | "--intro-y", MotionValue<number>>;

export function VariantBOverlay({
  step,
  sectionRef,
}: {
  step: number;
  sectionRef: RefObject<HTMLElement | null>;
}) {
  const scrollYProgress = useProgress();
  const [scrolledPastIntro, setScrolledPastIntro] = useState(() => scrollYProgress.get() > 0.042);

  useEffect(() => {
    setScrolledPastIntro(scrollYProgress.get() > 0.042);
  }, [scrollYProgress]);

  useMotionValueEvent(scrollYProgress, "change", (v) => {
    const passed = v > 0.042;
    setScrolledPastIntro((prev) => (prev === passed ? prev : passed));
  });

  // Kartu kiri desktop & header mobile meluncur keluar mulus di p = 0.005 → 0.052
  const introOpacity = useTransform(scrollYProgress, (v) => 1 - sg(v, 0.005, 0.048));
  const cardX = useTransform(scrollYProgress, (v) => -56 * sg(v, 0.005, 0.055));
  const mobileIntroY = useTransform(scrollYProgress, (v) => -22 * sg(v, 0.005, 0.05));

  // HUD atas muncul menggantikan intro
  const hudOpacity = useTransform(scrollYProgress, (v) => sg(v, 0.032, 0.062));
  const hudY = useTransform(scrollYProgress, (v) => -12 * (1 - sg(v, 0.032, 0.062)));

  return (
    <>
      {/* Intro responsif tunggal: kanopi atas di mobile agar Brief bebas halangan, kartu putih kiri di desktop */}
      <motion.div
        style={{ opacity: introOpacity, "--intro-x": cardX, "--intro-y": mobileIntroY } as IntroMotionStyle}
        inert={scrolledPastIntro ? true : undefined}
        aria-hidden={scrolledPastIntro}
        className={`absolute left-0 right-0 top-0 z-20 translate-y-[calc(var(--intro-y,0)*1px)] px-4 pb-8 pt-4 md:left-8 md:right-auto md:top-1/2 md:w-[min(432px,37vw)] md:translate-x-[calc(var(--intro-x,0)*1px)] md:-translate-y-1/2 md:p-0 ${
          scrolledPastIntro ? "pointer-events-none" : ""
        }`}
      >
        <div aria-hidden className={`pointer-events-none absolute inset-0 md:hidden ${styles.topStudioCanopy}`} />
        <div className="relative flex flex-col md:gap-6 md:rounded-[20px] md:border md:border-[rgba(210,210,215,0.72)] md:bg-[var(--card-bg)] md:p-9 md:[box-shadow:var(--card-shadow)] lg:p-10">
          <Logo className="text-xl text-[var(--ink-primary)] md:text-2xl" />

          <div>
            <h1
              id="proto-b-title"
              className="mt-3 text-balance text-[1.65rem] font-semibold leading-[1.1] tracking-[-0.025em] text-[var(--ink-primary)] md:mt-0 md:text-[2.2rem] md:leading-[1.09] md:tracking-[-0.028em] lg:text-[2.55rem]"
            >
              File asli tetap tersegel sampai pembayaran lunas
            </h1>
            <p className="mt-2 max-w-[42ch] text-pretty text-xs leading-relaxed text-[var(--ink-secondary)] md:mt-3.5 md:max-w-none md:text-[0.95rem]">
              Freelancer tak perlu menyerahkan file sebelum dibayar, dan setiap kesepakatan dengan Klien tercatat sebagai bukti.
            </p>
          </div>

          <div className="hidden gap-2.5 md:flex">
            <Link href="/register" className={`${styles.btnPrimaryPill} flex-1`}>
              Daftar
            </Link>
            <Link href="/login" className={`${styles.btnSecondaryPill} flex-1`}>
              Masuk
            </Link>
          </div>

          <div className="mt-2.5 md:mt-0 md:space-y-2.5 md:border-t md:border-[var(--paper-edge)] md:pt-4">
            <p className="hidden text-pretty text-xs leading-relaxed text-[var(--ink-muted)] md:block">
              Klien tak perlu buat akun — cukup buka link proyek.
            </p>
            <p className="inline-flex items-center gap-1 text-xs font-semibold text-[#0e6359] md:gap-1.5 md:text-[#11786c]">
              Scroll untuk mengangkat Brief dari meja <ArrowDown size={13} aria-hidden />
            </p>
          </div>
        </div>
      </motion.div>

      {/* MOBILE: Bar CTA thumb-zone selalu terjangkau saat p=0 maupun sedang scroll */}
      <div className="absolute inset-x-4 bottom-[4.75rem] z-20 flex gap-2.5 md:hidden">
        <Link href="/register" className={`${styles.btnPrimaryPill} flex-1`}>
          Daftar
        </Link>
        <Link href="/login" className={`${styles.btnSecondaryPill} flex-1 bg-white/95 backdrop-blur-sm`}>
          Masuk
        </Link>
      </div>

      {/* Top HUD ringkas yang muncul setelah split melebar ke panggung penuh */}
      <motion.header
        style={{ opacity: hudOpacity, y: hudY }}
        inert={!scrolledPastIntro ? true : undefined}
        aria-hidden={!scrolledPastIntro}
        className={`absolute left-4 right-4 top-4 z-20 flex items-center justify-between gap-3 md:left-8 md:right-8 md:top-5 ${
          scrolledPastIntro ? "" : "pointer-events-none"
        }`}
      >
        <div
          aria-live="polite"
          className="flex min-w-0 items-center gap-3 rounded-full border border-[var(--paper-border)] bg-white/94 py-2 pl-4 pr-5 shadow-sm backdrop-blur-md"
        >
          <Logo className="shrink-0 text-lg text-[var(--ink-primary)]" />
          <span className="h-4 w-px bg-[var(--paper-edge)]" aria-hidden />
          <div className="min-w-0">
            <p className="flex items-baseline gap-1.5 truncate text-xs font-semibold text-[var(--ink-primary)] sm:text-sm">
              <span className="inline-block min-w-[4.2ch] shrink-0 tabular-nums text-[#11786c]">
                {step + 1}/{STEPS.length}
              </span>
              <span className="truncate">{STEPS[step].caption}</span>
            </p>
            <p className="hidden truncate text-xs text-[var(--ink-muted)] lg:block">{STEPS[step].note}</p>
          </div>
        </div>

        <div className="hidden shrink-0 items-center gap-2 md:flex">
          <Link href="/login" className={styles.btnSecondaryPill}>
            Masuk
          </Link>
          <Link href="/register" className={styles.btnPrimaryPill}>
            Daftar
          </Link>
        </div>
      </motion.header>

      {/* Rail vertikal desktop (aktif dan focusable hanya setelah HUD tampil) */}
      <motion.div
        style={{ opacity: hudOpacity }}
        inert={!scrolledPastIntro ? true : undefined}
        aria-hidden={!scrolledPastIntro}
        className={`hidden md:block ${scrolledPastIntro ? "" : "pointer-events-none"}`}
      >
        <ProgressRail step={step} sectionRef={sectionRef} />
      </motion.div>
    </>
  );
}

export function VariantBOutro() {
  return (
    /* Outro kartu putih terpusat selaras /login */
    <section aria-labelledby="proto-b-outro" className="relative overflow-hidden bg-[var(--desk-bg)] px-4 py-20 md:px-8 md:py-28">
      <ConcentricArcs align="center" className="absolute inset-0" opacity={0.45} />
      <div className={`relative z-10 mx-auto max-w-2xl p-8 text-center md:p-14 ${styles.elevatedCard}`}>
        <div className="mx-auto mb-4 flex justify-center">
          <Logo className="text-xl text-[var(--ink-primary)]" />
        </div>
        <h2
          id="proto-b-outro"
          className="text-balance text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] md:text-4xl"
        >
          Mulai proyek pertamamu
        </h2>
        <p className="mx-auto mt-3 max-w-[46ch] text-pretty text-sm leading-relaxed text-[var(--ink-secondary)] md:text-base">
          Sealed menjaga kesepakatan Freelancer dan Klien dari Brief sampai lunas, dengan seluruh Tagihan dan Pembayaran tercatat rapi dalam Paket Bukti.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/register" className={styles.btnPrimaryPill}>
            Daftar
          </Link>
          <Link href="/login" className={styles.btnSecondaryPill}>
            Masuk
          </Link>
        </div>
        <p className="mt-5 text-xs text-[var(--ink-muted)]">
          Klien tak perlu membuat akun — cukup buka link proyek yang dikirim Freelancer.
        </p>
      </div>
    </section>
  );
}
