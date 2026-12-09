"use client";

// THROWAWAY PROTOTYPE — Variant B: Split Galeri (kartu putih terpusat ala /login di p=0, melebar penuh ke panggung 3D saat scroll).

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { motion, useMotionValueEvent, useScroll, useTransform } from "motion/react";
import { ArrowDown } from "lucide-react";
import { Logo } from "@/components/Logo";
import ProgressRail from "@/components/sealed-hero/ProgressRail";
import { useActiveStep } from "@/components/sealed-hero/StepCaption";
import { type PoseVariant } from "@/components/sealed-hero/pose";
import { STEPS, sg, stepAt } from "@/components/sealed-hero/timeline";
import { ProgressContext, useProgress } from "@/components/sealed-hero/useStageProgress";
import { ConcentricArcs } from "./ConcentricArcs";
import { PrototypeStageLayer } from "./PrototypeStageLayer";
import { briefLiftAt } from "./prototypeHeroTheme";
import styles from "./prototype-hero.module.css";

export function VariantB({
  qrDataUrl,
  srSummary,
  poseVariant,
  onStateChange,
}: {
  qrDataUrl: string;
  srSummary: string;
  poseVariant: PoseVariant;
  onStateChange: (summary: string) => void;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(true);
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start start", "end end"] });

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useMotionValueEvent(scrollYProgress, "change", (v) => {
    const idx = stepAt(v);
    const lift = briefLiftAt(v, "B");
    const phase = lift.isRestingOnDesk ? "Split · Di atas meja" : idx === 0 ? "Melebar · Terangkat" : STEPS[idx].caption;
    onStateChange(`${idx + 1}/11 · p=${v.toFixed(2)} · ${phase}`);
  });

  useEffect(() => {
    onStateChange("1/11 · p=0.00 · Split · Di atas meja");
  }, [onStateChange]);

  return (
    <ProgressContext value={scrollYProgress}>
      <div className={styles.protoRoot}>
        <section ref={sectionRef} aria-labelledby="proto-b-title" className="relative h-[550vh] md:h-[700vh]">
          <div className="sticky top-0 h-svh overflow-hidden bg-[var(--desk-bg)]">
            <p className="sr-only">{srSummary}</p>
            <ConcentricArcs align="right" className="absolute inset-0" opacity={0.78} />

            <VariantBStage
              poseVariant={poseVariant}
              inView={inView}
              qrDataUrl={qrDataUrl}
              sectionRef={sectionRef}
            />
          </div>
          {/* Gradasi penyambung mulus ke outro agar tidak ada garis potong horizontal keras */}
          <div aria-hidden className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 h-40 ${styles.heroExitMask}`} />
        </section>

        {/* Outro kartu putih terpusat selaras /login */}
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
      </div>
    </ProgressContext>
  );
}

function VariantBStage({
  poseVariant,
  inView,
  qrDataUrl,
  sectionRef,
}: {
  poseVariant: PoseVariant;
  inView: boolean;
  qrDataUrl: string;
  sectionRef: React.RefObject<HTMLElement | null>;
}) {
  const step = useActiveStep();
  const scrollYProgress = useProgress();
  const [scrolledPastIntro, setScrolledPastIntro] = useState(false);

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
      <PrototypeStageLayer
        progress={scrollYProgress}
        poseVariant={poseVariant}
        variantId="B"
        step={step}
        inView={inView}
        qrDataUrl={qrDataUrl}
      />

      {/* DESKTOP: Kartu putih terpusat vertikal (ringkas tanpa ruang kosong 400px, tidak memotong prop 3D) */}
      <motion.div
        style={{ opacity: introOpacity, x: cardX }}
        inert={scrolledPastIntro ? true : undefined}
        aria-hidden={scrolledPastIntro}
        className={`absolute left-8 top-1/2 z-20 hidden w-[min(432px,37vw)] -translate-y-1/2 md:block ${
          scrolledPastIntro ? "pointer-events-none" : ""
        }`}
      >
        <div className={`flex flex-col gap-6 p-9 lg:p-10 ${styles.elevatedCard}`}>
          <Logo className="text-2xl text-[var(--ink-primary)]" />

          <div>
            <h1
              id="proto-b-title"
              className="text-balance text-[2.2rem] font-semibold leading-[1.09] tracking-[-0.028em] text-[var(--ink-primary)] lg:text-[2.55rem]"
            >
              File asli tetap tersegel sampai pembayaran lunas
            </h1>
            <p className="mt-3.5 text-pretty text-[0.95rem] leading-relaxed text-[var(--ink-secondary)]">
              Freelancer tak perlu menyerahkan file sebelum dibayar, dan setiap kesepakatan dengan Klien tercatat sebagai bukti.
            </p>
          </div>

          <div className="flex gap-2.5">
            <Link href="/register" className={`${styles.btnPrimaryPill} flex-1`}>
              Daftar
            </Link>
            <Link href="/login" className={`${styles.btnSecondaryPill} flex-1`}>
              Masuk
            </Link>
          </div>

          <div className="space-y-2.5 border-t border-[var(--paper-edge)] pt-4">
            <p className="text-pretty text-xs leading-relaxed text-[var(--ink-muted)]">
              Klien tak perlu buat akun — cukup buka link proyek.
            </p>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#11786c]">
              Scroll untuk mengangkat Brief dari meja <ArrowDown size={13} aria-hidden />
            </p>
          </div>
        </div>
      </motion.div>

      {/* MOBILE: Header atas ringan di kanopi terang agar papan Brief di tengah layar 100% bebas halangan */}
      <motion.div
        style={{ opacity: introOpacity, y: mobileIntroY }}
        inert={scrolledPastIntro ? true : undefined}
        aria-hidden={scrolledPastIntro}
        className={`absolute inset-x-0 top-0 z-20 px-4 pb-8 pt-4 md:hidden ${styles.topStudioCanopy} ${
          scrolledPastIntro ? "pointer-events-none" : ""
        }`}
      >
        <Logo className="text-xl text-[var(--ink-primary)]" />
        <h2 className="mt-3 text-balance text-[1.65rem] font-semibold leading-[1.1] tracking-[-0.025em] text-[var(--ink-primary)]">
          File asli tetap tersegel sampai pembayaran lunas
        </h2>
        <p className="mt-2 max-w-[42ch] text-pretty text-xs leading-relaxed text-[var(--ink-secondary)]">
          Freelancer tak perlu menyerahkan file sebelum dibayar; setiap kesepakatan tercatat sebagai bukti.
        </p>
        <p className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-[#0e6359]">
          Scroll untuk mengangkat Brief <ArrowDown size={13} aria-hidden />
        </p>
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
