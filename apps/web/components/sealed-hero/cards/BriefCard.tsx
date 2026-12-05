"use client";

import PaperSurface from "../PaperSurface";
import { RANGES as R, at, lerp } from "../timeline";
import { useStage } from "../useStageProgress";

export default function BriefCard() {
  const transform = useStage((p) => {
    const i = at(p, R.brief.in);
    const o = at(p, R.brief.out);
    return `translateZ(${lerp(-120, 0, i) + lerp(0, -160, o)}px) translateY(${lerp(30, 0, i)}px)`;
  });
  const opacity = useStage((p) => at(p, R.brief.in) * (1 - at(p, R.brief.out)));
  return (
    <PaperSurface box={{ left: 20, top: 30, width: 260, height: 120 }} style={{ transform, opacity }} className="p-3.5">
      <p className="text-xs text-stone-600">Brief · Papan Brief</p>
      <p className="mt-0.5 text-sm font-medium">Logo kedai Kopi Senja</p>
      <p className="mt-2 text-xs text-stone-600">Anggaran Rp1.200.000 · 7 hari</p>
      <p className="text-xs text-stone-600">Klien: UMKM, Semarang</p>
    </PaperSurface>
  );
}
