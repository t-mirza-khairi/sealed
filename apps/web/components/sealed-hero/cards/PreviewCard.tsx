"use client";

import { motion } from "motion/react";
import { Coffee, Download } from "lucide-react";
import AiChip from "../AiChip";
import PaperSurface from "../PaperSurface";
import RevisionPin from "../RevisionPin";
import WaxSeal from "../WaxSeal";
import { toTransform } from "../pose";
import { usePose } from "../useStageProgress";

// Noise tipis untuk tinta cetak: alpha berbintik sekitar 0.4–1, diulang sebagai mask.
const INK_NOISE = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='96' height='96'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1.6 1.55'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>",
)}")`;

export default function PreviewCard() {
  const transform = usePose((s) => toTransform(s.preview));
  const opacity = usePose((s) => s.preview.opacity);
  const watermark = usePose((s) => s.watermark.opacity);
  const watermarkFilter = usePose((s) => `blur(${s.watermark.blur}px)`);
  const pillTransform = usePose((s) => `translateX(-50%) ${toTransform(s.openPill)}`);
  const pillOpacity = usePose((s) => s.openPill.opacity);
  return (
    <PaperSurface box={{ left: 0, top: 0, width: 300, height: 300 }} style={{ transform, opacity }}>
      <div className="absolute inset-[18px_18px_52px] flex flex-col items-center justify-center gap-1.5 overflow-hidden rounded-lg bg-[#FAECE7]">
        <Coffee aria-hidden size={56} className="text-[#993C1D]" />
        <p className="text-lg font-medium text-[#712B13]">Kopi Senja</p>
        <motion.p
          aria-hidden
          className="absolute inset-0 flex rotate-[-24deg] items-center justify-center text-3xl font-medium tracking-[6px] text-[#993C1D] mix-blend-multiply"
          style={{ opacity: watermark, filter: watermarkFilter, maskImage: INK_NOISE, WebkitMaskImage: INK_NOISE }}
        >
          PREVIEW
        </motion.p>
      </div>
      <p className="absolute inset-x-[18px] bottom-3.5 flex justify-between text-xs text-stone-600">
        <span>logo-final.png</span>
        <span>Milestone 2</span>
      </p>
      <RevisionPin />
      <AiChip />
      <WaxSeal />
      <motion.p
        className="absolute -bottom-[46px] left-1/2 flex items-center gap-1 whitespace-nowrap rounded-full border border-[#97C459] bg-[#EAF3DE] px-3.5 py-1.5 text-[13px] text-[#27500A]"
        style={{ transform: pillTransform, opacity: pillOpacity }}
      >
        <Download aria-hidden size={14} /> File asli terbuka
      </motion.p>
    </PaperSurface>
  );
}
