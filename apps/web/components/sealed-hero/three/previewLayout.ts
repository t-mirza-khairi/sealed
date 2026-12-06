import * as THREE from "three";
import { CARD_BOXES, WORLD_UNIT, boxSizeToThree, type CardBox, type ScenePose, type ShadowPose } from "../pose.ts";
import { PAPER_FRONT_Z, paperCurlZ } from "./paperMaterial.ts";

export const HERO_FONTS = {
  regular: "/fonts/inter-latin-400-normal.woff",
  medium: "/fonts/inter-latin-500-normal.woff",
} as const;

export function prepareSdfText(troika: THREE.Mesh): void {
  const raw = troika?.material;
  if (!raw) return;
  const mats = Array.isArray(raw) ? raw : [raw];
  for (const mat of mats) {
    let changed = false;
    if (mat.toneMapped) {
      mat.toneMapped = false;
      changed = true;
    }
    if (mat.depthWrite) {
      mat.depthWrite = false;
      changed = true;
    }
    if (changed) mat.needsUpdate = true;
  }
}

export type TroikaTextMesh = THREE.Mesh & { fillOpacity: number };

export function setTroikaFillOpacity(mesh: TroikaTextMesh, opacity: number): void {
  mesh.fillOpacity = opacity;
  const raw = mesh.material;
  if (!raw) return;
  const mats = Array.isArray(raw) ? raw : [raw];
  for (const mat of mats) mat.opacity = 1;
}

/** Atur transparansi & depthWrite material padat hanya saat status transparansinya berubah. */
export function syncSolidOpacity(mat: THREE.Material, opacity: number): void {
  const transparent = opacity < 0.999;
  if (mat.transparent !== transparent) {
    mat.transparent = transparent;
    mat.depthWrite = !transparent;
    mat.needsUpdate = true;
  }
  mat.opacity = opacity;
}

export const PREVIEW_ART = {
  width: 2.64,
  height: 2.3,
  centerY: 0.17,
  bg: "#FAECE7",
  bgBottom: "#F4CFB8",
  accent: "#993C1D",
  ink: "#712B13",
  /** Badge logo di bawah segel; lebih kecil dari SEAL_SIZE/2 agar tertutup penuh sebelum segel pecah. */
  badgeRadius: 0.34,
  tagBg: "#F0EEEA",
  sun: "#F2A65A",
  /** y dunia deret swatch palet di bawah tagline. */
  swatchY: -0.82,
  palette: ["#712B13", "#993C1D", "#E07A3F", "#F2A65A", "#FAECE7"],
} as const;

/** Cetakan foto: tinggi lengkung tepi bawah dan posisi keterangan di margin bawah (tepi kanan teks kanan). */
export const PREVIEW_PRINT = { curl: 0.04, captionX: 1.32, captionY: -1.36 } as const;

const [PRINT_W, PRINT_H] = boxSizeToThree(CARD_BOXES.preview);

/** z permukaan depan cetakan foto di (x, y), ikut lengkung tepi bawahnya. */
export const previewFrontZ = (x: number, y: number) =>
  PAPER_FRONT_Z + paperCurlZ(x, y, PRINT_W, PRINT_H, PREVIEW_PRINT.curl);

export const PIN_SPOT = {
  leftPct: 0.62,
  topPct: 0.3,
  x: 0.36,
  y: 0.6,
} as const;

export const PIN_BOX: CardBox = { left: 186, top: 90, width: 0, height: 0 };

// Setinggi mungkin di atas pin: struk Pembayaran lebih dekat ke kamera, jadi di layar ia naik melewati posisi datarnya.
export const AI_CHIP_BOX: CardBox = { left: 200, top: 20, width: 190, height: 26 };
export const CONFIRMED_CHIP_BOX: CardBox = { left: 200, top: 20, width: 128, height: 26 };

export type WatermarkThree = {
  visible: boolean;
  opacity: number;
  fillOpacity: number;
  outlineBlur: number;
  outlineOpacity: number;
};

/** Pemetaan pose watermark PREVIEW (opacity & blur) ke parameter Troika SDF text. */
export function watermarkToThree(
  watermark: ScenePose["watermark"],
  previewOpacity: number,
): WatermarkThree {
  const opacity = previewOpacity * watermark.opacity;
  const blurT = Math.min(1, Math.max(0, watermark.blur / 3));
  return {
    visible: opacity > 0.001,
    opacity,
    fillOpacity: opacity * (1 - blurT * 0.45),
    outlineBlur: blurT * 0.04,
    outlineOpacity: opacity * blurT * 0.8,
  };
}

export type PinShadowThree = {
  visible: boolean;
  offset: readonly [number, number];
  scale: number;
  opacity: number;
};

/** Pemetaan bayangan jatuh pin Permintaan di atas kartu Preview ke unit dunia three.js. */
export function pinShadowToThree(shadow: ShadowPose, previewOpacity: number): PinShadowThree {
  const opacity = previewOpacity * shadow.opacity;
  return {
    visible: opacity > 0.001,
    offset: [shadow.offsetX * WORLD_UNIT + 0, -shadow.offsetY * WORLD_UNIT + 0],
    scale: 1 + shadow.spread / 6,
    opacity,
  };
}

/** Piringan radial halus deterministik untuk bayangan jatuh pin di permukaan Preview. */
export function generateSoftDiscTextureData(size = 64): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ny = ((y + 0.5) / size) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const nx = ((x + 0.5) / size) * 2 - 1;
      const r = Math.hypot(nx, ny);
      const alpha = r >= 1 ? 0 : Math.round(255 * Math.exp(-3.8 * r * r) * (1 - r * r));
      const idx = (y * size + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = alpha;
    }
  }
  return data;
}

let cachedPinShadowTexture: THREE.DataTexture | null = null;

/** Singleton tekstur bayangan lembut pin Permintaan. */
export function getPinShadowTexture(): THREE.DataTexture {
  if (!cachedPinShadowTexture) {
    const size = 64;
    const tex = new THREE.DataTexture(generateSoftDiscTextureData(size), size, size, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    cachedPinShadowTexture = tex;
  }
  return cachedPinShadowTexture;
}
