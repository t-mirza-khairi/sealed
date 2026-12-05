"use client";

import { FileBadge } from "lucide-react";
import PaperSurface from "../PaperSurface";
import { RANGES as R, at, lerp } from "../timeline";
import { useStage } from "../useStageProgress";

export default function EvidenceCard() {
  const transform = useStage((p) => {
    const b = at(p, R.evidence.in);
    return `translateZ(${lerp(-40, 70, b)}px) translateY(${lerp(60, 0, b)}px)`;
  });
  const opacity = useStage((p) => at(p, R.evidence.in));
  return (
    <PaperSurface
      box={{ left: 50, top: 330, width: 200, height: 64 }}
      style={{ transform, opacity }}
      className="flex items-center gap-2.5 px-3 py-2.5"
    >
      <FileBadge aria-hidden size={24} className="text-stone-600" />
      <div>
        <p className="text-sm font-medium">Paket Bukti</p>
        <p className="text-xs text-stone-600">Kontrak, Addendum, Pembayaran</p>
      </div>
    </PaperSurface>
  );
}
