"use client";

// THROWAWAY PROTOTYPE — Variant A: Studio Meja Miring (tetap tersedia untuk perbandingan via ?variant=A).

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { motion, useMotionValueEvent, useScroll, useTransform } from "motion/react";
import { ArrowDown } from "lucide-react";
import { Logo } from "@/components/Logo";
import ProgressRail from "@/components/sealed-hero/ProgressRail";
import StepCaption, { useActiveStep } from "@/components/sealed-hero/StepCaption";
import { type PoseVariant } from "@/components/sealed-hero/pose";
import { RANGES, STEPS, at, stepAt } from "@/components/sealed-hero/timeline";
import { ProgressContext, useProgress } from "@/components/sealed-hero/useStageProgress";
import { ConcentricArcs } from "./ConcentricArcs";
import { PrototypeStageLayer } from "./PrototypeStageLayer";
import { briefLiftAt } from "./prototypeHeroTheme";
import styles from "./prototype-hero.module.css";

export function VariantA({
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
    const lift = briefLiftAt(v, "A");
    const phase = lift.isRestingOnDesk ? "Di atas meja" : idx === 0 ? "Terangkat dari meja" : STEPS[idx].caption;
    onStateChange(`${idx + 1}/11 · p=${v.toFixed(2)} · ${phase}`);
  });

  useEffect(() => {
    onStateChange("1/11 · p=0.00 · Di atas meja");
  }, [onStateChange]);

  return (
    <ProgressContext value={scrollYProgress}>
      <div className={styles.protoRoot}>
        <section ref={sectionRef} aria-labelledby="proto-a-title" className="relative h-[550vh] md:h-[700vh]">
          <div className="sticky top-0 h-svh overflow-hidden bg-[var(--desk-bg)]">
            <p className="sr-only">{srSummary}</p>
            <ConcentricArcs align="right" className="absolute inset-0" opacity={0.62} />

            <VariantAStage
              poseVariant={poseVariant}
              inView={inView}
              qrDataUrl={qrDataUrl}
              sectionRef={sectionRef}
            />
          </div>
          <div aria-hidden className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 h-40 ${styles.heroExitMask}`} />
        </section>

        <section aria-labelledby="proto-a-outro" className="relative overflow-hidden bg-[var(--desk-bg)] px-4 py-20 md:px-8 md:py-28">
          <div className={`relative mx-auto grid max-w-5xl overflow-hidden md:grid-cols-[1.25fr_0.75fr] ${styles.elevatedCard}`}>
            <div className="relative z-10 flex flex-col justify-center gap-4 p-8 md:p-14">
              <Logo className="text-xl text-[var(--ink-primary)]" />
              <h2 id="proto-a-outro" className="text-balance text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] md:text-4xl">
                Mulai proyek pertamamu
              </h2>
              <p className="max-w-[44ch] text-pretty text-sm leading-relaxed text-[var(--ink-secondary)] md:text-base">
                Sealed menjaga kesepakatan Freelancer dan Klien dari Brief sampai lunas, dengan seluruh Tagihan dan Pembayaran tercatat dalam Paket Bukti.
              </p>
              <div className="mt-2 flex flex-wrap gap-3">
                <Link href="/register" className={styles.btnPrimaryPill}>
                  Daftar
                </Link>
                <Link href="/login" className={styles.btnSecondaryPill}>
                  Masuk
                </Link>
              </div>
            </div>
            <div className="relative hidden min-h-[260px] bg-[#f5f5f7] md:block">
              <ConcentricArcs align="right" className="absolute inset-0" opacity={0.92} />
            </div>
          </div>
        </section>
      </div>
    </ProgressContext>
  );
}

function VariantAStage({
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
  const hintOpacity = useTransform(scrollYProgress, (v) => 1 - at(v, RANGES.hint.out));

  return (
    <>
      <PrototypeStageLayer
        progress={scrollYProgress}
        poseVariant={poseVariant}
        variantId="A"
        step={step}
        inView={inView}
        qrDataUrl={qrDataUrl}
      />

      <Logo className="absolute left-4 top-4 z-10 text-xl text-[var(--ink-primary)] md:left-8 md:top-6 md:text-2xl" />
      <StepCaption step={step} />

      <div className="absolute right-6 top-5 z-10 hidden items-center gap-2.5 md:flex">
        <Link href="/login" className={styles.btnSecondaryPill}>
          Masuk
        </Link>
        <Link href="/register" className={styles.btnPrimaryPill}>
          Daftar
        </Link>
      </div>

      <div
        inert={step > 0 ? true : undefined}
        aria-hidden={step > 0}
        className={`absolute bottom-20 left-4 right-4 z-10 max-w-md transition-opacity duration-500 motion-reduce:transition-none md:bottom-12 md:left-8 md:right-auto md:max-w-lg ${
          step === 0 ? "" : "pointer-events-none opacity-0"
        }`}
      >
        <h1
          id="proto-a-title"
          className="text-balance text-[2rem] font-semibold leading-[1.08] tracking-[-0.028em] text-[var(--ink-primary)] md:text-[3rem]"
        >
          File asli tetap tersegel sampai pembayaran lunas
        </h1>
        <p className="mt-3 max-w-[44ch] text-pretty text-sm leading-relaxed text-[var(--ink-secondary)] md:text-base">
          Freelancer tak perlu lagi menyerahkan file sebelum dibayar, dan setiap kesepakatan dengan Klien tercatat sebagai bukti.
        </p>
        <div className="mt-4 flex items-center gap-2.5 md:hidden">
          <Link href="/register" className={styles.btnPrimaryPill}>
            Daftar
          </Link>
          <Link href="/login" className={styles.btnSecondaryPill}>
            Masuk
          </Link>
        </div>
      </div>

      <motion.div
        style={{ opacity: hintOpacity }}
        className="pointer-events-none absolute bottom-20 left-1/2 z-10 hidden -translate-x-1/2 items-center gap-1.5 rounded-full border border-[var(--paper-border)] bg-white/90 px-3.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] shadow-sm backdrop-blur-sm md:flex"
      >
        Scroll untuk mengangkat dari meja <ArrowDown size={13} aria-hidden />
      </motion.div>

      <ProgressRail step={step} sectionRef={sectionRef} />
    </>
  );
}
