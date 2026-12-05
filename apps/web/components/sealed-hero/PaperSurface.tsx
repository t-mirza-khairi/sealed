"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import styles from "./hero.module.css";
import {
  KEY_LIGHT,
  toDofFilter,
  toShadowFilter,
  toShadowTransform,
  toSheenTransform,
  toTransform,
  type CardBox,
  type ElementPose,
  type ScenePose,
} from "./pose";
import { usePose, useWillChange } from "./useStageProgress";

const CONTACT_SHADOW_TRANSFORM = `translate3d(${((-KEY_LIGHT.x / KEY_LIGHT.z) * 1.5).toFixed(1)}px, ${((-KEY_LIGHT.y / KEY_LIGHT.z) * 1.5).toFixed(1)}px, -3.5px)`;

// Kartu kertas fisik: bayangan berlapis dari ketinggian z, contact shadow di meja, ketebalan sisi 3px,
// serat halus feTurbulence, sheen mengikuti sudut terhadap cahaya, dan blur DoF.
export default function PaperSurface({
  box,
  pose,
  className = "",
  backfaceHidden = false,
  children,
}: {
  box: CardBox;
  pose: (s: ScenePose) => ElementPose;
  className?: string;
  backfaceHidden?: boolean;
  children?: ReactNode;
}) {
  const transform = usePose((s) => toTransform(pose(s)));
  const opacity = usePose((s) => pose(s).opacity);
  const filter = usePose((s) => toDofFilter(pose(s)));
  const willChange = useWillChange(pose);

  const shadowTransform = usePose((s) => toShadowTransform(pose(s).shadow));
  const shadowOpacity = usePose((s) => pose(s).shadow.opacity);
  const shadowFilter = usePose((s) => toShadowFilter(pose(s).shadow));
  const contactOpacity = usePose((s) => pose(s).shadow.contactOpacity * 0.28);
  const sheen = usePose((s) => toSheenTransform(pose(s), s.camera));

  const backfaceClass = backfaceHidden ? "[backface-visibility:hidden]" : "";

  return (
    <motion.div
      className={`absolute rounded-xl [transform-style:preserve-3d] ${backfaceClass}`}
      style={{ ...box, transform, opacity, filter, willChange }}
    >
      <motion.div
        aria-hidden
        className={`pointer-events-none absolute inset-0 rounded-[inherit] bg-[var(--hero-shadow-color)] ${backfaceClass}`}
        style={{ transform: shadowTransform, opacity: shadowOpacity, filter: shadowFilter }}
      />
      <motion.div
        aria-hidden
        className={`pointer-events-none absolute inset-0 rounded-[inherit] bg-[var(--hero-shadow-color)] ${backfaceClass}`}
        style={{ transform: CONTACT_SHADOW_TRANSFORM, opacity: contactOpacity, filter: "blur(1.5px)" }}
      />
      <div
        aria-hidden
        className={`pointer-events-none absolute inset-0 rounded-[inherit] bg-[var(--hero-paper-edge-deep)] [transform:translateZ(-3px)] ${backfaceClass}`}
      />
      <div
        aria-hidden
        className={`pointer-events-none absolute inset-0 rounded-[inherit] bg-[var(--hero-paper-edge)] [transform:translateZ(-1.5px)] ${backfaceClass}`}
      />
      <div
        className={`relative size-full rounded-[inherit] text-[var(--hero-card-ink)] [transform-style:preserve-3d] ${backfaceClass} ${styles.paperFace}`}
      >
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
          <div className={`absolute inset-0 ${styles.paperGrain}`} />
          <motion.div className={`absolute ${styles.paperSheen}`} style={{ transform: sheen }} />
        </div>
        <div className={`relative size-full [transform-style:preserve-3d] ${backfaceClass} ${className}`}>{children}</div>
      </div>
    </motion.div>
  );
}
