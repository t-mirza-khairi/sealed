"use client";

// THROWAWAY PROTOTYPE — Variant C: Meja Flat-Lay & Bar Atas (navbar 44px + kanopi headline di atas horizon meja + rail sentuh >= 44px).

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { motion, useMotionValueEvent, useScroll, useTransform } from "motion/react";
import { useLenis } from "lenis/react";
import { ArrowDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Logo } from "@/components/Logo";
import { useActiveStep } from "@/components/sealed-hero/StepCaption";
import { type PoseVariant } from "@/components/sealed-hero/pose";
import { STEPS, sg, stepAt } from "@/components/sealed-hero/timeline";
import { ProgressContext, useProgress } from "@/components/sealed-hero/useStageProgress";
import { ConcentricArcs } from "./ConcentricArcs";
import { PrototypeStageLayer } from "./PrototypeStageLayer";
import { briefLiftAt } from "./prototypeHeroTheme";
import styles from "./prototype-hero.module.css";

export function VariantC({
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
    const lift = briefLiftAt(v, "C");
    const phase = lift.isRestingOnDesk ? "Flat-Lay · Di meja" : idx === 0 ? "Terangkat & mendongak" : STEPS[idx].caption;
    onStateChange(`${idx + 1}/11 · p=${v.toFixed(2)} · ${phase}`);
  });

  useEffect(() => {
    onStateChange("1/11 · p=0.00 · Flat-Lay · Di meja");
  }, [onStateChange]);

  return (
    <ProgressContext value={scrollYProgress}>
      <div className={styles.protoRoot}>
        <section ref={sectionRef} aria-labelledby="proto-c-title" className="relative h-[550vh] md:h-[700vh]">
          <div className="sticky top-0 h-svh overflow-hidden bg-[var(--desk-bg)]">
            <p className="sr-only">{srSummary}</p>
            <ConcentricArcs align="right" className="absolute inset-0" opacity={0.48} />

            <VariantCStage
              poseVariant={poseVariant}
              inView={inView}
              qrDataUrl={qrDataUrl}
              sectionRef={sectionRef}
            />
          </div>
          {/* Gradasi penyambung mulus ke outro */}
          <div aria-hidden className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 h-40 ${styles.heroExitMask}`} />
        </section>

        {/* Outro banner asimetris bersih tanpa eyebrow/jargon escrow */}
        <section aria-labelledby="proto-c-outro" className="relative overflow-hidden bg-[var(--desk-bg)] px-4 py-20 md:px-8 md:py-28">
          <div className={`relative mx-auto max-w-5xl overflow-hidden p-8 md:p-12 ${styles.elevatedCard}`}>
            <ConcentricArcs align="right" className="absolute inset-y-0 right-0 w-1/2" opacity={0.5} />
            <div className="relative z-10 flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
              <div>
                <Logo className="text-lg text-[var(--ink-primary)]" />
                <h2
                  id="proto-c-outro"
                  className="mt-3 text-balance text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] md:text-3xl"
                >
                  Mulai proyek pertamamu
                </h2>
                <p className="mt-2 max-w-[48ch] text-pretty text-sm leading-relaxed text-[var(--ink-secondary)] md:text-base">
                  Sealed menjaga kesepakatan Freelancer dan Klien dari Brief sampai lunas, dengan seluruh Tagihan dan Pembayaran tercatat rapi.
                </p>
                <p className="mt-2 text-xs text-[var(--ink-muted)]">
                  Klien tak perlu membuat akun — cukup buka link proyek dari Freelancer.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-3">
                <Link href="/login" className={styles.btnSecondaryPill}>
                  Masuk
                </Link>
                <Link href="/register" className={styles.btnPrimaryPill}>
                  Daftar
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </ProgressContext>
  );
}

function VariantCStage({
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
  const lenis = useLenis();
  const scrollYProgress = useProgress();
  const [scrolledPastIntro, setScrolledPastIntro] = useState(false);

  useMotionValueEvent(scrollYProgress, "change", (v) => {
    const passed = v > 0.045;
    setScrolledPastIntro((prev) => (prev === passed ? prev : passed));
  });

  const introOpacity = useTransform(scrollYProgress, (v) => 1 - sg(v, 0.005, 0.048));
  const introY = useTransform(scrollYProgress, (v) => -22 * sg(v, 0.005, 0.055));
  const noteOpacity = useTransform(scrollYProgress, (v) => sg(v, 0.032, 0.062));

  function jumpToStep(index: number) {
    const clamped = Math.max(0, Math.min(STEPS.length - 1, index));
    const target = STEPS[clamped];
    const section = sectionRef.current;
    if (!section || !target) return;
    const targetP = lenis ? target.restAt : target.captionAt;
    const top = section.offsetTop + targetP * (section.offsetHeight - window.innerHeight) + 2;
    if (lenis) lenis.scrollTo(top);
    else window.scrollTo({ top });
  }

  return (
    <>
      <PrototypeStageLayer
        progress={scrollYProgress}
        poseVariant={poseVariant}
        variantId="C"
        step={step}
        inView={inView}
        qrDataUrl={qrDataUrl}
      />

      {/* Top Navbar konsisten >= 44px dengan indikator tahap aria-live + tabular-nums */}
      <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between border-b border-[var(--paper-edge)] bg-white/92 px-4 py-2.5 backdrop-blur-md md:px-8">
        <Logo className="text-xl text-[var(--ink-primary)]" />

        <div
          aria-live="polite"
          className="hidden items-center gap-2 rounded-full border border-[var(--paper-edge)] bg-[#f5f5f7] px-3.5 py-1.5 text-xs md:flex"
        >
          <span className="inline-block min-w-[4.2ch] tabular-nums font-semibold text-[#11786c]">
            {step + 1}/{STEPS.length}
          </span>
          <span className="font-medium text-[var(--ink-primary)]">{STEPS[step].caption}</span>
        </div>

        <div className="flex items-center gap-2">
          <Link href="/login" className={`${styles.btnSecondaryPill} !h-11 !px-5 !text-sm`}>
            Masuk
          </Link>
          <Link href="/register" className={`${styles.btnPrimaryPill} !h-11 !px-5 !text-sm`}>
            Daftar
          </Link>
        </div>
      </header>

      {/* Headline terpusat duduk lega DI ATAS horizon meja tanpa menimpa layar laptop di kiri */}
      <motion.div
        style={{ opacity: introOpacity, y: introY }}
        inert={scrolledPastIntro ? true : undefined}
        aria-hidden={scrolledPastIntro}
        className="pointer-events-none absolute inset-x-0 top-[4.1rem] z-10 px-4 pt-4 text-center md:pt-5"
      >
        <div className={`mx-auto max-w-2xl rounded-b-3xl px-4 pb-5 pt-1 ${styles.topStudioCanopy}`}>
          <h1
            id="proto-c-title"
            className="text-balance text-[1.7rem] font-semibold leading-[1.1] tracking-[-0.025em] text-[var(--ink-primary)] md:text-[2.5rem]"
          >
            File asli tetap tersegel sampai pembayaran lunas
          </h1>
          <p className="mx-auto mt-2 max-w-[54ch] text-pretty text-xs leading-relaxed text-[var(--ink-secondary)] md:text-sm">
            Freelancer tak perlu menyerahkan file sebelum dibayar; setiap kesepakatan dengan Klien tercatat sebagai bukti.
          </p>
          <p className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0e6359]">
            Scroll untuk mengangkat Brief dari meja <ArrowDown size={13} aria-hidden />
          </p>
        </div>
      </motion.div>

      {/* Navigasi tahap bawah: desktop 11 segmen bertarget >= 44px + tooltip; mobile stepper 44x44px */}
      <div className="absolute inset-x-4 bottom-[4.75rem] z-20 mx-auto max-w-2xl md:inset-x-8">
        <motion.div
          style={{ opacity: noteOpacity }}
          aria-live="polite"
          className="mb-2 flex justify-center"
        >
          <p className="max-w-xl rounded-full border border-[var(--paper-edge)] bg-white/94 px-4 py-1.5 text-center text-xs font-medium text-[var(--ink-secondary)] shadow-sm backdrop-blur-md">
            {STEPS[step].note}
          </p>
        </motion.div>

        {/* Desktop: 11 segmen dengan area sentuh min-h-[44px] + tooltip nama tahap */}
        <nav
          aria-label="Tahap cerita"
          className="hidden items-center gap-1.5 rounded-full border border-[var(--paper-border)] bg-white/94 px-3 shadow-sm backdrop-blur-md md:flex"
        >
          {STEPS.map((s, i) => {
            const active = i === step;
            const passed = i < step;
            return (
              <button
                key={s.captionAt}
                type="button"
                onClick={() => jumpToStep(i)}
                aria-label={`Tahap ${i + 1}: ${s.caption}`}
                aria-current={active ? "step" : undefined}
                className="group relative flex min-h-[44px] flex-1 cursor-pointer items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-primary)]"
              >
                <span
                  aria-hidden
                  className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#1d1d1f] px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                >
                  {i + 1}. {s.caption}
                </span>
                <span
                  className={`block h-1.5 w-full rounded-full transition-colors ${
                    active ? "bg-[#158477]" : passed ? "bg-[#4ad0be]" : "bg-[#d2d2d7] group-hover:bg-[#98e3d9]"
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Mobile: stepper ergonomis (tombol 44x44px kiri/kanan + label tahap aktif) */}
        <nav
          aria-label="Tahap cerita"
          className="flex items-center justify-between gap-2 rounded-full border border-[var(--paper-border)] bg-white/95 p-1 shadow-sm backdrop-blur-md md:hidden"
        >
          <button
            type="button"
            onClick={() => jumpToStep(step - 1)}
            disabled={step === 0}
            aria-label="Tahap sebelumnya"
            className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-primary)] transition-colors hover:bg-[#f0f2f4] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronLeft size={18} aria-hidden />
          </button>

          <div className="min-w-0 flex-1 text-center">
            <p className="truncate text-xs font-semibold text-[var(--ink-primary)]">
              <span className="mr-1.5 tabular-nums text-[#11786c]">
                {step + 1}/{STEPS.length}
              </span>
              {STEPS[step].caption}
            </p>
            <div className="mx-auto mt-1 h-1 w-28 overflow-hidden rounded-full bg-[#e5e5ea]">
              <div
                className="h-full rounded-full bg-[#158477] transition-[width] duration-200"
                style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => jumpToStep(step + 1)}
            disabled={step === STEPS.length - 1}
            aria-label="Tahap berikutnya"
            className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-primary)] transition-colors hover:bg-[#f0f2f4] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronRight size={18} aria-hidden />
          </button>
        </nav>
      </div>
    </>
  );
}
