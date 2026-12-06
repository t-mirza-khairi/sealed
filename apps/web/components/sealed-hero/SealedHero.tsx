"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Component, type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { motion, type MotionValue, useReducedMotion, useScroll, useTransform } from "motion/react";
import { ArrowDown } from "lucide-react";
import HeroPosters from "./HeroPosters";
import StepCaption, { useActiveStep } from "./StepCaption";
import ProgressRail from "./ProgressRail";
import { Logo } from "../Logo";
import styles from "./hero.module.css";
import { type PoseVariant } from "./pose";
import { detectWebGLSupport, resolveHeroDisplayMode } from "./posters";
import { RANGES, at } from "./timeline";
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

// Satu warna per babak cerita: Brief (gabus), Kontrak & preview (biru), Revisi & Addendum (amber), Tagihan sampai Paket Bukti (hijau).
const WASH_STOPS = [0, 0.15, 0.2, 0.36, 0.4, 0.62, 0.68, 1];
const CORK = "rgb(196, 147, 92)";
const BLUE = "rgb(0, 122, 255)";
const AMBER = "rgb(255, 159, 10)";
const GREEN = "rgb(52, 199, 89)";
const WASH_COLORS = [CORK, CORK, BLUE, BLUE, AMBER, AMBER, GREEN, GREEN];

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
      <section ref={sectionRef} aria-labelledby="hero-title" className={`relative h-[550vh] md:h-[700vh] ${styles.hero}`}>
        <div className="sticky top-0 h-svh overflow-hidden">
          <p className="sr-only">{srSummary}</p>
          <Stage
            p={p}
            variant={variant}
            reduceMotion={reduce}
            inView={inView}
            qrDataUrl={qrDataUrl}
            sectionRef={sectionRef}
          />
        </div>
      </section>
      {/* Penutup di meja yang sama: cerita berakhir di atas meja, bukan dipotong ke lembar putih. */}
      <section aria-labelledby="outro-title" className={`relative ${styles.hero} ${styles.desk}`}>
        {/* Vignette dicerminkan: tepi atasnya sama dengan tepi bawah vignette hero (keduanya setinggi layar), jadi tanpa garis sambung. */}
        <div aria-hidden className={`pointer-events-none absolute inset-0 -scale-y-100 ${styles.vignette}`} />
        <div className="relative mx-auto flex min-h-svh max-w-2xl flex-col items-start justify-center gap-3 px-4 py-16 md:px-8">
          <h2 id="outro-title" className="text-2xl font-semibold text-[var(--hero-ink)] md:text-3xl">
            Mulai proyek pertamamu
          </h2>
          <p className="text-[var(--hero-ink-muted)]">
            Sealed menjaga kesepakatan Freelancer dan Klien dari Brief sampai lunas.
          </p>
          <AuthLinks className="mt-3 flex" />
        </div>
      </section>
    </ProgressContext>
  );
}

const linkBase =
  "inline-flex h-11 items-center rounded-lg px-5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hero-ink)]";

function AuthLinks({ className = "" }: { className?: string }) {
  return (
    <p className={`gap-3 ${className}`}>
      <Link href="/register" className={`${linkBase} bg-[var(--hero-ink)] text-[var(--hero-desk-base)] hover:bg-[var(--hero-ink-muted)]`}>
        Daftar
      </Link>
      <Link
        href="/login"
        className={`${linkBase} border border-[var(--hero-ink-muted)] text-[var(--hero-ink)] hover:bg-[var(--hero-rail-track)]`}
      >
        Masuk
      </Link>
    </p>
  );
}

function ScrollHint({ hint, className = "flex" }: { hint: MotionValue<number>; className?: string }) {
  return (
    <motion.p className={`items-center gap-1 text-xs text-[var(--hero-ink-muted)] ${className}`} style={{ opacity: hint }}>
      Scroll untuk mulai <ArrowDown aria-hidden size={14} />
    </motion.p>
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
  const hint = useTransform(p, (v) => 1 - at(v, RANGES.hint.out));
  const washColor = useTransform(p, WASH_STOPS, WASH_COLORS);
  const wash = useTransform(washColor, (c) => `radial-gradient(ellipse 60% 55% at 58% 48%, ${c} 0%, transparent 72%)`);
  const [webglSupported, setWebglSupported] = useState<boolean | null>(null);
  const [canvasReady, setCanvasReady] = useState(false);

  useEffect(() => {
    setWebglSupported(detectWebGLSupport());
  }, []);

  const { mountCanvas, showPosters, preloadAllPosters } = resolveHeroDisplayMode({
    reduceMotion,
    webglSupported,
    canvasReady,
  });

  return (
    <>
      <div aria-hidden className={`absolute inset-0 ${styles.desk}`}>
        <div aria-hidden className={`pointer-events-none absolute inset-0 ${styles.keyLight}`} />
        <motion.div aria-hidden className={`pointer-events-none absolute inset-0 ${styles.wash}`} style={{ background: wash }} />
        <div aria-hidden className={`pointer-events-none absolute inset-0 ${styles.vignette}`} />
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
      <Logo className="absolute left-4 top-4 z-10 text-xl text-[var(--hero-ink)] md:left-8 md:top-6 md:text-2xl" />
      <StepCaption step={step} />
      {/* Desktop: headline hanya di layar pertama; setelah cerita jalan ia memudar agar tidak menutupi adegan. */}
      <div
        className={`absolute bottom-6 left-4 right-4 z-10 max-w-md transition-opacity duration-500 motion-reduce:transition-none md:bottom-10 md:left-8 md:right-auto md:max-w-xl ${
          step === 0 ? "" : "md:pointer-events-none md:opacity-0"
        }`}
      >
        <h1
          id="hero-title"
          className="text-balance text-[2rem] font-semibold leading-[1.08] tracking-[-0.025em] text-[var(--hero-ink)] md:text-5xl"
        >
          File asli tetap tersegel sampai pembayaran lunas
        </h1>
        {/* Kalimat manfaat hanya di layar pertama; setelah cerita jalan ia menutup agar headline tidak menimpa kartu akhir. */}
        <div
          className={`grid transition-[grid-template-rows,opacity] duration-500 ease-out motion-reduce:transition-none ${
            step === 0 ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
          }`}
        >
          <p className="max-w-[46ch] overflow-hidden text-pretty text-[var(--hero-ink-muted)] md:text-lg">
            <span className="block pt-3">
              Freelancer tak perlu lagi menyerahkan file sebelum dibayar, dan setiap kesepakatan dengan Klien tercatat
              sebagai bukti.
            </span>
          </p>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3 md:hidden">
          <AuthLinks className="flex" />
          <ScrollHint hint={hint} />
        </div>
      </div>
      <ScrollHint
        hint={hint}
        className="absolute bottom-6 left-1/2 z-10 hidden -translate-x-1/2 md:flex"
      />
      {/* Desktop: CTA di kanan atas agar blok headline tidak naik ke area kartu akhir. */}
      <AuthLinks className="absolute right-6 top-6 z-10 hidden md:flex" />
      <ProgressRail step={step} sectionRef={sectionRef} />
    </>
  );
}
