"use client";

// THROWAWAY PROTOTYPE — Lapisan panggung 3D dengan kartu statis Light Mode untuk reduced-motion/tanpa WebGL, deteksi WebGL, dan ErrorBoundary.

import dynamic from "next/dynamic";
import { Component, type ReactNode, useEffect, useState } from "react";
import { type MotionValue, useReducedMotion } from "motion/react";
import { type PoseVariant } from "@/components/sealed-hero/pose";
import { detectWebGLSupport, resolveHeroDisplayMode } from "@/components/sealed-hero/posters";
import { STEPS } from "@/components/sealed-hero/timeline";
import { type HeroVariantId } from "./prototypeHeroTheme";

const PrototypeHeroCanvas = dynamic(() => import("./PrototypeHeroCanvas"), { ssr: false });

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

export function PrototypeStageLayer({
  progress,
  poseVariant,
  variantId,
  step,
  inView,
  qrDataUrl,
}: {
  progress: MotionValue<number>;
  poseVariant: PoseVariant;
  variantId: HeroVariantId;
  step: number;
  inView: boolean;
  qrDataUrl: string;
}) {
  const reduceMotion = useReducedMotion();
  const [webglSupported, setWebglSupported] = useState<boolean | null>(null);
  const [canvasReady, setCanvasReady] = useState(false);

  useEffect(() => {
    setWebglSupported(detectWebGLSupport());
  }, []);

  const { mountCanvas, preloadAllPosters } = resolveHeroDisplayMode({
    reduceMotion,
    webglSupported,
    canvasReady,
  });

  const idx = Math.max(0, Math.min(STEPS.length - 1, step));
  const currentStep = STEPS[idx];

  return (
    <div aria-hidden className="absolute inset-0">
      {preloadAllPosters && (
        <div
          className={`pointer-events-none flex size-full items-center justify-center px-6 ${
            variantId === "B" && step === 0 ? "md:pl-[min(480px,42vw)] md:pr-8" : ""
          }`}
        >
          <div className="w-full max-w-md rounded-[20px] border border-[#d2d2d7] bg-[#ffffff] p-6 shadow-sm">
            <p className="text-xs font-semibold tabular-nums text-[#11786c]">
              {idx + 1}/{STEPS.length}
            </p>
            <p className="mt-1.5 text-lg font-semibold tracking-[-0.015em] text-[#1d1d1f]">
              {currentStep.caption}
            </p>
            <p className="mt-2 text-pretty text-sm leading-relaxed text-[#48484d]">
              {currentStep.note}
            </p>
          </div>
        </div>
      )}
      {mountCanvas && (
        <CanvasErrorBoundary
          onError={() => {
            setWebglSupported(false);
            setCanvasReady(false);
          }}
        >
          <PrototypeHeroCanvas
            progress={progress}
            poseVariant={poseVariant}
            variantId={variantId}
            inView={inView}
            qrDataUrl={qrDataUrl}
            visible={canvasReady}
            onReady={() => setCanvasReady(true)}
          />
        </CanvasErrorBoundary>
      )}
    </div>
  );
}
