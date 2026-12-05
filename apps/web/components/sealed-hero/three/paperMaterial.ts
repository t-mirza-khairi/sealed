import * as THREE from "three";

export const PAPER_THICKNESS = 0.048;
export const PAPER_CORNER_RADIUS = 0.12;
export const PAPER_BEVEL = 0.005;
export const PAPER_FRONT_Z = PAPER_THICKNESS / 2 + 0.002;
export const PAPER_BACK_Z = -PAPER_THICKNESS / 2 - 0.002;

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

export type PaperTextures = {
  bumpMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
};

let cachedTextures: PaperTextures | null = null;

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

/** Singleton tekstur serat kertas bersama agar semua kartu memakai satu pasangan map di GPU. */
export function getPaperTextures(): PaperTextures {
  if (!cachedTextures) {
    const size = 256;
    const { bump, roughness } = generatePaperTextureData(size);
    cachedTextures = {
      bumpMap: createTileTexture(bump, size),
      roughnessMap: createTileTexture(roughness, size),
    };
  }
  return cachedTextures;
}

/** Terapkan opacity induk secara hierarkis, mengalikan `userData.opacityScale` pada subtree anak (mis. cincin sorotan/stempel). */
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
