import * as THREE from "three";

const SAMPLES = 160;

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
 * Goresan tanda tangan prosedural deterministik dari `seed`: garis bersambung dengan beberapa loop
 * kursif, lalu dipipihkan jadi pita tinta yang menipis di ujung. Muat di kotak `width`×`height`
 * berpusat di 0; UV u mengikuti panjang goresan, v melintang pita.
 */
export function createSignatureGeometry(
  seed: number,
  width: number,
  height: number,
  thickness: number,
): THREE.BufferGeometry {
  const rand = mulberry32(seed);
  const loops = 3 + Math.floor(rand() * 3);
  const loopR = 0.35 + rand() * 0.25;
  const phaseA = rand() * Math.PI * 2;
  const phaseB = rand() * Math.PI * 2;
  const slant = 0.25 + rand() * 0.2;

  const raw: Array<[number, number]> = [];
  for (let i = 0; i < SAMPLES; i++) {
    const t = i / (SAMPLES - 1);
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
  const pts = raw.map(([x, y]) => [(x - minX) * sx - width / 2 + half, (y - minY) * sy - height / 2 + half] as const);

  const positions = new Float32Array(SAMPLES * 2 * 3);
  const uvs = new Float32Array(SAMPLES * 2 * 2);
  for (let i = 0; i < SAMPLES; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(SAMPLES - 1, i + 1)];
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    const t = i / (SAMPLES - 1);
    // Tekanan pena: tipis di awal dan akhir goresan.
    const w = half * (0.35 + 0.65 * Math.sin(Math.PI * t));
    const nx = (-dy / len) * w;
    const ny = (dx / len) * w;
    positions.set([pts[i][0] + nx, pts[i][1] + ny, 0, pts[i][0] - nx, pts[i][1] - ny, 0], i * 6);
    uvs.set([t, 1, t, 0], i * 4);
  }

  const index: number[] = [];
  for (let i = 0; i < SAMPLES - 1; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geom.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(index);
  return geom;
}
