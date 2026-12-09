"use client";

// THROWAWAY PROTOTYPE — Pengalih varian hero 3D (`/prototype/hero?variant=B|C|A`), default ke pilihan kelompok (B & C).

import { type RefObject, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { useMotionValueEvent, useReducedMotion, useScroll } from "motion/react";
import {
  PrototypeSwitcher,
  type PrototypeVariantOption,
} from "@/components/prototype/PrototypeSwitcher";
import { useActiveStep } from "@/components/sealed-hero/StepCaption";
import { type PoseVariant } from "@/components/sealed-hero/pose";
import { STEPS, stepAt } from "@/components/sealed-hero/timeline";
import { ProgressContext, useProgress } from "@/components/sealed-hero/useStageProgress";
import { ConcentricArcs } from "./ConcentricArcs";
import { PrototypeStageLayer } from "./PrototypeStageLayer";
import { type HeroVariantId, storyStageLiftAt } from "./prototypeHeroTheme";
import { VariantAOutro, VariantAOverlay } from "./VariantA";
import { VariantBOutro, VariantBOverlay } from "./VariantB";
import { VariantCOutro, VariantCOverlay } from "./VariantC";
import styles from "./prototype-hero.module.css";

const VARIANTS: PrototypeVariantOption[] = [
  { key: "B", name: "Split Galeri" },
  { key: "C", name: "Meja Flat-Lay & Bar Atas" },
  { key: "A", name: "Studio Meja Miring" },
];

const VARIANT_META: Record<
  HeroVariantId,
  { arcOpacity: number; titleId: string; restingLabel: string; liftedLabel: string }
> = {
  A: {
    arcOpacity: 0.62,
    titleId: "proto-a-title",
    restingLabel: "Di atas meja",
    liftedLabel: "Terangkat dari meja",
  },
  B: {
    arcOpacity: 0.78,
    titleId: "proto-b-title",
    restingLabel: "Split · Di atas meja",
    liftedLabel: "Melebar · Terangkat",
  },
  C: {
    arcOpacity: 0.48,
    titleId: "proto-c-title",
    restingLabel: "Flat-Lay · Di meja",
    liftedLabel: "Terangkat & mendongak",
  },
};

const DESKTOP_QUERY = "(min-width: 768px)";

function subscribeDesktop(onChange: () => void) {
  const mql = window.matchMedia(DESKTOP_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}
const getPoseVariant = (): PoseVariant => (window.matchMedia(DESKTOP_QUERY).matches ? "desktop" : "mobile");
const getServerPoseVariant = (): PoseVariant => "desktop";

function formatStateSummary(v: number, poseVariant: PoseVariant, variantId: HeroVariantId): string {
  const idx = stepAt(v);
  const lift = storyStageLiftAt(v, poseVariant, variantId);
  const meta = VARIANT_META[variantId];
  const phase = lift.isRestingOnDesk
    ? meta.restingLabel
    : idx === 0
      ? meta.liftedLabel
      : STEPS[idx].caption;
  return `${idx + 1}/${STEPS.length} · p=${v.toFixed(2)} · ${phase}`;
}

export function PrototypeHeroClient({ qrDataUrl, srSummary }: { qrDataUrl: string; srSummary: string }) {
  const searchParams = useSearchParams();
  const rawVariant = (searchParams.get("variant") ?? "B").toUpperCase();
  const currentVariant: HeroVariantId =
    rawVariant === "A" || rawVariant === "B" || rawVariant === "C" ? rawVariant : "B";
  const meta = VARIANT_META[currentVariant];

  const reduce = useReducedMotion();
  const layout = useSyncExternalStore(subscribeDesktop, getPoseVariant, getServerPoseVariant);
  const poseVariant: PoseVariant = reduce ? "reduced" : layout;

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

  const [stateSummary, setStateSummary] = useState(() =>
    formatStateSummary(0, poseVariant, currentVariant),
  );

  useMotionValueEvent(scrollYProgress, "change", (v) => {
    setStateSummary(formatStateSummary(v, poseVariant, currentVariant));
  });

  useEffect(() => {
    setStateSummary(formatStateSummary(scrollYProgress.get(), poseVariant, currentVariant));
  }, [scrollYProgress, poseVariant, currentVariant]);

  return (
    <>
      <ProgressContext value={scrollYProgress}>
        <div className={styles.protoRoot}>
          <section ref={sectionRef} aria-labelledby={meta.titleId} className="relative h-[550vh] md:h-[700vh]">
            <div className="sticky top-0 h-svh overflow-hidden bg-[var(--desk-bg)]">
              <p className="sr-only">{srSummary}</p>
              <ConcentricArcs align="right" className="absolute inset-0" opacity={meta.arcOpacity} />

              <PrototypeHeroStage
                currentVariant={currentVariant}
                poseVariant={poseVariant}
                inView={inView}
                qrDataUrl={qrDataUrl}
                sectionRef={sectionRef}
              />
            </div>
            {/* Gradasi penyambung mulus ke outro agar tidak ada garis potong horizontal keras */}
            <div aria-hidden className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 h-40 ${styles.heroExitMask}`} />
          </section>

          {currentVariant === "B" && <VariantBOutro />}
          {currentVariant === "C" && <VariantCOutro />}
          {currentVariant === "A" && <VariantAOutro />}
        </div>
      </ProgressContext>

      <PrototypeSwitcher variants={VARIANTS} current={currentVariant} stateSummary={stateSummary} />
    </>
  );
}

function PrototypeHeroStage({
  currentVariant,
  poseVariant,
  inView,
  qrDataUrl,
  sectionRef,
}: {
  currentVariant: HeroVariantId;
  poseVariant: PoseVariant;
  inView: boolean;
  qrDataUrl: string;
  sectionRef: RefObject<HTMLElement | null>;
}) {
  const step = useActiveStep();
  const scrollYProgress = useProgress();

  return (
    <>
      <PrototypeStageLayer
        progress={scrollYProgress}
        poseVariant={poseVariant}
        variantId={currentVariant}
        step={step}
        inView={inView}
        qrDataUrl={qrDataUrl}
      />

      {currentVariant === "B" && <VariantBOverlay step={step} sectionRef={sectionRef} />}
      {currentVariant === "C" && <VariantCOverlay step={step} sectionRef={sectionRef} />}
      {currentVariant === "A" && <VariantAOverlay step={step} sectionRef={sectionRef} />}
    </>
  );
}
