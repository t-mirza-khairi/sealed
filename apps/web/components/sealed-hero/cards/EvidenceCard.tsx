"use client";

import { FileBadge } from "lucide-react";
import PaperSurface from "../PaperSurface";
import { toTransform } from "../pose";
import { usePose } from "../useStageProgress";

export default function EvidenceCard() {
  const transform = usePose((s) => toTransform(s.evidence));
  const opacity = usePose((s) => s.evidence.opacity);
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
