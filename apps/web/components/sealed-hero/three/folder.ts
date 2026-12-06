import * as THREE from "three";
import { flatSheet } from "./envelope.ts";
import { PAPER_BEVEL, PAPER_THICKNESS } from "./paperMaterial.ts";
import { normalizeUvToBox } from "./stage2to3Geometry.ts";

/** Ukuran map Paket Bukti dalam unit dunia; badannya selebar dan setinggi `CARD_BOXES.evidence`. */
export const FOLDER = {
  tab: { width: 0.96, height: 0.22, slant: 0.1 },
  pocket: { height: 0.62, drop: 0.09 },
  /** Dokumen terselip, dari belakang ke depan: `x` pusat, `top` jarak dari tepi atas map, `z` dari muka belakang, `tilt` radian. */
  sheets: {
    contract: { width: 1.72, height: 0.72, x: -0.06, top: 0.25, z: 0.008, tilt: 0 },
    addendum: { width: 0.76, height: 0.8, x: 0.44, top: 0.13, z: 0.018, tilt: -0.035 },
    receipt: { width: 0.42, height: 0.84, x: 0.62, top: 0.035, z: 0.028, tilt: 0.05 },
  },
} as const;

/** Panel belakang map: lembar setebal kertas dengan tab di kiri atas. Group 0 = muka, group 1 = tepi. */
export function createFolderBackGeometry(width: number, height: number): THREE.ExtrudeGeometry {
  const hw = width / 2;
  const hh = height / 2;
  // Bevel melebarkan garis luar sebesar PAPER_BEVEL, jadi bentuknya disusutkan dulu.
  const b = PAPER_BEVEL;
  const bodyTop = hh - FOLDER.tab.height - b;
  const tabRight = -hw + FOLDER.tab.width - b;
  const shape = new THREE.Shape(
    [
      [-hw + b, -hh + b],
      [hw - b, -hh + b],
      [hw - b, bodyTop],
      [tabRight, bodyTop],
      [tabRight - FOLDER.tab.slant, hh - b],
      [-hw + b, hh - b],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
  );
  const depth = PAPER_THICKNESS - b * 2;
  const geom = new THREE.ExtrudeGeometry(shape, { depth, bevelThickness: b, bevelSize: b, bevelSegments: 2 });
  geom.translate(0, 0, -depth / 2);
  normalizeUvToBox(geom, hw, hh);
  return geom;
}

/** Sampul depan map: lembar datar yang tepi atasnya turun `drop` ke kanan agar dokumen di dalamnya terlihat. */
export function createFolderPocketGeometry(width: number, height: number, drop: number): THREE.ShapeGeometry {
  const hw = width / 2;
  const hh = height / 2;
  return flatSheet(width, height, [[-hw, -hh], [hw, -hh], [hw, hh - drop], [hw * 0.1, hh - drop], [-hw * 0.1, hh], [-hw, hh]]);
}
