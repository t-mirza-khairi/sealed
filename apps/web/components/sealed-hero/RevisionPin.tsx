"use client";

import { motion } from "motion/react";
import { toTransform } from "./pose";
import { usePose } from "./useStageProgress";

const SPOT = "absolute left-[62%] top-[30%]";

// Pin satu Permintaan Klien di preview: kepala bulat mengilap dengan jarum, bayangan di kertas.
export default function RevisionPin() {
  const transform = usePose((s) => toTransform(s.pin));
  const opacity = usePose((s) => s.pin.opacity);
  const shadowTransform = usePose(({ pin: { shadow } }) => {
    return `translate(${shadow.offsetX}px, ${shadow.offsetY}px) scale(${1 + shadow.spread / 6})`;
  });
  const shadowFilter = usePose((s) => `blur(${s.pin.shadow.blur}px)`);
  const shadowOpacity = usePose((s) => s.pin.shadow.opacity);
  return (
    <>
      <motion.div
        aria-hidden
        className={`${SPOT} -m-[6px] size-[12px] rounded-full bg-[#1c1917]`}
        style={{ transform: shadowTransform, filter: shadowFilter, opacity: shadowOpacity }}
      />
      <motion.div
        aria-hidden
        className={`${SPOT} size-0 [transform-style:preserve-3d]`}
        style={{ transform, opacity }}
      >
        {/* Jarum tegak dari kertas (z −6) sampai bawah kepala (z +12). */}
        <div className="absolute -left-px top-0 h-[18px] w-[2px] origin-top bg-gradient-to-r from-stone-300 via-stone-100 to-stone-500 [transform:translateZ(-6px)_rotateX(90deg)]" />
        <div className="absolute -left-[9px] -top-[9px] size-[18px] rounded-full bg-[radial-gradient(circle_at_34%_30%,#ffffff_0,#C9C4F5_12%,#7F77DD_32%,#534AB7_62%,#2A2468_100%)] shadow-[inset_-2px_-3px_4px_rgba(20,16,60,0.45)] [transform:translateZ(12px)]" />
      </motion.div>
    </>
  );
}
