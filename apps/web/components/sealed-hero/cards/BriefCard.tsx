"use client";

import PaperSurface from "../PaperSurface";
import { toTransform } from "../pose";
import { usePose } from "../useStageProgress";

export default function BriefCard() {
  const transform = usePose((s) => toTransform(s.brief));
  const opacity = usePose((s) => s.brief.opacity);
  return (
    <PaperSurface box={{ left: 20, top: 30, width: 260, height: 120 }} style={{ transform, opacity }} className="p-3.5">
      <p className="text-xs text-stone-600">Brief · Papan Brief</p>
      <p className="mt-0.5 text-sm font-medium">Logo kedai Kopi Senja</p>
      <p className="mt-2 text-xs text-stone-600">Anggaran Rp1.200.000 · 7 hari</p>
      <p className="text-xs text-stone-600">Klien: UMKM, Semarang</p>
    </PaperSurface>
  );
}
