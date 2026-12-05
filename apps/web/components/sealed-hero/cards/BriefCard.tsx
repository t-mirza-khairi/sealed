"use client";

import PaperSurface from "../PaperSurface";
import { CARD_BOXES } from "../pose";

export default function BriefCard() {
  return (
    <PaperSurface box={CARD_BOXES.brief} pose={(s) => s.brief} className="p-3.5">
      <p className="text-xs text-[var(--hero-card-muted)]">Brief · Papan Brief</p>
      <p className="mt-0.5 text-sm font-medium">Logo kedai Kopi Senja</p>
      <p className="mt-2 text-xs text-[var(--hero-card-muted)]">Anggaran Rp1.200.000 · 7 hari</p>
      <p className="text-xs text-[var(--hero-card-muted)]">Klien: UMKM, Semarang</p>
    </PaperSurface>
  );
}
