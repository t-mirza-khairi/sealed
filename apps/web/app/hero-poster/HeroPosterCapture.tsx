"use client";

import { useLayoutEffect } from "react";
import { useMotionValue } from "motion/react";
import HeroCanvas from "@/components/sealed-hero/three/HeroCanvas";
import styles from "@/components/sealed-hero/hero.module.css";
import { posterProgressForStep } from "@/components/sealed-hero/posters";

declare global {
  interface Window {
    __heroPosterReady?: boolean;
  }
}

export default function HeroPosterCapture({
  step,
  variant,
  qrDataUrl,
}: {
  step: number;
  variant: "desktop" | "mobile";
  qrDataUrl: string;
}) {
  const p = useMotionValue(posterProgressForStep(step));

  useLayoutEffect(() => {
    window.__heroPosterReady = false;
    // Transparankan html/body agar Page.captureScreenshot({ omitBackground: true }) menghasilkan alpha bersih.
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
  }, [step]);

  return (
    <div className={`relative h-screen w-screen overflow-hidden bg-transparent ${styles.hero}`}>
      <HeroCanvas
        progress={p}
        variant={variant}
        inView
        qrDataUrl={qrDataUrl}
        preserveDrawingBuffer
        onReady={() => {
          window.__heroPosterReady = true;
        }}
      />
    </div>
  );
}
