"use client";

import { motion, type MotionValue } from "motion/react";
import InkStamp from "../InkStamp";
import PaperSurface from "../PaperSurface";
import { CARD_BOXES, toTransform } from "../pose";
import { usePose } from "../useStageProgress";

// Lapisan cahaya per sisi: gelap saat sisi menjauhi key light, terang saat menghadapnya; bening saat diam.
function ShadeLayer({ background }: { background: MotionValue<string> }) {
  return <motion.div aria-hidden className="pointer-events-none absolute inset-0 rounded-xl" style={{ background }} />;
}

// Gelap stone-900 sampai 0.5 saat kartu hampir tegak lurus; sorot putih dibatasi 0.3 agar kertas tidak pudar.
const shadeColor = (shade: number) =>
  shade > 0 ? `rgba(28, 25, 23, ${Math.min(shade * 0.4, 0.5)})` : `rgba(255, 255, 255, ${Math.min(-shade * 0.6, 0.3)})`;

// Satu Pembayaran QRIS melunasi dua Tagihan: sisa Milestone 2 dan Addendum #1 (GLOSSARY).
export default function InvoiceCard({ qrSvg }: { qrSvg: string }) {
  const frontShade = usePose((s) => shadeColor(s.invoice.frontShade));
  const backShade = usePose((s) => shadeColor(s.invoice.backShade));
  const stampTransform = usePose((s) => `translate(-50%, -50%) ${toTransform(s.invoiceStamp)}`);
  const stampOpacity = usePose((s) => s.invoiceStamp.opacity);
  const stampBlur = usePose((s) => s.invoiceStamp.blur);
  return (
    <PaperSurface box={CARD_BOXES.invoice} pose={(s) => s.invoice} backfaceHidden>
      <div className="absolute inset-0 p-3 [backface-visibility:hidden]">
        <p className="text-xs text-[var(--hero-card-muted)]">Pembayaran · QRIS</p>
        <p className="text-base font-medium">Rp750.000</p>
        <dl className="mt-1 grid grid-cols-[1fr_auto] gap-x-1 whitespace-nowrap text-[10px] [&>dd]:text-right leading-snug text-[var(--hero-card-muted)]">
          <dt>Tagihan Milestone 2</dt>
          <dd>Rp600.000</dd>
          <dt>Tagihan Addendum #1</dt>
          <dd>Rp150.000</dd>
        </dl>
        <div
          role="img"
          aria-label="Kode QRIS contoh"
          className="mx-auto mt-2 size-[110px] rounded-md bg-white p-1 [&>svg]:size-full"
          dangerouslySetInnerHTML={{ __html: qrSvg }}
        />
        <InkStamp transform={stampTransform} opacity={stampOpacity} blur={stampBlur} className="left-1/2 top-[36%] px-3.5 py-1 text-xl">
          Lunas
        </InkStamp>
        <ShadeLayer background={frontShade} />
      </div>
      {/* Sisi belakang kertas: terlihat selama paruh pertama flip (rotateY > 90°). */}
      <div
        aria-hidden
        className="absolute -inset-px rounded-xl border border-[var(--hero-paper-border)] bg-[var(--hero-paper-edge)] bg-[repeating-linear-gradient(135deg,transparent_0_6px,rgb(120_113_108/0.08)_6px_7px)] [backface-visibility:hidden] [transform:rotateY(180deg)]"
      >
        <ShadeLayer background={backShade} />
      </div>
    </PaperSurface>
  );
}
