import * as THREE from "three";
import { smoothValueNoise } from "./paperMaterial.ts";

function roundedRectSdf(px: number, py: number, hx: number, hy: number, radius: number): number {
  const qx = Math.abs(px) - (hx - radius);
  const qy = Math.abs(py) - (hy - radius);
  const outDist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inDist = Math.min(Math.max(qx, qy), 0);
  return outDist + inDist - radius;
}

/**
 * Tekstur bingkai stempel tinta karet prosedural (RGB putih + alpha berbercak)
 * agar bisa diwarnai lewat `material.color` (`theme.successBorder`).
 */
export function generateStampFrameTextureData(width = 256, height = 96): Uint8Array {
  const data = new Uint8Array(width * height * 4);
  const pad = Math.max(3, Math.round(height * 0.05));
  const hx = width / 2 - pad;
  const hy = height / 2 - pad;
  const radius = Math.min(hx, hy, Math.round(height * 0.22));
  const strokeHalf = Math.max(2, height * 0.042);

  for (let y = 0; y < height; y++) {
    const py = y + 0.5 - height / 2;
    for (let x = 0; x < width; x++) {
      const px = x + 0.5 - width / 2;
      const grain =
        smoothValueNoise(x * 0.35, y * 0.35, 13) * 0.65 +
        smoothValueNoise(x * 0.85, y * 0.85, 37) * 0.35;
      const dist = roundedRectSdf(px, py, hx, hy, radius) + (grain - 0.5) * 2.2;
      const edgeAlpha = Math.max(0, Math.min(1, strokeHalf + 0.8 - Math.abs(dist)));

      const blot = smoothValueNoise(x * 0.14, y * 0.14, 71);
      // Tinta pekat di sebagian besar tepi, menipis di bercak seperti stempel karet.
      const inkMask = Math.max(0.28, Math.min(1, 1.35 - 0.95 * blot));
      const alpha = Math.round(edgeAlpha * inkMask * 255);

      const idx = (y * width + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = alpha;
    }
  }

  return data;
}

let cachedStampFrameTexture: THREE.DataTexture | null = null;

/** Singleton tekstur bingkai stempel tinta bersama untuk stempel 3D (Terkunci / Lunas). */
export function getStampFrameTexture(): THREE.DataTexture {
  if (!cachedStampFrameTexture) {
    const width = 256;
    const height = 96;
    const tex = new THREE.DataTexture(generateStampFrameTextureData(width, height), width, height, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    cachedStampFrameTexture = tex;
  }
  return cachedStampFrameTexture;
}
