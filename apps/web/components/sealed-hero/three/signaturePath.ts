export const SIGNATURE_SAMPLES = 160;

/** Tata letak blok tanda tangan di lembar Kontrak (px CSS, sumbu y ke bawah). */
export const CONTRACT_SIGNATURE_LAYOUT = {
  width: 76,
  height: 24,
  y: 86,
  stroke: 1.4,
  columns: [-50, 50],
} as const;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Titik tengah goresan tanda tangan prosedural deterministik sesuai urutan tulis,
 * dinormalisasi ke kotak `width` × `height` dengan margin `thickness` di sekelilingnya.
 */
export function createSignaturePoints(
  seed: number,
  width: number,
  height: number,
  thickness: number,
): ReadonlyArray<readonly [number, number]> {
  const rand = mulberry32(seed);
  const loops = 3 + Math.floor(rand() * 3);
  const loopR = 0.35 + rand() * 0.25;
  const phaseA = rand() * Math.PI * 2;
  const phaseB = rand() * Math.PI * 2;
  const slant = 0.25 + rand() * 0.2;

  const raw: Array<[number, number]> = [];
  for (let i = 0; i < SIGNATURE_SAMPLES; i++) {
    const t = i / (SIGNATURE_SAMPLES - 1);
    const a = t * loops * Math.PI * 2;
    // Loop kursif: x maju terus tapi mundur sesaat di setiap putaran.
    const y = Math.sin(a + phaseA) * (0.6 + 0.4 * Math.sin(t * Math.PI)) + 0.25 * Math.sin(t * 7 + phaseB);
    const x = t * loops * 1.6 - loopR * Math.cos(a + phaseA) + y * slant;
    raw.push([x, y]);
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of raw) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const half = thickness / 2;
  const sx = (width - thickness) / Math.max(1e-6, maxX - minX);
  const sy = (height - thickness) / Math.max(1e-6, maxY - minY);
  return raw.map(([x, y]) => [(x - minX) * sx - width / 2 + half, (y - minY) * sy - height / 2 + half] as const);
}

/** Posisi ujung pena di sepanjang goresan `points` untuk progress `0–1`. */
export function sampleSignaturePoint(
  points: ReadonlyArray<readonly [number, number]>,
  progress: number,
): readonly [number, number] {
  if (points.length === 0) return [0, 0];
  if (points.length === 1) return points[0];
  const clamped = Math.max(0, Math.min(1, progress));
  const scaled = clamped * (points.length - 1);
  const idx = Math.min(points.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  const [x0, y0] = points[idx];
  const [x1, y1] = points[idx + 1];
  return [x0 + (x1 - x0) * frac, y0 + (y1 - y0) * frac];
}

/** Jumlah indeks untuk `BufferGeometry.setDrawRange(0, count)` agar memotong tepat di batas segmen (kelipatan 6). */
export function signatureDrawCount(indexCount: number, progress: number): number {
  const clamped = Math.max(0, Math.min(1, progress));
  const segments = Math.floor(Math.max(0, indexCount) / 6);
  return Math.round(clamped * segments) * 6;
}
