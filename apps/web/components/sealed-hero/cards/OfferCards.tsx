"use client";

import { motion } from "motion/react";
import PaperSurface from "../PaperSurface";
import { CARD_BOXES } from "../pose";
import { usePose } from "../useStageProgress";

const OFFERS = [
  { price: "Rp1.400.000", rounds: "2 Putaran" },
  { price: "Rp1.200.000", rounds: "3 Putaran", picked: true },
  { price: "Rp950.000", rounds: "1 Putaran" },
] as const;

function Offer({ index, price, rounds, picked = false }: { index: 0 | 1 | 2; price: string; rounds: string; picked?: boolean }) {
  // Border hijau lewat lapisan terpisah supaya yang dianimasikan hanya opacity.
  const ring = usePose((s) => s.offers[index].ringOpacity);
  return (
    <PaperSurface box={CARD_BOXES.offers[index]} pose={(s) => s.offers[index]} className="px-2.5 py-2 text-xs">
      {/* Kartu 150px: harga dan kuota Putaran di baris terpisah agar tidak patah di tengah frasa. */}
      <p className="flex justify-between gap-2 whitespace-nowrap text-[var(--hero-card-muted)]">
        Penawaran <span>{rounds}</span>
      </p>
      <p className="whitespace-nowrap font-medium tabular-nums">{price}</p>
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
  return OFFERS.map((o, i) => <Offer key={o.price} index={i as 0 | 1 | 2} {...o} />);
}
