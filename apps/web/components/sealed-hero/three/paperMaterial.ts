import * as THREE from "three";
import type { HeroTheme } from "./theme.ts";

export const PAPER_THICKNESS = 0.048;
export const PAPER_CORNER_RADIUS = 0.12;
export const PAPER_BEVEL = 0.005;
export const PAPER_FRONT_Z = PAPER_THICKNESS / 2 + 0.002;
/** Di bawah opacity ini benda berhenti menjatuhkan bayangan. */
export const SHADOW_CAST_MIN_OPACITY = 0.35;

/** Rupa permukaan lembar: `matte` kertas berserat biasa, `photo` kertas foto yang lebih licin, `thermal` kertas struk. */
export const PAPER_FINISH = {
  matte: { roughness: 1, fiber: true, bumpFactor: 1, sheenFactor: 1, clearcoat: 0.06, clearcoatRoughness: 0.5 },
  photo: { roughness: 0.38, fiber: false, bumpFactor: 0.15, sheenFactor: 1, clearcoat: 0.7, clearcoatRoughness: 0.16 },
  thermal: { roughness: 1, fiber: true, bumpFactor: 0.5, sheenFactor: 0.4, clearcoat: 0.2, clearcoatRoughness: 0.34 },
} as const;


export function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const hw = Math.max(0.01, width / 2);
  const hh = Math.max(0.01, height / 2);
  const cr = Math.max(0.005, Math.min(radius, hw - 1e-4, hh - 1e-4));

  const shape = new THREE.Shape();
  shape.moveTo(-hw + cr, -hh);
  shape.lineTo(hw - cr, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  shape.lineTo(hw, hh - cr);
  shape.quadraticCurveTo(hw, hh, hw - cr, hh);
  shape.lineTo(-hw + cr, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  shape.lineTo(-hw, -hh + cr);
  shape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return shape;
}

/**
 * Geometri kartu kertas bertebal dengan sudut membulat dan bevel halus.
 * Group 0 = muka depan & belakang, group 1 = tepi potongan kertas (bevel + sisi tebal).
 */
export function createPaperGeometry(
  width: number,
  height: number,
  radius: number = PAPER_CORNER_RADIUS,
): THREE.ExtrudeGeometry {
  const shape = createRoundedRectShape(width - PAPER_BEVEL * 2, height - PAPER_BEVEL * 2, radius - PAPER_BEVEL);

  const depth = Math.max(0.002, PAPER_THICKNESS - PAPER_BEVEL * 2);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: PAPER_BEVEL,
    bevelSize: PAPER_BEVEL,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geom.translate(0, 0, -depth / 2);
  return geom;
}

/** Tinggi angkat tepi bawah lembar A4 (Kontrak dan Addendum). */
export const SHEET_CURL = 0.04;
/** Bagian bawah lembar yang ikut melengkung (fraksi tinggi). */
const PAPER_CURL_SPAN = 0.16;

/**
 * Angkat z lembar di titik (x, y): nol di atas `PAPER_CURL_SPAN`, naik kuadratik ke tepi bawah,
 * sedikit lebih tinggi di sudut kanan agar terasa seperti kertas yang ujungnya terangkat.
 * Dipakai juga untuk menaruh teks/tinta di atas permukaan yang melengkung.
 */
export function paperCurlZ(x: number, y: number, width: number, height: number, curl: number): number {
  const v = y / height + 0.5;
  const s = Math.max(0, Math.min(1, (PAPER_CURL_SPAN - v) / PAPER_CURL_SPAN));
  if (s === 0) return 0;
  const u = Math.max(0, Math.min(1, x / width + 0.5));
  return curl * s * s * (0.6 + 0.4 * u);
}

/**
 * Lembar kertas bersegmen (sudut tajam seperti A4) yang tepi bawahnya melengkung lewat `paperCurlZ`.
 * Tebal sama dengan `createPaperGeometry`; group 0 = muka depan & belakang, group 1 = sisi tebal.
 * `torn` membuat tepi atas dan bawah bergerigi seperti struk yang disobek.
 */
export function createCurledPaperGeometry(
  width: number,
  height: number,
  curl: number,
  torn?: { readonly teeth: number; readonly depth: number },
): THREE.BufferGeometry {
  const columns = torn ? torn.teeth * 2 : 12;
  const geom = new THREE.BoxGeometry(width, height, PAPER_THICKNESS, columns, 24, 1);
  // Urutan group BoxGeometry: +x, -x, +y, -y, +z, -z. Muka ±z memakai material kertas.
  for (const [i, group] of geom.groups.entries()) group.materialIndex = i >= 4 ? 0 : 1;
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    // Kolom ganjil pada tepi atas/bawah ditarik ke dalam; sudut (kolom genap) tetap di ukuran kotak.
    if (torn && Math.abs(Math.abs(y) - height / 2) < 1e-4 && Math.round((x / width + 0.5) * columns) % 2 === 1) {
      y -= Math.sign(y) * torn.depth;
      pos.setY(i, y);
    }
    pos.setZ(i, pos.getZ(i) + paperCurlZ(x, y, width, height, curl));
  }
  geom.computeVertexNormals();
  return geom;
}

/** Geometri datar sisi belakang/lapisan kartu bertepi bulat dengan UV ternormalisasi [0, 1]. */
export function createPaperBackGeometry(
  width: number,
  height: number,
  radius: number = PAPER_CORNER_RADIUS,
): THREE.ShapeGeometry {
  const hw = Math.max(0.01, width / 2 - PAPER_BEVEL);
  const hh = Math.max(0.01, height / 2 - PAPER_BEVEL);
  const shape = createRoundedRectShape(hw * 2, hh * 2, radius - PAPER_BEVEL);
  const geom = new THREE.ShapeGeometry(shape, 8);
  const uv = geom.attributes.uv;
  const spanX = hw * 2;
  const spanY = hh * 2;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) + hw) / spanX, (uv.getY(i) + hh) / spanY);
  }
  uv.needsUpdate = true;
  return geom;
}

function hash2D(ix: number, iy: number, period: number | null, seed: number): number {
  const px = period === null ? ix : ((ix % period) + period) % period;
  const py = period === null ? iy : ((iy % period) + period) % period;
  let h = (px * 374761393 + py * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** Noise 2D bilinear smoothstep; gunakan `period` positif agar menyambung tanpa garis (tileable), atau `null` untuk bidang tak berulang. */
export function smoothValueNoise(x: number, y: number, seed: number, period: number | null = null): number {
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

function periodicNoise(u: number, v: number, period: number, seed: number): number {
  return smoothValueNoise(u * period, v * period, seed, period);
}

/**
 * Tekstur prosedural deterministik untuk serat kertas & variasi roughness yang menyambung tanpa garis (tileable).
 * Rentang roughness dijaga di [185, 238] (efektif 0.72–0.93 saat roughness=1) agar kertas terasa doff dengan sedikit kilap halus.
 */
export function generatePaperTextureData(size = 256): { bump: Uint8Array; roughness: Uint8Array } {
  const bump = new Uint8Array(size * size * 4);
  const roughness = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Tiga oktaf noise berulang + serat halus berarah agar terasa seperti kertas katun.
      const coarse = periodicNoise(u, v, 8, 11);
      const medium = periodicNoise(u, v, 24, 29);
      const fine = periodicNoise(u, v, 64, 53);
      const fiberA = periodicNoise((u * 2 + v * 0.5) % 1, v, 48, 71);
      const fiberB = periodicNoise(u, (v * 2 - u * 0.4 + 1) % 1, 48, 97);
      const tooth = coarse * 0.25 + medium * 0.3 + fine * 0.25 + (fiberA * 0.5 + fiberB * 0.5) * 0.2;

      const bumpByte = Math.max(0, Math.min(255, Math.round(tooth * 255)));
      const roughByte = Math.max(185, Math.min(238, Math.round(185 + (1 - tooth) * 53)));

      const idx = (y * size + x) * 4;
      bump[idx] = bumpByte;
      bump[idx + 1] = bumpByte;
      bump[idx + 2] = bumpByte;
      bump[idx + 3] = 255;

      roughness[idx] = roughByte;
      roughness[idx + 1] = roughByte;
      roughness[idx + 2] = roughByte;
      roughness[idx + 3] = 255;
    }
  }

  return { bump, roughness };
}

/**
 * Serat kertas thermal: butir halus dengan serat memanjang searah gulungan, tileable dan deterministik.
 * Roughness di [120, 160], lebih licin daripada kertas katun.
 */
export function generateThermalTextureData(size = 256): { bump: Uint8Array; roughness: Uint8Array } {
  const bump = new Uint8Array(size * size * 4).fill(255);
  const roughness = new Uint8Array(size * size * 4).fill(255);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const grain = periodicNoise(u, v, 32, 131);
      // Frekuensi u kelipatan periode 8, jadi serat tetap menyambung antar tile.
      const streak = smoothValueNoise(u * 32, v * 8, 173, 8);
      const tooth = grain * 0.5 + streak * 0.5;
      const idx = (y * size + x) * 4;
      bump.fill(Math.round(tooth * 255), idx, idx + 3);
      roughness.fill(Math.round(120 + (1 - tooth) * 40), idx, idx + 3);
    }
  }

  return { bump, roughness };
}

export type PaperTextures = {
  bumpMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
};

function createTileTexture(data: Uint8Array, size: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.6, 1.6);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function createPaperTextures(generate: typeof generatePaperTextureData): PaperTextures {
  const size = 256;
  const { bump, roughness } = generate(size);
  return { bumpMap: createTileTexture(bump, size), roughnessMap: createTileTexture(roughness, size) };
}

let cachedTextures: PaperTextures | null = null;
let cachedThermalTextures: PaperTextures | null = null;

/** Singleton tekstur serat kertas bersama agar semua kartu memakai satu pasangan map di GPU. */
export function getPaperTextures(): PaperTextures {
  return (cachedTextures ??= createPaperTextures(generatePaperTextureData));
}

/** Singleton tekstur serat kertas thermal untuk struk Pembayaran. */
export function getThermalTextures(): PaperTextures {
  return (cachedThermalTextures ??= createPaperTextures(generateThermalTextureData));
}

/** Material muka kertas bersama menurut `PAPER_FINISH`; warnanya diisi `applyPaperFaceTheme`. */
export function createPaperFaceMaterial(finish: keyof typeof PAPER_FINISH = "matte"): THREE.MeshPhysicalMaterial {
  const { bumpMap, roughnessMap } = finish === "thermal" ? getThermalTextures() : getPaperTextures();
  const surface = PAPER_FINISH[finish];
  return new THREE.MeshPhysicalMaterial({
    roughness: surface.roughness,
    roughnessMap: surface.fiber ? roughnessMap : null,
    bumpMap,
    metalness: 0,
    sheenRoughness: 0.48,
    specularIntensity: 0.55,
    clearcoat: surface.clearcoat,
    clearcoatRoughness: surface.clearcoatRoughness,
    envMapIntensity: 0,
  });
}

export function applyPaperFaceTheme(
  material: THREE.MeshPhysicalMaterial,
  theme: HeroTheme,
  color: string,
  finish: keyof typeof PAPER_FINISH = "matte",
): void {
  material.color.set(color);
  material.bumpScale = theme.paperBumpScale * PAPER_FINISH[finish].bumpFactor;
  material.sheen = theme.paperSheenIntensity * PAPER_FINISH[finish].sheenFactor;
  material.sheenColor.set(theme.paperSheen);
}

/** Terapkan opacity induk secara hierarkis, mengalikan `userData.opacityScale` pada subtree anak (mis. stempel/badge) kecuali `userData.ownOpacity`. */
export function applyOpacityTree(obj: THREE.Object3D, parentOpacity: number): void {
  if (obj.userData.ownOpacity) return;
  const scale = typeof obj.userData.opacityScale === "number" ? obj.userData.opacityScale : 1;
  const effective = parentOpacity * scale;
  if (obj instanceof THREE.Mesh && obj.material) {
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      mat.transparent = true;
      mat.opacity = effective;
    }
  }
  for (const child of obj.children) {
    applyOpacityTree(child, effective);
  }
}
