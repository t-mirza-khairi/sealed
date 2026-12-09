"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Component, type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { motion, type MotionValue, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from "motion/react";
import { ArrowDown } from "lucide-react";
import { Logo } from "../Logo";
import { ConcentricArcs } from "./ConcentricArcs";
import HeroPosters from "./HeroPosters";
import ProgressRail from "./ProgressRail";
import { useActiveStep } from "./StepCaption";
import styles from "./hero.module.css";
import { HERO_COPY, INTRO_SCROLL_THRESHOLD, heroOverlayStateAt } from "./heroOverlay";
import { type PoseVariant } from "./pose";
import { detectWebGLSupport, resolveHeroDisplayMode } from "./posters";
import { STEPS } from "./timeline";
import { ProgressContext } from "./useStageProgress";

const HeroCanvas = dynamic(() => import("./three/HeroCanvas"), { ssr: false });

class CanvasErrorBoundary extends Component<
  { onError: () => void; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

const DESKTOP_QUERY = "(min-width: 768px)";

function subscribeDesktop(onChange: () => void) {
  const mql = window.matchMedia(DESKTOP_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

const getPoseVariant = (): PoseVariant => (window.matchMedia(DESKTOP_QUERY).matches ? "desktop" : "mobile");
const getServerPoseVariant = (): PoseVariant => "desktop";

export default function SealedHero({
  qrDataUrl,
  srSummary,
}: {
  qrDataUrl: string;
  srSummary: string;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0 });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start start", "end end"] });
  const reduce = useReducedMotion();
  const layout = useSyncExternalStore(subscribeDesktop, getPoseVariant, getServerPoseVariant);
  // Progress langsung dari scroll: Lenis sudah menghaluskannya, spring kedua hanya membuat adegan tertinggal.
  const p = scrollYProgress;
  const variant: PoseVariant = reduce ? "reduced" : layout;

  return (
    <ProgressContext value={p}>
      <div className={`min-h-svh bg-[var(--hero-desk-base)] ${styles.hero}`}>
        <section ref={sectionRef} aria-labelledby="hero-title" className="relative h-[550vh] md:h-[700vh]">
          <div className="sticky top-0 h-svh overflow-hidden bg-[var(--hero-desk-base)]">
            <p className="sr-only">{srSummary}</p>
            <ConcentricArcs align="right" className="absolute inset-0" opacity={0.78} />
            <Stage
              p={p}
              variant={variant}
              reduceMotion={reduce}
              inView={inView}
              qrDataUrl={qrDataUrl}
              sectionRef={sectionRef}
            />
          </div>
          {/* Gradasi penyambung mulus ke outro agar tidak ada garis potong horizontal keras. */}
          <div aria-hidden className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 h-40 ${styles.heroExitMask}`} />
        </section>

        {/* Outro non-escrow: kartu putih terpusat di atas lengkung konsentris teal, selaras dengan /login. */}
        <section
          aria-labelledby="outro-title"
          className="relative overflow-hidden bg-[var(--hero-desk-base)] px-4 py-20 md:px-8 md:py-28"
        >
          <ConcentricArcs align="center" className="absolute inset-0" opacity={0.45} />
          <div aria-hidden className={`pointer-events-none absolute inset-x-0 top-0 z-[5] h-40 ${styles.outroEntryMask}`} />
          <div className={`relative z-10 mx-auto max-w-2xl p-8 text-center md:p-14 ${styles.elevatedCard}`}>
            <div className="mx-auto mb-4 flex justify-center">
              <Logo className="text-xl text-[var(--hero-ink)]" />
            </div>
            <h2
              id="outro-title"
              className="text-balance text-2xl font-semibold tracking-[-0.02em] text-[var(--hero-ink)] md:text-4xl"
            >
              {HERO_COPY.outroTitle}
            </h2>
            <p className="mx-auto mt-3 max-w-[46ch] text-pretty text-sm leading-relaxed text-[var(--hero-ink-secondary)] md:text-base">
              {HERO_COPY.outroBody}
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link href="/register" className={styles.btnPrimaryPill}>
                Daftar
              </Link>
              <Link href="/login" className={styles.btnSecondaryPill}>
                Masuk
              </Link>
            </div>
            <p className="mt-5 text-xs text-[var(--hero-ink-muted)]">{HERO_COPY.outroClientNote}</p>
          </div>
        </section>
      </div>
    </ProgressContext>
  );
}

function Stage({
  p,
  variant,
  reduceMotion,
  inView,
  qrDataUrl,
  sectionRef,
}: {
  p: MotionValue<number>;
  variant: PoseVariant;
  reduceMotion: boolean | null;
  inView: boolean;
  qrDataUrl: string;
  sectionRef: React.RefObject<HTMLElement | null>;
}) {
  const step = useActiveStep();
  const isReduced = reduceMotion === true;
  const [scrolledPastIntro, setScrolledPastIntro] = useState(() => p.get() > INTRO_SCROLL_THRESHOLD);
  const [webglSupported, setWebglSupported] = useState<boolean | null>(null);
  const [canvasReady, setCanvasReady] = useState(false);

  useEffect(() => {
    setWebglSupported(detectWebGLSupport());
  }, []);

  useMotionValueEvent(p, "change", (v) => {
    const passed = v > INTRO_SCROLL_THRESHOLD;
    setScrolledPastIntro((prev) => (prev === passed ? prev : passed));
  });

  const introOpacity = useTransform(p, (v) => heroOverlayStateAt(v, isReduced).introOpacity);
  const cardX = useTransform(p, (v) => heroOverlayStateAt(v, isReduced).desktopCardX);
  const mobileIntroY = useTransform(p, (v) => heroOverlayStateAt(v, isReduced).mobileIntroY);
  const hudOpacity = useTransform(p, (v) => heroOverlayStateAt(v, isReduced).hudOpacity);
  const hudY = useTransform(p, (v) => heroOverlayStateAt(v, isReduced).hudY);

  const { mountCanvas, showPosters, preloadAllPosters } = resolveHeroDisplayMode({
    reduceMotion,
    webglSupported,
    canvasReady,
  });

  return (
    <>
      <div aria-hidden className="absolute inset-0">
        {showPosters && <HeroPosters step={preloadAllPosters ? step : 0} preloadAll={preloadAllPosters} />}
        {mountCanvas && (
          <CanvasErrorBoundary
            onError={() => {
              setWebglSupported(false);
              setCanvasReady(false);
            }}
          >
            <HeroCanvas
              progress={p}
              variant={variant}
              inView={inView}
              qrDataUrl={qrDataUrl}
              visible={canvasReady}
              onReady={() => setCanvasReady(true)}
            />
          </CanvasErrorBoundary>
        )}
      </div>

      {/* DESKTOP: Kartu intro putih ringkas terpusat vertikal di kiri, meluncur keluar dengan inert saat scroll. */}
      <motion.div
        style={{ opacity: introOpacity, x: cardX }}
        inert={scrolledPastIntro ? true : undefined}
        aria-hidden={scrolledPastIntro}
        className={`absolute left-8 top-1/2 z-20 hidden w-[min(432px,37vw)] -translate-y-1/2 md:block ${
          scrolledPastIntro ? "pointer-events-none" : ""
        }`}
      >
        <div className={`flex flex-col gap-6 p-9 lg:p-10 ${styles.elevatedCard}`}>
          <Logo className="text-2xl text-[var(--hero-ink)]" />

          <div>
            <h1
              id="hero-title"
              className="text-balance text-[2.2rem] font-semibold leading-[1.09] tracking-[-0.028em] text-[var(--hero-ink)] lg:text-[2.55rem]"
            >
              {HERO_COPY.title}
            </h1>
            <p className="mt-3.5 text-pretty text-[0.95rem] leading-relaxed text-[var(--hero-ink-secondary)]">
              {HERO_COPY.desktopSubtitle}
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

          <div className="space-y-2.5 border-t border-[var(--hero-paper-edge)] pt-4">
            <p className="text-pretty text-xs leading-relaxed text-[var(--hero-ink-muted)]">
              {HERO_COPY.clientNoteShort}
            </p>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--hero-ai-ink)]">
              {HERO_COPY.desktopScrollHint} <ArrowDown size={13} aria-hidden />
            </p>
          </div>
        </div>
      </motion.div>

      {/* MOBILE: Kanopi atas terang yang menciut saat scroll agar kartu Brief & cerita bebas halangan di tengah meja. */}
      <motion.div
        style={{ opacity: introOpacity, y: mobileIntroY }}
        inert={scrolledPastIntro ? true : undefined}
        aria-hidden={scrolledPastIntro}
        className={`absolute inset-x-0 top-0 z-20 px-4 pb-8 pt-4 md:hidden ${styles.topStudioCanopy} ${
          scrolledPastIntro ? "pointer-events-none" : ""
        }`}
      >
        <Logo className="text-xl text-[var(--hero-ink)]" />
        <h1 className="mt-3 text-balance text-[1.65rem] font-semibold leading-[1.1] tracking-[-0.025em] text-[var(--hero-ink)]">
          {HERO_COPY.title}
        </h1>
        <p className="mt-2 max-w-[42ch] text-pretty text-xs leading-relaxed text-[var(--hero-ink-secondary)]">
          {HERO_COPY.mobileSubtitle}
        </p>
        <p className="mt-1.5 text-pretty text-xs text-[var(--hero-ink-muted)]">{HERO_COPY.clientNoteShort}</p>
        <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[var(--hero-cta-bg-active)]">
          {HERO_COPY.mobileScrollHint} <ArrowDown size={13} aria-hidden />
        </p>
      </motion.div>

      {/* MOBILE: Bar CTA pill Daftar/Masuk (min-h-[46px]) selalu terjangkau di zona jempol bawah. */}
      <div className="absolute inset-x-4 bottom-5 z-20 flex gap-2.5 pb-[env(safe-area-inset-bottom)] md:hidden">
        <Link href="/register" className={`${styles.btnPrimaryPill} flex-1`}>
          Daftar
        </Link>
        <Link href="/login" className={`${styles.btnSecondaryPill} flex-1 bg-white/95 backdrop-blur-sm`}>
          Masuk
        </Link>
      </div>

      {/* HUD atas ringkas yang menggantikan intro setelah scroll melewati ambang, bebas ghost focus. */}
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
          className="flex min-w-0 items-center gap-3 rounded-full border border-[var(--hero-paper-border)] bg-white/94 py-2 pl-4 pr-5 shadow-sm backdrop-blur-md"
        >
          <Logo className="shrink-0 text-lg text-[var(--hero-ink)]" />
          <span className="h-4 w-px bg-[var(--hero-paper-edge)]" aria-hidden />
          <div className="min-w-0">
            <p className="flex items-baseline gap-1.5 truncate text-xs font-semibold text-[var(--hero-ink)] sm:text-sm">
              <span className="inline-block min-w-[4.2ch] shrink-0 tabular-nums text-[var(--hero-ai-ink)]">
                {step + 1}/{STEPS.length}
              </span>
              <span className="truncate">{STEPS[step].caption}</span>
            </p>
            <p className="hidden truncate text-xs text-[var(--hero-ink-muted)] lg:block">{STEPS[step].note}</p>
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

      {/* Rail tahap vertikal kanan (desktop saja; focusable hanya setelah HUD tampil). */}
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
