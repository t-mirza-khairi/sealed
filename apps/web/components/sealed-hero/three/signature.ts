import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  SIGNATURE_SAMPLES,
  createSignaturePoints,
  sampleSignaturePoint,
  signatureDrawCount,
} from "./signaturePath.ts";

export { sampleSignaturePoint, signatureDrawCount };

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
  const pts = createSignaturePoints(seed, width, height, thickness);
  const half = thickness / 2;

  const positions = new Float32Array(SIGNATURE_SAMPLES * 2 * 3);
  const uvs = new Float32Array(SIGNATURE_SAMPLES * 2 * 2);
  for (let i = 0; i < SIGNATURE_SAMPLES; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(SIGNATURE_SAMPLES - 1, i + 1)];
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    const t = i / (SIGNATURE_SAMPLES - 1);
    // Tekanan pena: tipis di awal dan akhir goresan.
    const w = half * (0.35 + 0.65 * Math.sin(Math.PI * t));
    const nx = (-dy / len) * w;
    const ny = (dx / len) * w;
    positions.set([pts[i][0] + nx, pts[i][1] + ny, 0, pts[i][0] - nx, pts[i][1] - ny, 0], i * 6);
    uvs.set([t, 1, t, 0], i * 4);
  }

  const index: number[] = [];
  for (let i = 0; i < SIGNATURE_SAMPLES - 1; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geom.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(index);
  return geom;
}

const PEN_NIB_PROFILE: readonly (readonly [number, number])[] = [
  [0.002, 0],
  [0.01, 0.04],
  [0.02, 0.1],
  [0.024, 0.13],
  [0.024, 0.15],
];

const PEN_BARREL_PROFILE: readonly (readonly [number, number])[] = [
  [0.024, 0.15],
  [0.026, 0.22],
  [0.026, 0.48],
  [0.023, 0.53],
  [0.015, 0.55],
  [0, 0.56],
];

/**
 * Pena kecil prosedural dengan ujung mata pena tepat di titik asal `(0, 0, 0)` dan badan menjulur ke `+y`.
 * Group 0 = ujung & leher pena, group 1 = badan & tutup pena.
 */
export function createPenGeometry(length = 0.56, radius = 0.026): THREE.BufferGeometry {
  const rScale = radius / 0.026;
  const yScale = length / 0.56;
  const toVecs = (profile: ReadonlyArray<readonly [number, number]>) =>
    profile.map(([r, y]) => new THREE.Vector2(r * rScale, y * yScale));

  const nib = new THREE.LatheGeometry(toVecs(PEN_NIB_PROFILE), 24);
  const barrel = new THREE.LatheGeometry(toVecs(PEN_BARREL_PROFILE), 24);
  const merged = mergeGeometries([nib, barrel], true);
  nib.dispose();
  barrel.dispose();
  return merged;
}
