import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DESK_REST_SHOT, cameraToThree } from "../pose.ts";
import { DESK_TOP_Z, STUDIO_DESK } from "./deskSurface.ts";
import {
  CREAM_WALL_PAINT,
  OUTDOOR_PHOTO_PLANE,
  STUDIO_WALL_BOUNDS,
  STUDIO_WINDOW_OPENING,
  computeStudioWallSlabs,
  generateCreamPaintTextureData,
} from "./studioBackdrop.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const STUDIO_BACKDROP_TSX = join(HERE, "StudioBackdrop3D.tsx");
const WINDOW_PHOTO_PATH = join(HERE, "..", "..", "..", "public", "hero", "window-atelier.jpg");

test("computeStudioWallSlabs tiles the studio back wall around the window with zero gaps or overlaps", () => {
  const slabs = computeStudioWallSlabs(STUDIO_WALL_BOUNDS, STUDIO_WINDOW_OPENING);
  assert.equal(slabs.length, 4);

  const wallArea =
    (STUDIO_WALL_BOUNDS.maxX - STUDIO_WALL_BOUNDS.minX) * (STUDIO_WALL_BOUNDS.maxY - STUDIO_WALL_BOUNDS.minY);
  const windowArea =
    (STUDIO_WINDOW_OPENING.right - STUDIO_WINDOW_OPENING.left) *
    (STUDIO_WINDOW_OPENING.top - STUDIO_WINDOW_OPENING.bottom);
  const slabAreaSum = slabs.reduce((acc, s) => acc + s.width * s.height, 0);
  assert.ok(Math.abs(slabAreaSum - (wallArea - windowArea)) < 1e-6);

  // Verify no slab overlaps the window interior and every slab stays inside wall bounds.
  for (const s of slabs) {
    const x0 = s.cx - s.width / 2;
    const x1 = s.cx + s.width / 2;
    const y0 = s.cy - s.height / 2;
    const y1 = s.cy + s.height / 2;
    assert.ok(x0 >= STUDIO_WALL_BOUNDS.minX - 1e-6 && x1 <= STUDIO_WALL_BOUNDS.maxX + 1e-6);
    assert.ok(y0 >= STUDIO_WALL_BOUNDS.minY - 1e-6 && y1 <= STUDIO_WALL_BOUNDS.maxY + 1e-6);

    const overlapsWindowX = x1 > STUDIO_WINDOW_OPENING.left + 1e-6 && x0 < STUDIO_WINDOW_OPENING.right - 1e-6;
    const overlapsWindowY = y1 > STUDIO_WINDOW_OPENING.bottom + 1e-6 && y0 < STUDIO_WINDOW_OPENING.top - 1e-6;
    assert.equal(overlapsWindowX && overlapsWindowY, false, `slab ${s.id} overlaps window opening`);
  }
});

test("desktop camera sightlines through the window corners all land inside the outdoor photo plane", () => {
  const cam = cameraToThree(DESK_REST_SHOT.desktop);
  const wallY = STUDIO_DESK.backEdgeY + 0.04;
  const photoDepth = -OUTDOOR_PHOTO_PLANE.z; // positive offset in +Y behind wall
  const photoMinX = OUTDOOR_PHOTO_PLANE.cx - OUTDOOR_PHOTO_PLANE.width / 2;
  const photoMaxX = OUTDOOR_PHOTO_PLANE.cx + OUTDOOR_PHOTO_PLANE.width / 2;
  const photoMinY = OUTDOOR_PHOTO_PLANE.cy - OUTDOOR_PHOTO_PLANE.height / 2;
  const photoMaxY = OUTDOOR_PHOTO_PLANE.cy + OUTDOOR_PHOTO_PLANE.height / 2;

  // Check visible window corners from desk level up to viewport top (~2.6 units above desk).
  const samplePoints: Array<[number, number]> = [
    [STUDIO_WINDOW_OPENING.left, STUDIO_WINDOW_OPENING.bottom],
    [STUDIO_WINDOW_OPENING.right, STUDIO_WINDOW_OPENING.bottom],
    [STUDIO_WINDOW_OPENING.left, 2.6],
    [STUDIO_WINDOW_OPENING.right, 2.6],
    [(STUDIO_WINDOW_OPENING.left + STUDIO_WINDOW_OPENING.right) / 2, 1.4],
  ];

  for (const [wx, wyLocal] of samplePoints) {
    const wzWorld = DESK_TOP_Z + wyLocal;
    const dyToWall = wallY - cam.position[1];
    const t = photoDepth / dyToWall;
    const hitX = wx + t * (wx - cam.position[0]);
    const hitYLocal = wyLocal + t * (wzWorld - cam.position[2]);

    assert.ok(
      hitX >= photoMinX && hitX <= photoMaxX,
      `ray through (${wx}, ${wyLocal}) misses outdoor photo X=${hitX.toFixed(2)} outside [${photoMinX}, ${photoMaxX}]`,
    );
    assert.ok(
      hitYLocal >= photoMinY && hitYLocal <= photoMaxY,
      `ray through (${wx}, ${wyLocal}) misses outdoor photo Y=${hitYLocal.toFixed(2)} outside [${photoMinY}, ${photoMaxY}]`,
    );
  }
});

test("generateCreamPaintTextureData produces deterministic, tileable, non-flat eggshell paint maps", () => {
  const size = 64;
  const a = generateCreamPaintTextureData(size);
  const b = generateCreamPaintTextureData(size);

  assert.equal(a.color.length, size * size * 4);
  assert.equal(a.bump.length, size * size * 4);
  assert.equal(a.roughness.length, size * size * 4);
  assert.deepEqual(a.color, b.color);
  assert.deepEqual(a.bump, b.bump);

  let minR = 255;
  let maxR = 0;
  let minBump = 255;
  let maxBump = 0;
  for (let i = 0; i < size * size; i++) {
    const r = a.color[i * 4];
    const bump = a.bump[i * 4];
    const rough = a.roughness[i * 4];
    minR = Math.min(minR, r);
    maxR = Math.max(maxR, r);
    minBump = Math.min(minBump, bump);
    maxBump = Math.max(maxBump, bump);
    assert.ok(rough >= 150 && rough <= 248, `roughness ${rough} out of matte eggshell bounds`);
  }
  assert.ok(maxR - minR >= 8, `cream wall paint color variation too flat: [${minR}, ${maxR}]`);
  assert.ok(maxBump - minBump >= 40, `cream wall paint stipple bump too flat: [${minBump}, ${maxBump}]`);
  assert.ok(Math.abs((minR + maxR) / 2 - CREAM_WALL_PAINT.rgb[0]) <= 15);

  // Tileable seam check across left/right and top/bottom edges.
  let maxEdgeDiff = 0;
  for (let i = 0; i < size; i++) {
    maxEdgeDiff = Math.max(
      maxEdgeDiff,
      Math.abs(a.color[(i * size + (size - 1)) * 4] - a.color[(i * size) * 4]),
      Math.abs(a.color[((size - 1) * size + i) * 4] - a.color[i * 4]),
    );
  }
  assert.ok(maxEdgeDiff < 32, `paint texture wrap discontinuity too high: ${maxEdgeDiff}`);
});

test("StudioBackdrop3D never casts shadow over the desk key light and ships valid window-atelier.jpg asset", () => {
  const src = readFileSync(STUDIO_BACKDROP_TSX, "utf8");
  assert.doesNotMatch(src, /\bcastShadow\b/, "back wall behind key light must not castShadow onto the desk");
  assert.match(src, /key="outdoor-loaded"/, "outdoor texture material must be keyed so Three.js recompiles with USE_MAP");

  const bytes = readFileSync(WINDOW_PHOTO_PATH);
  assert.ok(bytes.length > 20_000, "window-atelier.jpg should be a real non-empty photo");
  assert.equal(bytes[0], 0xff);
  assert.equal(bytes[1], 0xd8);
});
