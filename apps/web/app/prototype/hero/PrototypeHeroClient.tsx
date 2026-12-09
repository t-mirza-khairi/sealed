"use client";

// THROWAWAY PROTOTYPE — Pengalih varian hero 3D (`/prototype/hero?variant=B|C|A`), default ke pilihan kelompok (B & C).

import { useCallback, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { useReducedMotion } from "motion/react";
import {
  PrototypeSwitcher,
  type PrototypeVariantOption,
} from "@/components/prototype/PrototypeSwitcher";
import { type PoseVariant } from "@/components/sealed-hero/pose";
import { VariantA } from "./VariantA";
import { VariantB } from "./VariantB";
import { VariantC } from "./VariantC";

const VARIANTS: PrototypeVariantOption[] = [
  { key: "B", name: "Split Galeri" },
  { key: "C", name: "Meja Flat-Lay & Bar Atas" },
  { key: "A", name: "Studio Meja Miring" },
];

const DESKTOP_QUERY = "(min-width: 768px)";

function subscribeDesktop(onChange: () => void) {
  const mql = window.matchMedia(DESKTOP_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}
const getPoseVariant = (): PoseVariant => (window.matchMedia(DESKTOP_QUERY).matches ? "desktop" : "mobile");
const getServerPoseVariant = (): PoseVariant => "desktop";

export function PrototypeHeroClient({ qrDataUrl, srSummary }: { qrDataUrl: string; srSummary: string }) {
  const searchParams = useSearchParams();
  const rawVariant = (searchParams.get("variant") ?? "B").toUpperCase();
  const currentVariant = VARIANTS.some((v) => v.key === rawVariant) ? rawVariant : "B";

  const reduce = useReducedMotion();
  const layout = useSyncExternalStore(subscribeDesktop, getPoseVariant, getServerPoseVariant);
  const poseVariant: PoseVariant = reduce ? "reduced" : layout;

  const [stateSummary, setStateSummary] = useState("1/11 · p=0.00 · Di atas meja");
  const handleStateChange = useCallback((summary: string) => {
    setStateSummary(summary);
  }, []);

  return (
    <>
      {currentVariant === "B" && (
        <VariantB qrDataUrl={qrDataUrl} srSummary={srSummary} poseVariant={poseVariant} onStateChange={handleStateChange} />
      )}
      {currentVariant === "C" && (
        <VariantC qrDataUrl={qrDataUrl} srSummary={srSummary} poseVariant={poseVariant} onStateChange={handleStateChange} />
      )}
      {currentVariant === "A" && (
        <VariantA qrDataUrl={qrDataUrl} srSummary={srSummary} poseVariant={poseVariant} onStateChange={handleStateChange} />
      )}

      <PrototypeSwitcher variants={VARIANTS} current={currentVariant} stateSummary={stateSummary} />
    </>
  );
}
