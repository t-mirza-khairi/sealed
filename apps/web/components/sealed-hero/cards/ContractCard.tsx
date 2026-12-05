"use client";

import { Check, Lock } from "lucide-react";
import InkStamp from "../InkStamp";
import PaperSurface from "../PaperSurface";
import { toTransform } from "../pose";
import { usePose } from "../useStageProgress";

const ITEMS = ["3 konsep awal logo", "File PNG dan SVG", "Palet warna brand", "Kuota 3 Putaran", "2 Milestone"];

export default function ContractCard() {
  const transform = usePose((s) => toTransform(s.contract));
  const opacity = usePose((s) => s.contract.opacity);
  const stampTransform = usePose((s) => toTransform(s.contractStamp));
  const stampOpacity = usePose((s) => s.contractStamp.opacity);
  const stampBlur = usePose((s) => s.contractStamp.blur);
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
      <InkStamp transform={stampTransform} opacity={stampOpacity} blur={stampBlur} className="right-3.5 top-3 px-2.5 py-0.5 text-xs">
        <Lock aria-hidden size={12} /> Terkunci
      </InkStamp>
    </PaperSurface>
  );
}
