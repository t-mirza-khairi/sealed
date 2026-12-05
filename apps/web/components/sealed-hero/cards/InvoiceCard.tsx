"use client";

import InkStamp from "../InkStamp";
import PaperSurface from "../PaperSurface";
import { toTransform } from "../pose";
import { usePose } from "../useStageProgress";

// Satu Pembayaran QRIS melunasi dua Tagihan: sisa Milestone 2 dan Addendum #1 (GLOSSARY).
export default function InvoiceCard({ qrSvg }: { qrSvg: string }) {
  const transform = usePose((s) => toTransform(s.invoice));
  const opacity = usePose((s) => s.invoice.opacity);
  const stampTransform = usePose((s) => `translate(-50%, -50%) ${toTransform(s.invoiceStamp)}`);
  const stampOpacity = usePose((s) => s.invoiceStamp.opacity);
  const stampBlur = usePose((s) => s.invoiceStamp.blur);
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
      <InkStamp transform={stampTransform} opacity={stampOpacity} blur={stampBlur} className="left-1/2 top-[36%] px-3.5 py-1 text-xl">
        Lunas
      </InkStamp>
    </PaperSurface>
  );
}
