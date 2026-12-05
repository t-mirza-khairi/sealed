import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PAPER_THICKNESS, smoothValueNoise } from "./paperMaterial.ts";

/** Muka papan menempel di belakang memo; tebalnya dijaga di atas bidang bayangan meja (z = -0.06). */
const BOARD_FRONT_Z = -PAPER_THICKNESS / 2;
const CORK_THICKNESS = 0.02;
const FRAME_THICKNESS = 0.034;

export function createCorkBoardGeometry(width: number, height: number): THREE.BoxGeometry {
  const geom = new THREE.BoxGeometry(width, height, CORK_THICKNESS);
  geom.translate(0, 0, BOARD_FRONT_Z - CORK_THICKNESS / 2);
  return geom;
}

/** Bingkai kayu empat bilah selebar `rail`, sisi luarnya = `width` × `height`, sedikit menonjol dari gabus. */
export function createBoardFrameGeometry(width: number, height: number, rail: number): THREE.BufferGeometry {
  const z = BOARD_FRONT_Z - CORK_THICKNESS + FRAME_THICKNESS / 2;
  const bars = [
    [width, rail, 0, (height - rail) / 2],
    [width, rail, 0, -(height - rail) / 2],
    [rail, height - 2 * rail, -(width - rail) / 2, 0],
    [rail, height - 2 * rail, (width - rail) / 2, 0],
  ].map(([w, h, x, y]) => new THREE.BoxGeometry(w, h, FRAME_THICKNESS).translate(x, y, z));
  const frame = mergeGeometries(bars);
  for (const bar of bars) bar.dispose();
  return frame;
}

/** Profil peniti papan (radius, tinggi) sebagai fraksi: flensa, pinggang, lalu kepala berkubah datar. */
const PIN_PROFILE: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.78, 0],
  [0.8, 0.14],
  [0.46, 0.22],
  [0.4, 0.55],
  [0.55, 0.66],
  [1, 0.72],
  [1, 0.88],
  [0.82, 0.97],
  [0, 1],
];

/** Peniti tekan yang berdiri di alasnya (z = 0) menghadap +z. */
export function createPushPinGeometry(radius: number, height: number): THREE.LatheGeometry {
  const geom = new THREE.LatheGeometry(
    PIN_PROFILE.map(([r, h]) => new THREE.Vector2(r * radius, h * height)),
    32,
  );
  geom.rotateX(Math.PI / 2);
  return geom;
}

/** Butiran gabus deterministik (abu-abu terang, dikalikan warna tema) dengan bintik pori yang lebih gelap. */
export function generateCorkTextureData(size = 256): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const clump = smoothValueNoise(u * 12, v * 12, 131, 12);
      const grain = smoothValueNoise(u * 48, v * 48, 151, 48);
      const pore = smoothValueNoise(u * 80, v * 80, 173, 80);
      const shade = Math.round(205 + clump * 30 + grain * 20 - (pore > 0.62 ? (pore - 0.62) * 220 : 0));
      const idx = (y * size + x) * 4;
      data.fill(Math.max(0, Math.min(255, shade)), idx, idx + 3);
      data[idx + 3] = 255;
    }
  }
  return data;
}
