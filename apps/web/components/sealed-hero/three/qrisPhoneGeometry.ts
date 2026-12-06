import * as THREE from "three";
import { createRoundedRectShape } from "./paperMaterial.ts";

export const PHONE_DIMS = {
  width: 0.72,
  height: 1.14,
  depth: 0.08,
  cornerRadius: 0.11,
  bevel: 0.014,
  screenWidth: 0.62,
  screenHeight: 1.0,
  screenRadius: 0.07,
  frameWidth: 0.44,
  frameHeight: 0.44,
  frameArm: 0.1,
  frameStroke: 0.022,
  scanLineWidth: 0.42,
  scanLineHeight: 0.02,
  scanSweepMargin: 0.03,
} as const;

/** Jarak pusat ponsel dari pusat struk Pembayaran (sumbu Y ke atas); menempatkan ponsel di atas area QR dan di bawah baris Total. */
export const PHONE_ANCHOR_Y = -0.6;

/** Badan ponsel prosedural bersudut membulat dan ber-bevel pada `z = 0..depth`. */
export function createPhoneBodyGeometry(): THREE.ExtrudeGeometry {
  const { width, height, depth, cornerRadius, bevel } = PHONE_DIMS;
  const shape = createRoundedRectShape(width - bevel * 2, height - bevel * 2, Math.max(0.005, cornerRadius - bevel));
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.002, depth - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geom.translate(0, 0, bevel);
  return geom;
}

/** Layar ponsel polos bersudut membulat di depan badan ponsel. */
export function createPhoneScreenGeometry(): THREE.ShapeGeometry {
  const { screenWidth, screenHeight, screenRadius, depth } = PHONE_DIMS;
  const geom = new THREE.ShapeGeometry(createRoundedRectShape(screenWidth, screenHeight, screenRadius), 8);
  geom.translate(0, 0, depth + 0.002);
  return geom;
}

function pushQuad(positions: number[], x0: number, y0: number, x1: number, y1: number, z: number) {
  positions.push(
    x0, y0, z,
    x1, y0, z,
    x1, y1, z,
    x0, y0, z,
    x1, y1, z,
    x0, y1, z,
  );
}

/** Empat siku bingkai pindai QR di atas layar polos ponsel. */
export function createScanFrameGeometry(): THREE.BufferGeometry {
  const { frameWidth, frameHeight, frameArm, frameStroke, depth } = PHONE_DIMS;
  const hw = frameWidth / 2;
  const hh = frameHeight / 2;
  const z = depth + 0.004;
  const positions: number[] = [];

  for (const sx of [-1, 1] as const) {
    for (const sy of [-1, 1] as const) {
      const ox = sx * hw;
      const oy = sy * hh;
      const hx0 = sx < 0 ? ox : ox - frameArm;
      const hx1 = sx < 0 ? ox + frameArm : ox;
      const hy0 = sy < 0 ? oy : oy - frameStroke;
      const hy1 = sy < 0 ? oy + frameStroke : oy;
      pushQuad(positions, hx0, hy0, hx1, hy1, z);

      const vx0 = sx < 0 ? ox : ox - frameStroke;
      const vx1 = sx < 0 ? ox + frameStroke : ox;
      const vy0 = sy < 0 ? oy + frameStroke : oy - frameArm;
      const vy1 = sy < 0 ? oy + frameArm : oy - frameStroke;
      pushQuad(positions, vx0, vy0, vx1, vy1, z);
    }
  }

  const normals = new Array<number>(positions.length).fill(0);
  for (let i = 2; i < normals.length; i += 3) normals[i] = 1;

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  return geom;
}

/** Garis pindai tipis yang menyapu bingkai QR di depan bingkai pindai. */
export function createScanLineGeometry(): THREE.PlaneGeometry {
  const { scanLineWidth, scanLineHeight, depth } = PHONE_DIMS;
  const geom = new THREE.PlaneGeometry(scanLineWidth, scanLineHeight);
  geom.translate(0, 0, depth + 0.006);
  return geom;
}
