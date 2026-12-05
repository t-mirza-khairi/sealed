"use client";

import { useRef } from "react";
import { motion, useScroll, useSpring, useTransform } from "motion/react";
import { ArrowDown } from "lucide-react";
import Scene from "./Scene";
import StepCaption, { useActiveStep } from "./StepCaption";
import ProgressRail from "./ProgressRail";
import styles from "./hero.module.css";
import BriefCard from "./cards/BriefCard";
import OfferCards from "./cards/OfferCards";
import ContractCard from "./cards/ContractCard";
import PreviewCard from "./cards/PreviewCard";
import AddendumCard from "./cards/AddendumCard";
import InvoiceCard from "./cards/InvoiceCard";
import EvidenceCard from "./cards/EvidenceCard";
import { poseAt } from "./pose";
import { STEPS } from "./timeline";
import { PoseContext, ProgressContext, usePose } from "./useStageProgress";

export default function SealedHero({ qrSvg }: { qrSvg: string }) {
  const sectionRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start start", "end end"] });
  const p = useSpring(scrollYProgress, { stiffness: 120, damping: 30, mass: 0.4 });
  const pose = useTransform(p, (v) => poseAt(v, "desktop"));
  return (
    <ProgressContext value={p}>
      <PoseContext value={pose}>
        <section ref={sectionRef} aria-labelledby="hero-title" className={`relative h-[550vh] md:h-[700vh] ${styles.hero}`}>
          <div className="sticky top-0 h-svh overflow-hidden">
            <Stage qrSvg={qrSvg} sectionRef={sectionRef} />
          </div>
        </section>
      </PoseContext>
    </ProgressContext>
  );
}

function Stage({ qrSvg, sectionRef }: { qrSvg: string; sectionRef: React.RefObject<HTMLElement | null> }) {
  const step = useActiveStep();
  const hint = usePose((s) => s.hint.opacity);
  return (
    <>
      <p className="sr-only">
        Alur satu proyek di Sealed: {STEPS.map((s, i) => `${i + 1}. ${s.caption}.`).join(" ")}
      </p>
      <Scene>
        <BriefCard />
        <OfferCards />
        <ContractCard />
        <AddendumCard />
        <PreviewCard />
        <InvoiceCard qrSvg={qrSvg} />
        <EvidenceCard />
      </Scene>
      <StepCaption step={step} />
      <div className="absolute bottom-6 left-4 z-10 max-w-sm md:bottom-10 md:left-8">
        <h1 id="hero-title" className="text-2xl font-semibold text-[var(--hero-ink)] md:text-3xl">
          File asli tetap tersegel sampai pembayaran lunas
        </h1>
        <p className="mt-1 text-[var(--hero-ink-muted)]">Semuanya tercatat sebagai bukti.</p>
      </div>
      <motion.p
        className="absolute bottom-6 left-1/2 z-10 hidden -translate-x-1/2 items-center gap-1 text-xs text-[var(--hero-ink-muted)] md:flex"
        style={{ opacity: hint }}
      >
        Scroll untuk mulai <ArrowDown aria-hidden size={14} />
      </motion.p>
      <ProgressRail step={step} sectionRef={sectionRef} />
    </>
  );
}
