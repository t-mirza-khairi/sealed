"use client";

import { motion, useTransform, type MotionValue } from "motion/react";
import { useId, type ReactNode } from "react";

// Stempel tinta karet reusable ("Terkunci", "Lunas"): tepi kasar dan tinta tidak merata lewat filter SVG,
// multiply di atas kertas. Teksnya tetap teks biasa agar terbaca pembaca layar.
export default function InkStamp({
  children,
  transform,
  opacity,
  blur,
  className = "",
}: {
  children: ReactNode;
  transform: MotionValue<string>;
  opacity: MotionValue<number>;
  /** Blur gerak (px) dari pose; hanya > 0 di sekitar momen hantaman. */
  blur: MotionValue<number>;
  className?: string;
}) {
  // useId bisa berisi karakter yang tidak sah di url(#...)
  const id = `ink${useId().replace(/[^\w-]/g, "")}`;
  const filter = useTransform(blur, (b) => `url(#${id}) blur(${b}px)`);
  return (
    <>
      <svg aria-hidden width="0" height="0" className="absolute">
        <filter id={id} x="-10%" y="-20%" width="120%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="grain" />
          <feDisplacementMap in="SourceGraphic" in2="grain" scale="1.8" xChannelSelector="R" yChannelSelector="G" result="rough" />
          <feTurbulence type="fractalNoise" baseFrequency="0.3" numOctaves="1" seed="7" result="blot" />
          {/* alpha = 1.5 − 1.1·noise: tinta pekat di sebagian besar area, menipis di bercak */}
          <feColorMatrix in="blot" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.1 1.5" result="ink" />
          <feComposite in="rough" in2="ink" operator="in" />
        </filter>
      </svg>
      <motion.div
        className={`absolute flex items-center gap-1 whitespace-nowrap rounded-lg border-2 border-[var(--hero-success-border)] font-medium text-[var(--hero-success)] [mix-blend-mode:var(--hero-stamp-blend)] ${className}`}
        style={{ transform, opacity, filter }}
      >
        {children}
      </motion.div>
    </>
  );
}
