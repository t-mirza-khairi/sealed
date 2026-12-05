"use client";

import InkStamp from "../InkStamp";
import PaperSurface from "../PaperSurface";
import { RANGES as R, at, lerp } from "../timeline";
import { useStage } from "../useStageProgress";

// Satu Pembayaran QRIS melunasi dua Tagihan: sisa Milestone 2 dan Addendum #1 (GLOSSARY).
export default function InvoiceCard({ qrSvg }: { qrSvg: string }) {
  const transform = useStage((p) => `translateZ(90px) rotateY(${lerp(180, 0, at(p, R.invoice.flip))}deg)`);
  const opacity = useStage((p) => (at(p, R.invoice.flip) > 0 ? 1 : 0));
  const stampTransform = useStage(
    (p) => `translate(-50%, -50%) rotate(-12deg) scale(${lerp(2, 1, at(p, R.invoice.stamp))})`,
  );
  const stampOpacity = useStage((p) => at(p, R.invoice.stamp));
  return (
    <PaperSurface
      box={{ left: 260, top: 70, width: 170, height: 260 }}
      style={{ transform, opacity }}
      className="p-3 [backface-visibility:hidden]"
    >
      <p className="text-xs text-stone-600">Pembayaran · QRIS</p>
      <p className="text-base font-medium">Rp750.000</p>
      <dl className="mt-1 grid grid-cols-[1fr_auto] gap-x-2 text-[10px] leading-snug text-stone-600">
        <dt>Tagihan Milestone 2</dt>
        <dd>Rp600.000</dd>
        <dt>Tagihan Addendum #1</dt>
        <dd>Rp150.000</dd>
      </dl>
      <div
        role="img"
        aria-label="Kode QRIS contoh"
        className="mx-auto mt-2 size-[110px] [&>svg]:size-full"
        dangerouslySetInnerHTML={{ __html: qrSvg }}
      />
      <InkStamp transform={stampTransform} opacity={stampOpacity} className="left-1/2 top-[60%] px-3.5 py-1 text-xl">
        Lunas
      </InkStamp>
    </PaperSurface>
  );
}
