import * as THREE from "three";
import { PAPER_CORNER_RADIUS } from "./paperMaterial.ts";

function appendRoundedRectPath(
  path: THREE.Path,
  hw: number,
  hh: number,
  cr: number,
  clockwise: boolean,
): void {
  if (!clockwise) {
    path.moveTo(-hw + cr, -hh);
    path.lineTo(hw - cr, -hh);
    path.quadraticCurveTo(hw, -hh, hw, -hh + cr);
    path.lineTo(hw, hh - cr);
    path.quadraticCurveTo(hw, hh, hw - cr, hh);
    path.lineTo(-hw + cr, hh);
    path.quadraticCurveTo(-hw, hh, -hw, hh - cr);
    path.lineTo(-hw, -hh + cr);
    path.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
    return;
  }

  path.moveTo(-hw + cr, -hh);
  path.quadraticCurveTo(-hw, -hh, -hw, -hh + cr);
  path.lineTo(-hw, hh - cr);
  path.quadraticCurveTo(-hw, hh, -hw + cr, hh);
  path.lineTo(hw - cr, hh);
  path.quadraticCurveTo(hw, hh, hw, hh - cr);
  path.lineTo(hw, -hh + cr);
  path.quadraticCurveTo(hw, -hh, hw - cr, -hh);
  path.lineTo(-hw + cr, -hh);
}

function clampRingDims(width: number, height: number, radius: number, strokeWidth: number) {
  const hw = Math.max(0.01, width / 2);
  const hh = Math.max(0.01, height / 2);
  const cr = Math.max(0.005, Math.min(radius, hw - 1e-4, hh - 1e-4));
  const sw = Math.min(Math.max(0.002, strokeWidth), hw - 0.005, hh - 0.005);
  const ihw = Math.max(0.004, hw - sw);
  const ihh = Math.max(0.004, hh - sw);
  const icr = Math.max(0.002, Math.min(cr - sw, ihw - 1e-4, ihh - 1e-4));
  return { hw, hh, cr, sw, ihw, ihh, icr };
}

function normalizeUvToBox(geom: THREE.BufferGeometry, halfW: number, halfH: number): void {
  const uv = geom.attributes.uv;
  const spanX = halfW * 2;
  const spanY = halfH * 2;
  for (let i = 0; i < uv.count; i++) {
    const u = Math.max(0, Math.min(1, (uv.getX(i) + halfW) / spanX));
    const v = Math.max(0, Math.min(1, (uv.getY(i) + halfH) / spanY));
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

/** Cincin persegi panjang bertepi bulat datar untuk menyorot Penawaran yang dipilih. */
export function createRoundedRectRingGeometry(
  width: number,
  height: number,
  radius: number = PAPER_CORNER_RADIUS,
  strokeWidth = 0.028,
): THREE.ShapeGeometry {
  const { hw, hh, cr, ihw, ihh, icr } = clampRingDims(width, height, radius, strokeWidth);
  const outer = new THREE.Shape();
  appendRoundedRectPath(outer, hw, hh, cr, false);
  const inner = new THREE.Path();
  appendRoundedRectPath(inner, ihw, ihh, icr, true);
  outer.holes.push(inner);
  return new THREE.ShapeGeometry(outer, 10);
}

function hash2D(ix: number, iy: number, period: number, seed: number): number {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  let h = (px * 374761393 + py * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function periodicNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash2D(ix, iy, period, seed);
  const n10 = hash2D(ix + 1, iy, period, seed);
  const n01 = hash2D(ix, iy + 1, period, seed);
  const n11 = hash2D(ix + 1, iy + 1, period, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

/**
 * Masker tinta stempel karet prosedural (RGBA untuk `alphaMap` three.js, membaca kanal hijau).
 * Menggabungkan bercak rendah (`1.5 - 1.1 * blot` seperti `InkStamp.tsx`) dengan bintik serat kertas.
 */
export function generateInkStampMaskData(size = 128): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const blot = periodicNoise(u, v, 6, 7);
      const speckle = periodicNoise(u, v, 28, 3);
      const grain = periodicNoise(u, v, 56, 19);
      const mask = 1.5 - 1.1 * blot - (1 - speckle) * 0.28 - (1 - grain) * 0.14;
      const byte = Math.max(95, Math.min(255, Math.round(mask * 255)));
      const idx = (y * size + x) * 4;
      data[idx] = byte;
      data[idx + 1] = byte;
      data[idx + 2] = byte;
      data[idx + 3] = 255;
    }
  }
  return data;
}

let cachedStampAlphaMap: THREE.DataTexture | null = null;

/** Singleton `alphaMap` tinta stempel karet agar bingkai, ikon, dan teks berbagi satu tekstur GPU. */
export function getInkStampAlphaMap(): THREE.DataTexture {
  if (!cachedStampAlphaMap) {
    const size = 128;
    const tex = new THREE.DataTexture(generateInkStampMaskData(size), size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    cachedStampAlphaMap = tex;
  }
  return cachedStampAlphaMap;
}

function jitterContour(points: THREE.Vector2[], maxJitter: number, seed: number): THREE.Vector2[] {
  const n = points.length;
  return points.map((pt, i) => {
    const prev = points[(i - 1 + n) % n];
    const next = points[(i + 1) % n];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    // Normal keluar untuk kontur CCW atau masuk untuk kontur CW
    const nx = ty / len;
    const ny = -tx / len;
    const noise = periodicNoise((i / n) * 4, (seed % 7) / 7, 16, seed + i * 13) - 0.5;
    const offset = noise * 2 * maxJitter;
    return new THREE.Vector2(pt.x + nx * offset, pt.y + ny * offset);
  });
}

/**
 * Bingkai stempel karet dengan tepi bergerigi halus dan UV ternormalisasi `[0, 1]`
 * untuk dipakai bersama `alphaMap` bercak tinta.
 */
export function createStampBorderGeometry(
  width: number,
  height: number,
  radius = 0.08,
  strokeWidth = 0.022,
  seed = 3,
): THREE.ShapeGeometry {
  const { hw, hh, cr, sw, ihw, ihh, icr } = clampRingDims(width, height, radius, strokeWidth);
  const outerPath = new THREE.Path();
  appendRoundedRectPath(outerPath, hw, hh, cr, false);
  const innerPath = new THREE.Path();
  appendRoundedRectPath(innerPath, ihw, ihh, icr, true);

  const maxJitter = Math.min(0.0045, sw * 0.22);
  const outerPts = jitterContour(outerPath.getSpacedPoints(96).slice(0, -1), maxJitter, seed);
  const innerPts = jitterContour(innerPath.getSpacedPoints(96).slice(0, -1), maxJitter, seed + 41);

  const shape = new THREE.Shape(outerPts);
  shape.closePath();
  const hole = new THREE.Path(innerPts);
  hole.closePath();
  shape.holes.push(hole);

  const geom = new THREE.ShapeGeometry(shape);
  normalizeUvToBox(geom, hw, hh);
  return geom;
}

/** Geometri ikon centang (`M 4 12 L 9 17 L 20 6`) dalam koordinat Y-up berpusat di asal. */
export function createCheckIconGeometry(size = 0.12): THREE.ShapeGeometry {
  const s = size / 24;
  const hw = 0.055 * size;
  const d = hw / Math.SQRT2;
  const ax = -8 * s;
  const ay = 0;
  const bx = -3 * s;
  const by = -5 * s;
  const cx = 8 * s;
  const cy = 6 * s;

  const shape = new THREE.Shape([
    new THREE.Vector2(ax - d, ay - d),
    new THREE.Vector2(bx, by - hw * Math.SQRT2),
    new THREE.Vector2(cx + d, cy - d),
    new THREE.Vector2(cx - d, cy + d),
    new THREE.Vector2(bx, by + hw * Math.SQRT2),
    new THREE.Vector2(ax + d, ay + d),
  ]);
  shape.closePath();
  return new THREE.ShapeGeometry(shape);
}

/** Geometri ikon gembok bergaya Lucide dalam satu `ShapeGeometry` ber-UV `[0, 1]`. */
export function createLockIconGeometry(size = 0.11): THREE.ShapeGeometry {
  const s = size / 24;

  // Badan gembok: SVG x=3..21, y=11..22 dengan tebal garis 2px (setengah tebal 1px)
  const bodyShape = new THREE.Shape();
  appendRoundedRectPath(bodyShape, 10 * s, 6.5 * s, 3 * s, false);
  const bodyHole = new THREE.Path();
  appendRoundedRectPath(bodyHole, 8 * s, 4.5 * s, 1 * s, true);
  bodyShape.holes.push(bodyHole);
  // Geser pusat badan dari (0,0) ke posisi Y-up (0, -4.5 * s)
  const translatePts = (pts: THREE.Vector2[], dx: number, dy: number) =>
    pts.map((p) => new THREE.Vector2(p.x + dx, p.y + dy));
  const shiftedBody = new THREE.Shape(translatePts(bodyShape.getPoints(8).slice(0, -1), 0, -4.5 * s));
  shiftedBody.closePath();
  const shiftedHole = new THREE.Path(translatePts(bodyHole.getPoints(8).slice(0, -1), 0, -4.5 * s));
  shiftedHole.closePath();
  shiftedBody.holes.push(shiftedHole);

  // Shackle: pusat busur SVG (12, 7) -> Y-up (0, 5*s), radius dalam 4*s, radius luar 6*s, kaki turun ke y = 1*s
  const shackleCenterY = 5 * s;
  const legBottomY = 1 * s;
  const rIn = 4 * s;
  const rOut = 6 * s;
  const shackle = new THREE.Shape();
  shackle.moveTo(-rOut, legBottomY);
  shackle.lineTo(-rOut, shackleCenterY);
  shackle.absarc(0, shackleCenterY, rOut, Math.PI, 0, true);
  shackle.lineTo(rOut, legBottomY);
  shackle.lineTo(rIn, legBottomY);
  shackle.lineTo(rIn, shackleCenterY);
  shackle.absarc(0, shackleCenterY, rIn, 0, Math.PI, false);
  shackle.lineTo(-rIn, legBottomY);
  shackle.closePath();

  const geom = new THREE.ShapeGeometry([shiftedBody, shackle], 10);
  normalizeUvToBox(geom, size / 2, size / 2);
  return geom;
}
