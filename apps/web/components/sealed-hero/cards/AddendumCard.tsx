"use client";

import { motion } from "motion/react";
import { Check } from "lucide-react";
import PaperSurface from "../PaperSurface";
import { CARD_BOXES } from "../pose";
import { usePose } from "../useStageProgress";

export default function AddendumCard() {
  const approved = usePose((s) => s.addendum.approvedOpacity);
  return (
    <PaperSurface box={CARD_BOXES.addendum} pose={(s) => s.addendum} className="p-3">
      <p className="text-xs text-[var(--hero-card-muted)]">Addendum #1</p>
      <p className="mt-0.5 text-sm font-medium">Desain stiker</p>
      <p className="mt-1 text-xs text-[var(--hero-card-muted)]">+ Rp150.000</p>
      <motion.p className="mt-2 flex items-center gap-1 text-xs text-[var(--hero-success-deep)]" style={{ opacity: approved }}>
        <Check aria-hidden size={14} /> Disetujui Klien
      </motion.p>
    </PaperSurface>
  );
}
