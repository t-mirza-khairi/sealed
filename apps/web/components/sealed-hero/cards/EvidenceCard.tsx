"use client";

import { FileBadge } from "lucide-react";
import PaperSurface from "../PaperSurface";
import { CARD_BOXES } from "../pose";

export default function EvidenceCard() {
  return (
    <PaperSurface
      box={CARD_BOXES.evidence}
      pose={(s) => s.evidence}
      className="flex items-center gap-2.5 px-3 py-2.5"
    >
      <FileBadge aria-hidden size={24} className="text-[var(--hero-card-muted)]" />
      <div>
        <p className="text-sm font-medium">Paket Bukti</p>
        <p className="text-xs text-[var(--hero-card-muted)]">Kontrak, Addendum, Pembayaran</p>
      </div>
    </PaperSurface>
  );
}
