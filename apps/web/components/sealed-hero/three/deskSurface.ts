import * as THREE from "three";
import { smoothValueNoise } from "./paperMaterial.ts";

export const DESK_SHADOW_Z = -0.06;
export const DESK_SURFACE_Z = DESK_SHADOW_Z - 0.01;
export const DESK_COFFEE_RING_Z = DESK_SURFACE_Z + 0.004;
export const DESK_PLANE_SIZE = [28, 22] as const;
export const DESK_WOOD_REPEAT = [4, 3.2] as const;

export const DESK_COFFEE_RING = {
  position: [-3.2, 1.8, DESK_COFFEE_RING_Z] as readonly [number, number, number],
  radius: 0.5,
  size: 1.25,
} as const;

export type DeskWoodColors = {
  readonly grain: string;
  readonly highlight: string;
};

function parseHexRgb(hex: string): readonly [number, number, number] {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/**
 * Tekstur serat kayu meja kerja yang tileable dan deterministik dengan kanal alpha translucent,
 * sehingga warna dasar meja CSS (`.desk`), key light, dan vignette tetap menyatu tanpa garis sambung.
 */
export function generateDeskWoodTextureData(size = 512, colors: DeskWoodColors): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  const grainRgb = parseHexRgb(colors.grain);
  const highlightRgb = parseHexRgb(colors.highlight);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Kedua pengali sumbu harus kelipatan bulat `period` karena `hash2D` membungkus X dan Y dengan period sama.
      const plank = smoothValueNoise(u * 2, v * 4, 211, 2);
      const warp = smoothValueNoise(u * 4, v * 4, 223, 4);
      const ring = 0.5 + 0.5 * Math.sin((v * 5 + warp * 1.4) * Math.PI * 2);
      const fiber = smoothValueNoise(u * 6, v * 48, 241, 6);
      const pore = smoothValueNoise(u * 16, v * 64, 257, 16);

      const tone = ring * 0.42 + fiber * 0.34 + plank * 0.14 + pore * 0.1;
      const idx = (y * size + x) * 4;

      if (tone < 0.48) {
        const strength = (0.48 - tone) / 0.48;
        data[idx] = grainRgb[0];
        data[idx + 1] = grainRgb[1];
        data[idx + 2] = grainRgb[2];
        data[idx + 3] = Math.round(strength * 78);
      } else if (tone > 0.52) {
        const strength = (tone - 0.52) / 0.48;
        data[idx] = highlightRgb[0];
        data[idx + 1] = highlightRgb[1];
        data[idx + 2] = highlightRgb[2];
        data[idx + 3] = Math.round(strength * 48);
      } else {
        data[idx] = grainRgb[0];
        data[idx + 1] = grainRgb[1];
        data[idx + 2] = grainRgb[2];
        data[idx + 3] = 2;
      }
    }
  }

  return data;
}

/**
 * Masker noda cincin gelas kopi prosedural (RGB putih + alpha organik)
 * untuk diwarnai lewat `material.color` (`theme.coffeeRing`) dan `theme.coffeeRingOpacity`.
 */
export function generateCoffeeRingTextureData(size = 256): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  const half = size / 2;

  for (let y = 0; y < size; y++) {
    const ny = (y + 0.5 - half) / half;
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5 - half) / half;
      const r = Math.hypot(nx, ny);
      const idx = (y * size + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;

      if (r >= 0.94) {
        data[idx + 3] = 0;
        continue;
      }

      const angle = Math.atan2(ny, nx);
      const ca = Math.cos(angle);
      const sa = Math.sin(angle);
      const angNoise = smoothValueNoise(ca * 2.5 + 4, sa * 2.5 + 4, 311);
      const grain = smoothValueNoise(nx * 14 + 20, ny * 14 + 20, 337);

      const rimR = 0.72 + (angNoise - 0.5) * 0.045;
      const outerRim = Math.exp(-(((r - rimR) / 0.032) ** 2));
      const innerRim = 0.45 * Math.exp(-(((r - (rimR - 0.055)) / 0.025) ** 2));

      // Satu sisi lengkung lebih pekat dan sisi seberang terputus seperti sisa kopi mengering.
      const arcWeight = clamp01(0.55 + 0.48 * (ca * 0.65 - sa * 0.76) + (angNoise - 0.5) * 0.35);
      const sediment = 0.65 + 0.35 * grain;
      const ringAlpha = (outerRim + innerRim) * arcWeight * sediment;

      // Dua tetes kecil deterministik di dekat cincin (tetap di luar pusat agar bagian tengah bersih).
      const dropA = Math.exp(-((Math.hypot(nx + 0.34, ny - 0.42) / 0.036) ** 2)) * 0.55;
      const dropB = Math.exp(-((Math.hypot(nx - 0.48, ny + 0.28) / 0.026) ** 2)) * 0.42;

      data[idx + 3] = Math.min(230, Math.round(clamp01(ringAlpha + dropA + dropB) * 230));
    }
  }

  return data;
}

export function createDeskWoodTexture(colors: DeskWoodColors, size = 512): THREE.DataTexture {
  const tex = new THREE.DataTexture(generateDeskWoodTextureData(size, colors), size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(...DESK_WOOD_REPEAT);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export function createCoffeeRingTexture(size = 256): THREE.DataTexture {
  const tex = new THREE.DataTexture(generateCoffeeRingTextureData(size), size, size, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
