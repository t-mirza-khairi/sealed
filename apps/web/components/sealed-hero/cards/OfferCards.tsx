"use client";

import { motion } from "motion/react";
import PaperSurface from "../PaperSurface";
import { usePose } from "../useStageProgress";

const OFFERS = [
  { left: -140, text: "Rp1.400.000 · 2 Putaran" },
  { left: 75, text: "Rp1.200.000 · 3 Putaran", picked: true },
  { left: 290, text: "Rp950.000 · 1 Putaran" },
] as const;

function Offer({ index, left, text, picked = false }: { index: 0 | 1 | 2; left: number; text: string; picked?: boolean }) {
  // Border hijau lewat lapisan terpisah supaya yang dianimasikan hanya opacity.
  const ring = usePose((s) => s.offers[index].ringOpacity);
  return (
    <PaperSurface box={{ left, top: 178, width: 150, height: 56 }} pose={(s) => s.offers[index]} className="px-2.5 py-2 text-xs">
      <p className="text-[var(--hero-card-muted)]">Penawaran</p>
      <p className="font-medium">{text}</p>
      {picked && (
        <motion.div
          aria-hidden
          className="pointer-events-none absolute -inset-px rounded-xl border-2 border-[var(--hero-success-border)]"
          style={{ opacity: ring }}
        />
      )}
    </PaperSurface>
  );
}

export default function OfferCards() {
  return OFFERS.map((o, i) => <Offer key={o.text} index={i as 0 | 1 | 2} {...o} />);
}
