import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import {
  createDesignerPenGeometries,
  createErgonomicHandleGeometry,
  deriveWoodPbrFromRgba,
} from "./deskPropsGeometry.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const DESK_SURFACE_TSX = join(HERE, "DeskSurface3D.tsx");
const MACBOOK_TSX = join(HERE, "MacBookPro3D.tsx");
const DESK_PHOTO_PATH = join(HERE, "..", "..", "..", "public", "hero", "desk-smoked.jpg");

function assertFiniteGeometry(geo: THREE.BufferGeometry, label: string): THREE.Box3 {
  const pos = geo.getAttribute("position");
  assert.ok(pos && pos.count > 0, `${label} has empty position attribute`);
  for (let i = 0; i < pos.count; i++) {
    assert.ok(Number.isFinite(pos.getX(i)), `${label} non-finite X at ${i}`);
    assert.ok(Number.isFinite(pos.getY(i)), `${label} non-finite Y at ${i}`);
    assert.ok(Number.isFinite(pos.getZ(i)), `${label} non-finite Z at ${i}`);
  }
  geo.computeBoundingBox();
  assert.ok(geo.boundingBox, `${label} missing boundingBox`);
  return geo.boundingBox;
}

test("deriveWoodPbrFromRgba maps darker pores to deeper bump and rougher finish within PBR bounds", () => {
  // 4 RGBA pixels: black, dark pore, warm grain, pure white
  const pixels = new Uint8ClampedArray([
    0, 0, 0, 255,
    24, 16, 10, 255,
    184, 152, 120, 255,
    255, 255, 255, 255,
  ]);

  const a = deriveWoodPbrFromRgba(pixels);
  const b = deriveWoodPbrFromRgba(pixels);

  assert.equal(a.bump.length, pixels.length);
  assert.equal(a.roughness.length, pixels.length);
  assert.deepEqual(a.bump, b.bump);
  assert.deepEqual(a.roughness, b.roughness);

  // Grayscale RGB and opaque alpha for every pixel, roughness clamped to [85, 235].
  for (let p = 0; p < 4; p++) {
    const i = p * 4;
    assert.equal(a.bump[i], a.bump[i + 1]);
    assert.equal(a.bump[i], a.bump[i + 2]);
    assert.equal(a.bump[i + 3], 255);

    assert.equal(a.roughness[i], a.roughness[i + 1]);
    assert.equal(a.roughness[i], a.roughness[i + 2]);
    assert.equal(a.roughness[i + 3], 255);
    assert.ok(a.roughness[i] >= 85 && a.roughness[i] <= 235, `roughness ${a.roughness[i]} out of [85, 235]`);
  }

  // Dark pore (pixel 1) vs light grain (pixel 2): dark pore has lower bump and higher roughness.
  assert.ok(a.bump[4] < a.bump[8], `expected dark pore bump (${a.bump[4]}) < light grain bump (${a.bump[8]})`);
  assert.ok(
    a.roughness[4] > a.roughness[8],
    `expected dark pore roughness (${a.roughness[4]}) > light grain roughness (${a.roughness[8]})`,
  );
});

test("createErgonomicHandleGeometry produces a finite tube anchored near the mug wall", () => {
  const geo = createErgonomicHandleGeometry();
  try {
    const box = assertFiniteGeometry(geo, "mugHandle");
    assert.ok(box.min.x >= 0.25 && box.max.x <= 0.56, `handle X bounds unexpected: [${box.min.x}, ${box.max.x}]`);
    assert.ok(box.min.z >= 0.08 && box.max.z <= 0.42, `handle Z bounds unexpected: [${box.min.z}, ${box.max.z}]`);
  } finally {
    geo.dispose();
  }
});

test("createDesignerPenGeometries connects barrel, grip, nose seamlessly and clears clip outside barrel", () => {
  const { barrelGeo, gripGeo, noseGeo, clipGeo } = createDesignerPenGeometries();
  try {
    const barrelBox = assertFiniteGeometry(barrelGeo, "penBarrel");
    const gripBox = assertFiniteGeometry(gripGeo, "penGrip");
    const noseBox = assertFiniteGeometry(noseGeo, "penNose");
    const clipBox = assertFiniteGeometry(clipGeo, "penClip");

    // Barrel -> grip -> nose meet seamlessly along Y.
    assert.ok(Math.abs(barrelBox.min.y - gripBox.max.y) < 1e-4, "gap between barrel and grip");
    assert.ok(Math.abs(gripBox.min.y - noseBox.max.y) < 1e-4, "gap between grip and nose");
    assert.ok(barrelBox.max.y > 0.5 && noseBox.min.y < -0.57, "pen length outside expected range");

    // Pocket clip extends radially outside the barrel radius.
    assert.ok(clipBox.max.x > barrelBox.max.x, "pen clip must protrude beyond barrel radius");
  } finally {
    barrelGeo.dispose();
    gripGeo.dispose();
    noseGeo.dispose();
    clipGeo.dispose();
  }
});

test("DeskSurface3D ships valid desk-smoked.jpg, keyed PBR material, and MacBook screen obeys non-escrow copy", () => {
  const deskSrc = readFileSync(DESK_SURFACE_TSX, "utf8");
  assert.match(
    deskSrc,
    /key="photo-smoked-teak"/,
    "smoked teak material must be keyed so Three.js recompiles shader with USE_MAP",
  );

  const bytes = readFileSync(DESK_PHOTO_PATH);
  assert.ok(bytes.length > 20_000, "desk-smoked.jpg should be a real non-empty photo");
  assert.equal(bytes[0], 0xff);
  assert.equal(bytes[1], 0xd8);

  const macSrc = readFileSync(MACBOOK_TSX, "utf8");
  assert.doesNotMatch(macSrc, /\b(saldo|dompet|dana ditahan|escrow)\b/i, "MacBook screen must stay non-escrow");
});
