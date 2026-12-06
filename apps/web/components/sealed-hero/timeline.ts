// Satu-satunya sumber waktu hero: semua rentang memakai progress p (0–1) dari scroll section.
// Ubah angka di sini; komponen membaca rentangnya lewat nama, bukan angka sendiri.

export type Range = readonly [start: number, end: number];

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Smoothstep 0→1 antara a dan b (sama dengan `sg` di prototipe). */
export const sg = (p: number, a: number, b: number) => {
  const t = clamp01((p - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Interpolasi linear (sama dengan `L` di prototipe). */
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const RANGES = {
  brief: { out: [0.17, 0.24] },
  offers: { in: [0.07, 0.13], pick: [0.13, 0.17], othersOut: [0.15, 0.2], pickedOut: [0.18, 0.24] },
  contract: {
    in: [0.19, 0.26],
    signFreelancer: [0.208, 0.226],
    signClient: [0.229, 0.246],
    stamp: [0.25, 0.29],
    stamper: [0.25, 0.3],
    aside: [0.29, 0.36],
  },
  preview: { in: [0.3, 0.37], forward: [0.78, 0.9] },
  pin: { drop: [0.38, 0.43], out: [0.82, 0.88] },
  aiChip: { in: [0.43, 0.47] },
  confirmedChip: { in: [0.49, 0.53], out: [0.82, 0.88] },
  addendum: { in: [0.54, 0.6], approved: [0.6, 0.63] },
  invoice: {
    flip: [0.64, 0.72],
    scan: [0.72, 0.744],
    stamp: [0.745, 0.76],
    stamper: [0.745, 0.765],
    aside: [0.77, 0.78],
  },
  seal: { crack: [0.78, 0.81], lockOut: [0.78, 0.82], open: [0.78, 0.88] },
  watermark: { fade: [0.8, 0.9] },
  openPill: { in: [0.82, 0.86], out: [0.9, 0.93] },
  evidence: { in: [0.91, 0.98], tuck: [0.92, 0.985] },
  hashChain: { contractToAddendum: [0.945, 0.965], addendumToReceipt: [0.962, 0.982] },
  camera: { lift: [0.9, 1] },
  hint: { out: [0, 0.03] },
} as const satisfies Record<string, Record<string, Range>>;

/** `settleAt`: titik pose akhir tahap untuk reduced-motion bila tahap berikutnya mulai masuk sebelum `captionAt`-nya. */
/** `note`: satu kalimat yang menjelaskan istilah baru di tahap itu, tampil di bawah caption. */
/** `restAt`: titik saat gerak utama tahap itu selesai; tujuan klik titik indikator dan titik diam kamera desktop. */
export type Step = { captionAt: number; restAt: number; caption: string; note: string; settleAt?: number };

/** 11 tahap cerita; caption berganti tepat di `captionAt`, titik indikator men-scroll ke sana. */
export const STEPS: readonly Step[] = [
  { captionAt: 0, restAt: 0, caption: "Klien memposting Brief", note: "Brief: kebutuhan pekerjaan yang dibuka agar Freelancer bisa menawar.", settleAt: RANGES.offers.in[0] },
  { captionAt: 0.08, restAt: 0.165, caption: "Freelancer menawar, Klien memilih", note: "Putaran: satuan kuota revisi. Satu Paket Revisi memakai paling banyak satu Putaran." },
  { captionAt: 0.17, restAt: 0.295, caption: "Kontrak disetujui dan terkunci", note: "Kontrak memuat scope, Milestone, dan kuota Putaran. Setelah disetujui, perubahan hanya lewat Addendum." },
  { captionAt: 0.3, restAt: 0.375, caption: "Preview dikirim, file asli tersegel", note: "Klien hanya melihat preview bertanda air sampai semua Tagihan lunas." },
  { captionAt: 0.38, restAt: 0.428, caption: "Klien menaruh Permintaan di preview", note: "Permintaan: satu pin di preview atau satu catatan umum dari Klien." },
  { captionAt: 0.43, restAt: 0.48, caption: "AI menyarankan label", note: "Dalam scope berarti perbaikan atas yang sudah disepakati; di luar scope berarti pekerjaan baru." },
  { captionAt: 0.49, restAt: 0.535, caption: "Freelancer mengonfirmasi label", note: "Label dari AI hanya saran. Yang sampai ke Klien selalu sudah dicek Freelancer." },
  { captionAt: 0.54, restAt: 0.635, caption: "Addendum disetujui Klien", note: "Addendum: perubahan atas Kontrak untuk pekerjaan di luar scope, dengan Tagihan sendiri." },
  { captionAt: 0.64, restAt: 0.765, caption: "Tagihan lunas lewat QRIS", note: "Satu Pembayaran QRIS melunasi Tagihan Milestone beserta Tagihan Addendum-nya." },
  { captionAt: 0.77, restAt: 0.885, caption: "Segel terbuka, file asli bisa diunduh", note: "File asli baru bisa diunduh setelah Milestone final disetujui dan semua Tagihan lunas." },
  { captionAt: 0.9, restAt: 1, caption: "Paket Bukti siap diunduh", note: "Paket Bukti: linimasa proyek yang saling terkait lewat hash, jadi perubahan diam-diam ketahuan." },
];

/** Indeks tahap aktif (0-based) untuk progress p. */
export const stepAt = (p: number) => {
  let i = 0;
  while (i + 1 < STEPS.length && p >= STEPS[i + 1].captionAt) i++;
  return i;
};

/** `sg` untuk satu rentang bernama: `at(p, RANGES.brief.in)`. */
export const at = (p: number, [a, b]: Range) => sg(p, a, b);
