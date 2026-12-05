"use client";

import { FileBadge } from "lucide-react";
import PaperSurface from "../PaperSurface";

export default function EvidenceCard() {
  return (
    <PaperSurface
      box={{ left: 50, top: 330, width: 200, height: 64 }}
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
