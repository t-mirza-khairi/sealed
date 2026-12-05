"use client";

import { motion } from "motion/react";
import { Check } from "lucide-react";
import PaperSurface from "../PaperSurface";
import { toTransform } from "../pose";
import { usePose } from "../useStageProgress";

export default function AddendumCard() {
  const transform = usePose((s) => toTransform(s.addendum));
  const opacity = usePose((s) => s.addendum.opacity);
  const approved = usePose((s) => s.addendum.approvedOpacity);
  return (
    <PaperSurface box={{ left: -150, top: 190, width: 170, height: 96 }} style={{ transform, opacity }} className="p-3">
      <p className="text-xs text-stone-600">Addendum #1</p>
      <p className="mt-0.5 text-sm font-medium">Desain stiker</p>
      <p className="mt-1 text-xs text-stone-600">+ Rp150.000</p>
      <motion.p className="mt-2 flex items-center gap-1 text-xs text-[#27500A]" style={{ opacity: approved }}>
        <Check aria-hidden size={14} /> Disetujui Klien
      </motion.p>
    </PaperSurface>
  );
}
