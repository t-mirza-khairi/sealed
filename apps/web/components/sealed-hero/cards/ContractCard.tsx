"use client";

import { Check, Lock } from "lucide-react";
import InkStamp from "../InkStamp";
import PaperSurface from "../PaperSurface";
import { RANGES as R, at, lerp } from "../timeline";
import { useStage } from "../useStageProgress";

const ITEMS = ["3 konsep awal logo", "File PNG dan SVG", "Palet warna brand", "Kuota 3 Putaran", "2 Milestone"];

export default function ContractCard() {
  const transform = useStage((p) => {
    const k = at(p, R.contract.in);
    const back = at(p, R.contract.aside);
    return `translateX(${lerp(0, -190, back)}px) translateZ(${lerp(-80, 0, k) + lerp(0, -110, back)}px) rotateY(${lerp(0, 14, back)}deg) scale(${lerp(0.9, 1, k) * lerp(1, 0.72, back)})`;
  });
  const opacity = useStage((p) => at(p, R.contract.in) * lerp(1, 0.9, at(p, R.contract.aside)));
  const stampTransform = useStage((p) => `scale(${lerp(1.8, 1, at(p, R.contract.stamp))}) rotate(-6deg)`);
  const stampOpacity = useStage((p) => at(p, R.contract.stamp));
  return (
    <PaperSurface box={{ left: 20, top: 10, width: 260, height: 270 }} style={{ transform, opacity }} className="p-3.5">
      <p className="text-xs text-stone-600">Kontrak</p>
      <p className="mt-0.5 text-sm font-medium">Logo Kopi Senja</p>
      <ul className="mt-1">
        {ITEMS.map((item) => (
          <li key={item} className="mt-1.5 flex items-center gap-1.5 text-xs text-stone-600">
            <Check aria-hidden size={14} className="text-[#3B6D11]" />
            {item}
          </li>
        ))}
      </ul>
      <p className="mt-1.5 text-xs text-stone-600">+ 3 butir lain</p>
      <InkStamp transform={stampTransform} opacity={stampOpacity} className="right-3.5 top-3 px-2.5 py-0.5 text-xs">
        <Lock aria-hidden size={12} /> Terkunci
      </InkStamp>
    </PaperSurface>
  );
}
