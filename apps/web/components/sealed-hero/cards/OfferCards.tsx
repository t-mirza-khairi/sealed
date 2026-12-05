"use client";

import { motion } from "motion/react";
import PaperSurface from "../PaperSurface";
import { toTransform } from "../pose";
import { usePose } from "../useStageProgress";

const OFFERS = [
  { left: -140, text: "Rp1.400.000 · 2 Putaran" },
  { left: 75, text: "Rp1.200.000 · 3 Putaran", picked: true },
  { left: 290, text: "Rp950.000 · 1 Putaran" },
] as const;

function Offer({ index, left, text, picked = false }: { index: 0 | 1 | 2; left: number; text: string; picked?: boolean }) {
  const transform = usePose((s) => toTransform(s.offers[index]));
  const opacity = usePose((s) => s.offers[index].opacity);
  // Border hijau lewat lapisan terpisah supaya yang dianimasikan hanya opacity.
  const ring = usePose((s) => s.offers[index].ringOpacity);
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
  return OFFERS.map((o, i) => <Offer key={o.text} index={i as 0 | 1 | 2} {...o} />);
}
