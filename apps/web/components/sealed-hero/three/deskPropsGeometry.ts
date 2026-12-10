import * as THREE from "three";

/** Turunkan buffer RGBA bump & roughness PBR dari piksel RGBA foto kayu asli. */
export function deriveWoodPbrFromRgba(pixels: Uint8ClampedArray | Uint8Array): {
  bump: Uint8ClampedArray;
  roughness: Uint8ClampedArray;
} {
  const bump = new Uint8ClampedArray(pixels.length);
  const roughness = new Uint8ClampedArray(pixels.length);

  for (let i = 0; i < pixels.length; i += 4) {
    const lum = pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114;
    const bumpVal = Math.max(0, Math.min(255, Math.round(lum * 1.15 - 12)));
    const roughVal = Math.max(85, Math.min(235, Math.round(215 - lum * 0.42)));

    bump[i] = bumpVal;
    bump[i + 1] = bumpVal;
    bump[i + 2] = bumpVal;
    bump[i + 3] = 255;

    roughness[i] = roughVal;
    roughness[i + 1] = roughVal;
    roughness[i + 2] = roughVal;
    roughness[i + 3] = 255;
  }

  return { bump, roughness };
}

export function createErgonomicHandleGeometry(): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.32, 0, 0.37),
    new THREE.Vector3(0.47, 0, 0.355),
    new THREE.Vector3(0.51, 0, 0.25),
    new THREE.Vector3(0.44, 0, 0.145),
    new THREE.Vector3(0.3, 0, 0.125),
  ]);
  return new THREE.TubeGeometry(curve, 32, 0.029, 16, false);
}

export function createDesignerPenGeometries(): {
  barrelGeo: THREE.LatheGeometry;
  gripGeo: THREE.LatheGeometry;
  noseGeo: THREE.LatheGeometry;
  clipGeo: THREE.TubeGeometry;
} {
  const barrelPoints = [
    [0.0, 0.52],
    [0.026, 0.518],
    [0.032, 0.495],
    [0.034, 0.42],
    [0.0355, 0.18],
    [0.0345, -0.16],
    [0.031, -0.18],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const barrelGeo = new THREE.LatheGeometry(barrelPoints, 32);

  const gripPoints = [
    [0.032, -0.18],
    [0.0325, -0.22],
    [0.031, -0.35],
    [0.0285, -0.38],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const gripGeo = new THREE.LatheGeometry(gripPoints, 32);

  const nosePoints = [
    [0.0285, -0.38],
    [0.024, -0.42],
    [0.014, -0.51],
    [0.008, -0.555],
    [0.0045, -0.575],
    [0.0, -0.582],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const noseGeo = new THREE.LatheGeometry(nosePoints, 28);

  const clipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.032, 0.46, 0.0),
    new THREE.Vector3(0.052, 0.43, 0.0),
    new THREE.Vector3(0.054, 0.3, 0.0),
    new THREE.Vector3(0.05, 0.16, 0.0),
    new THREE.Vector3(0.041, 0.125, 0.0),
  ]);
  const clipGeo = new THREE.TubeGeometry(clipCurve, 24, 0.0075, 10, false);

  return { barrelGeo, gripGeo, noseGeo, clipGeo };
}
