import * as THREE from "three";
import { normalizeUvToBox } from "./stage2to3Geometry.ts";

/** Ukuran amplop Penawaran dalam unit dunia, relatif terhadap pusat badannya (`CARD_BOXES.offers`). */
export const ENVELOPE = {
  pocket: { height: 0.68, notch: 0.22 },
  topFlap: { height: 0.4 },
  bottomFlap: { height: 0.44 },
  slip: {
    width: 1.32,
    height: 0.8,
    thickness: 0.012,
    restY: 0.3,
    slide: 0.32,
    /** Jarak tepi atas slip ke tepi atas teks harga dan Putaran. */
    priceTop: 0.08,
    roundsTop: 0.28,
    roundsSize: 0.11,
  },
} as const;

/** y pusat slip: `pick` 0 terselip di kantong, 1 sudah keluar dari amplop. */
export const slipCenterY = (pick: number) => ENVELOPE.slip.restY + ENVELOPE.slip.slide * pick;
export const slipTopY = (pick: number) => slipCenterY(pick) + ENVELOPE.slip.height / 2;

/** Bidang datar dari titik-titik tepinya, UV dinormalisasi ke kotak `width` × `height`. */
export function flatSheet(width: number, height: number, points: ReadonlyArray<readonly [number, number]>): THREE.ShapeGeometry {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const geom = new THREE.ShapeGeometry(shape);
  normalizeUvToBox(geom, width / 2, height / 2);
  return geom;
}

/** Kantong depan amplop: persegi panjang yang tepi atasnya bertakik V sedalam `notch`. */
export function createEnvelopePocketGeometry(width: number, height: number, notch: number): THREE.ShapeGeometry {
  const hw = width / 2;
  const hh = height / 2;
  return flatSheet(width, height, [[-hw, -hh], [hw, -hh], [hw, hh], [0, hh - notch], [-hw, hh]]);
}

/** Lidah amplop (tutup dan lipatan bawah): segitiga menunjuk ke atas dengan ujung sedikit terpotong. */
export function createEnvelopeFlapGeometry(width: number, height: number): THREE.ShapeGeometry {
  const hw = width / 2;
  const hh = height / 2;
  const tip = width * 0.03;
  return flatSheet(width, height, [[-hw, -hh], [hw, -hh], [tip, hh], [-tip, hh]]);
}
