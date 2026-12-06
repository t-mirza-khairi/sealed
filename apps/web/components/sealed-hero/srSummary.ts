import { STEPS } from "./timeline.ts";
import { BRIEF_CONTENT, INVOICE_CONTENT } from "./three/stageCopy.ts";

/** Teks sr-only alur hero dan benda nyata di meja kerja, dirender di server agar tidak menambah JS awal klien. */
export function formatHeroSrSummary(): string {
  const steps = STEPS.map((s, i) => `${i + 1}. ${s.caption}.`).join(" ");
  const items = INVOICE_CONTENT.items.map((item) => `${item.label} ${item.amountLabel}`).join(" dan ");
  return (
    `Alur satu proyek di Sealed: ${steps} ` +
    `Adegan di meja kerja menampilkan memo Brief di papan gabus, tiga slip Penawaran di amplop, ` +
    `lembar Kontrak A4 bertanda tangan dengan stempel Terkunci, cetakan foto Preview bersegel lilin ` +
    `dengan pin Permintaan, lembar Addendum yang di-staples ke Kontrak, struk kertas thermal Pembayaran yang dipindai ponsel lewat QRIS sebelum stempel Lunas, ` +
    `dan map Paket Bukti. ` +
    `Contoh proyek ${BRIEF_CONTENT.title}: satu Pembayaran QRIS ${INVOICE_CONTENT.totalLabel} melunasi ${items}.`
  );
}
