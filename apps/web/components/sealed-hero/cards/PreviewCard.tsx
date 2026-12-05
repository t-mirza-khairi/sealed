"use client";

import { motion } from "motion/react";
import { Coffee, Download } from "lucide-react";
import AiChip from "../AiChip";
import PaperSurface from "../PaperSurface";
import RevisionPin from "../RevisionPin";
import WaxSeal from "../WaxSeal";
import { RANGES as R, at, lerp } from "../timeline";
import { useStage } from "../useStageProgress";

export default function PreviewCard() {
  const transform = useStage((p) => `translateZ(${lerp(-220, 0, at(p, R.preview.in)) + lerp(0, 20, at(p, R.preview.forward))}px)`);
  const opacity = useStage((p) => at(p, R.preview.in));
  const watermark = useStage((p) => lerp(0.28, 0, at(p, R.watermark.fade)));
  const pillTransform = useStage((p) => `translateX(-50%) translateZ(60px) translateY(${lerp(10, 0, at(p, R.openPill.in))}px)`);
  const pillOpacity = useStage((p) => at(p, R.openPill.in) * (1 - at(p, R.openPill.out)));
  return (
    <PaperSurface box={{ left: 0, top: 0, width: 300, height: 300 }} style={{ transform, opacity }}>
      <div className="absolute inset-[18px_18px_52px] flex flex-col items-center justify-center gap-1.5 overflow-hidden rounded-lg bg-[#FAECE7]">
        <Coffee aria-hidden size={56} className="text-[#993C1D]" />
        <p className="text-lg font-medium text-[#712B13]">Kopi Senja</p>
        <motion.p
          aria-hidden
          className="absolute inset-0 flex rotate-[-24deg] items-center justify-center text-3xl font-medium tracking-[6px] text-[#993C1D]"
          style={{ opacity: watermark }}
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
