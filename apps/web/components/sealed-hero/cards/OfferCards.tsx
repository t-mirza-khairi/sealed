"use client";

import { motion } from "motion/react";
import PaperSurface from "../PaperSurface";
import { RANGES as R, at, lerp } from "../timeline";
import { useStage } from "../useStageProgress";

const OFFERS = [
  { left: -140, text: "Rp1.400.000 · 2 Putaran" },
  { left: 75, text: "Rp1.200.000 · 3 Putaran", picked: true },
  { left: 290, text: "Rp950.000 · 1 Putaran" },
] as const;

function Offer({ left, text, picked = false }: { left: number; text: string; picked?: boolean }) {
  const transform = useStage((p) => {
    const i = at(p, R.offers.in);
    const pick = picked ? at(p, R.offers.pick) : 0;
    const out = picked ? at(p, R.offers.pickedOut) : 0;
    return `translateY(${lerp(70, 0, i)}px) translateZ(${lerp(0, 30, pick) - lerp(0, 120, out)}px) scale(${lerp(1, 1.08, pick)})`;
  });
  const opacity = useStage(
    (p) => at(p, R.offers.in) * (1 - at(p, picked ? R.offers.pickedOut : R.offers.othersOut)),
  );
  // Border hijau lewat lapisan terpisah supaya yang dianimasikan hanya opacity.
  const ring = useStage((p) => (picked ? at(p, R.offers.pick) : 0));
  return (
    <PaperSurface box={{ left, top: 178, width: 150, height: 56 }} style={{ transform, opacity }} className="px-2.5 py-2 text-xs">
      <p className="text-stone-600">Penawaran</p>
      <p className="font-medium">{text}</p>
      {picked && (
        <motion.div aria-hidden className="pointer-events-none absolute -inset-px rounded-xl border-2 border-[#3B6D11]" style={{ opacity: ring }} />
      )}
    </PaperSurface>
  );
}

export default function OfferCards() {
  return OFFERS.map((o) => <Offer key={o.text} {...o} />);
}
