"use client";

// THROWAWAY PROTOTYPE — Lapisan panggung 3D dengan jalur cadangan poster WebP terang, deteksi WebGL, dan ErrorBoundary.

import dynamic from "next/dynamic";
import { Component, type ReactNode, useEffect, useState } from "react";
import { type MotionValue, useReducedMotion } from "motion/react";
import HeroPosters from "@/components/sealed-hero/HeroPosters";
import { type PoseVariant } from "@/components/sealed-hero/pose";
import { detectWebGLSupport, resolveHeroDisplayMode } from "@/components/sealed-hero/posters";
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

  const { mountCanvas, showPosters, preloadAllPosters } = resolveHeroDisplayMode({
    reduceMotion,
    webglSupported,
    canvasReady,
  });

  return (
    <div aria-hidden className="absolute inset-0">
      {showPosters && (
        <HeroPosters step={preloadAllPosters ? step : 0} preloadAll={preloadAllPosters} forceTheme="light" />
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
