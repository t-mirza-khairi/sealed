import * as THREE from "three";
import { createRoundedRectShape } from "./paperMaterial.ts";

export const STAMPER_DIMS = {
  padHeight: 0.06,
  mountHeight: 0.12,
  handleHeight: 0.56,
  mountOverhang: 0.03,
} as const;

function createExtrudedBlock(
  width: number,
  height: number,
  radius: number,
  totalHeight: number,
  bevel: number,
  baseZ: number,
): THREE.ExtrudeGeometry {
  const shape = createRoundedRectShape(width - bevel * 2, height - bevel * 2, Math.max(0.005, radius - bevel));
  const depth = Math.max(0.002, totalHeight - bevel * 2);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geom.translate(0, 0, baseZ + bevel);
  return geom;
}

/** Bantalan karet stempel yang menyentuh kertas di `z = 0..padHeight`. */
export function createStampPadGeometry(width: number, height: number): THREE.ExtrudeGeometry {
  return createExtrudedBlock(width, height, 0.06, STAMPER_DIMS.padHeight, 0.008, 0);
}

/** Dudukan kayu tempat bantalan karet menempel di `z = padHeight..padHeight+mountHeight`. */
export function createStampMountGeometry(width: number, height: number): THREE.ExtrudeGeometry {
  const mw = width + 2 * STAMPER_DIMS.mountOverhang;
  const mh = height + 2 * STAMPER_DIMS.mountOverhang;
  return createExtrudedBlock(mw, mh, 0.08, STAMPER_DIMS.mountHeight, 0.015, STAMPER_DIMS.padHeight);
}

/** Profil gagang stempel bubut (radius fraksi, tinggi fraksi): flensa dasar, leher ramping, lalu kenop bulat. */
const HANDLE_PROFILE: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.72, 0],
  [0.72, 0.08],
  [0.44, 0.16],
  [0.36, 0.38],
  [0.48, 0.54],
  [0.86, 0.7],
  [1, 0.82],
  [0.92, 0.92],
  [0.58, 0.98],
  [0, 1],
];

/** Gagang kayu stempel yang berdiri di atas dudukan menghadap `+z`. */
export function createStampHandleGeometry(stampHeight: number): THREE.LatheGeometry {
  const maxRadius = Math.min(0.16, Math.max(0.11, stampHeight * 0.45));
  const geom = new THREE.LatheGeometry(
    HANDLE_PROFILE.map(([r, h]) => new THREE.Vector2(r * maxRadius, h * STAMPER_DIMS.handleHeight)),
    28,
  );
  geom.rotateX(Math.PI / 2);
  geom.translate(0, 0, STAMPER_DIMS.padHeight + STAMPER_DIMS.mountHeight);
  return geom;
}
