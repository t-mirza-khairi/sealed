import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  BRIEF_BOARD_BOX,
  CARD_BOXES,
  SCENE_PERSPECTIVE,
  SCENE_SIZE,
  WORLD_UNIT,
  applyCameraIdleOffset,
  cameraToThree,
  elementToThree,
  idleOffsetAt,
  poseAt,
  stageScaleForViewport,
  type CameraPose,
  type CardBox,
  type ElementPose,
} from "../pose.ts";
import { STEPS } from "../timeline.ts";
import {
  DESK_COFFEE_RING,
  DESK_COFFEE_RING_Z,
  DESK_SHADOW_Z,
  DESK_SURFACE_Z,
  createCoffeeRingTexture,
  createDeskWoodTexture,
  generateCoffeeRingTextureData,
  generateDeskWoodTextureData,
} from "./deskSurface.ts";

function projectCardCorner(
  cx: number,
  cy: number,
  box: CardBox,
  el: ElementPose,
  cam: CameraPose,
  vw: number,
  vh: number,
): readonly [number, number] {
  const pose = elementToThree(el, box);
  let x = (cx - box.width / 2) * WORLD_UNIT * pose.scale;
  let y = -(cy - box.height / 2) * WORLD_UNIT * pose.scale;
  let z = 0;

  const [rx, ry, rz] = pose.rotation;
  [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
  [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
  [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];

  return projectWorldPoint(x + pose.position[0], y + pose.position[1], z + pose.position[2], cam, vw, vh);
}

function projectWorldPoint(
  wx: number,
  wy: number,
  wz: number,
  cam: CameraPose,
  vw: number,
  vh: number,
): readonly [number, number] {
  const c = cameraToThree(cam);
  let x = wx - c.position[0];
  let y = wy - c.position[1];
  let z = wz - c.position[2];

  const [crx, cry] = c.rotation;
  [x, z] = [x * Math.cos(-cry) + z * Math.sin(-cry), -x * Math.sin(-cry) + z * Math.cos(-cry)];
  [y, z] = [y * Math.cos(-crx) - z * Math.sin(-crx), y * Math.sin(-crx) + z * Math.cos(-crx)];

  const d = SCENE_PERSPECTIVE * WORLD_UNIT;
  const ox = (c.perspectiveOriginX / 100 - 0.5) * SCENE_SIZE * WORLD_UNIT;
  const oyDown = (c.perspectiveOriginY / 100 - 0.5) * SCENE_SIZE * WORLD_UNIT;
  const scale = stageScaleForViewport(vw, vh);
  return [
    vw / 2 + scale * ((ox + (x * d) / -z) / WORLD_UNIT),
    vh / 2 + scale * ((oyDown + (-y * d) / -z) / WORLD_UNIT),
  ];
}

test("generateDeskWoodTextureData is deterministic, non-flat, non-opaque, tileable, and theme-sensitive", () => {
  const size = 64;
  const lightColors = { grain: "#b8afa3", highlight: "#ffffff" };
  const darkColors = { grain: "#0e0e10", highlight: "#343230" };

  const a = generateDeskWoodTextureData(size, lightColors);
  const b = generateDeskWoodTextureData(size, lightColors);
  const dark = generateDeskWoodTextureData(size, darkColors);

  assert.equal(a.length, size * size * 4);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, dark);

  let minAlpha = 255;
  let maxAlpha = 0;
  let minLum = 255;
  let maxLum = 0;
  for (let i = 0; i < size * size; i++) {
    const r = a[i * 4];
    const g = a[i * 4 + 1];
    const bl = a[i * 4 + 2];
    const alpha = a[i * 4 + 3];
    assert.ok(alpha < 255, `pixel ${i} must stay translucent (alpha=${alpha})`);
    minAlpha = Math.min(minAlpha, alpha);
    maxAlpha = Math.max(maxAlpha, alpha);
    const lum = (r + g + bl) / 3;
    minLum = Math.min(minLum, lum);
    maxLum = Math.max(maxLum, lum);
  }

  assert.ok(maxAlpha - minAlpha >= 20, `wood alpha variation too flat: [${minAlpha}, ${maxAlpha}]`);
  assert.ok(maxLum - minLum >= 15, `wood RGB variation too flat: [${minLum}, ${maxLum}]`);

  let maxWrapDiff = 0;
  for (let i = 0; i < size; i++) {
    const horiz = Math.abs(a[(i * size + (size - 1)) * 4 + 3] - a[(i * size + 0) * 4 + 3]);
    const vert = Math.abs(a[((size - 1) * size + i) * 4 + 3] - a[(0 * size + i) * 4 + 3]);
    maxWrapDiff = Math.max(maxWrapDiff, horiz, vert);
  }
  assert.ok(maxWrapDiff < 40, `wood tile seam discontinuity too high: ${maxWrapDiff}`);
});

test("generateCoffeeRingTextureData is deterministic, white-RGB mask with clear center, clear outer edge, and uneven rim", () => {
  const size = 128;
  const a = generateCoffeeRingTextureData(size);
  const b = generateCoffeeRingTextureData(size);

  assert.equal(a.length, size * size * 4);
  assert.deepEqual(a, b);

  const half = size / 2;
  let centerSum = 0;
  let centerCount = 0;
  let rimMax = 0;
  const sectorMax = new Array<number>(8).fill(0);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      assert.equal(a[idx], 255);
      assert.equal(a[idx + 1], 255);
      assert.equal(a[idx + 2], 255);
      const alpha = a[idx + 3];

      const nx = (x + 0.5 - half) / half;
      const ny = (y + 0.5 - half) / half;
      const r = Math.hypot(nx, ny);

      if (r < 0.25) {
        centerSum += alpha;
        centerCount++;
      }
      if (r >= 0.94) {
        assert.equal(alpha, 0, `outer edge must stay clear at r=${r.toFixed(3)}`);
      }
      if (r >= 0.6 && r <= 0.84) {
        rimMax = Math.max(rimMax, alpha);
        const angle = (Math.atan2(ny, nx) + Math.PI) / (2 * Math.PI);
        const sector = Math.min(7, Math.floor(angle * 8));
        sectorMax[sector] = Math.max(sectorMax[sector], alpha);
      }
    }
  }

  assert.ok(centerSum / centerCount < 12, `ring center not clear enough: avg=${centerSum / centerCount}`);
  assert.ok(rimMax > 80, `coffee ring rim too faint: max=${rimMax}`);
  const variation = Math.max(...sectorMax) - Math.min(...sectorMax);
  assert.ok(variation > 25, `coffee ring rim too uniform across angles: variation=${variation}`);
});

test("createDeskWoodTexture and createCoffeeRingTexture configure Three.js textures and dispose cleanly", () => {
  const wood = createDeskWoodTexture({ grain: "#b8afa3", highlight: "#ffffff" }, 64);
  const ring = createCoffeeRingTexture(64);

  assert.ok(wood instanceof THREE.DataTexture);
  assert.ok(ring instanceof THREE.DataTexture);
  assert.equal(wood.wrapS, THREE.RepeatWrapping);
  assert.equal(wood.wrapT, THREE.RepeatWrapping);
  assert.equal(wood.colorSpace, THREE.SRGBColorSpace);

  let woodDisposed = false;
  let ringDisposed = false;
  wood.addEventListener("dispose", () => {
    woodDisposed = true;
  });
  ring.addEventListener("dispose", () => {
    ringDisposed = true;
  });

  wood.dispose();
  ring.dispose();
  assert.equal(woodDisposed, true);
  assert.equal(ringDisposed, true);
});

test("desk surface sits behind coffee ring which sits behind shadow plane", () => {
  assert.ok(DESK_SURFACE_Z < DESK_COFFEE_RING_Z);
  assert.ok(DESK_COFFEE_RING_Z < DESK_SHADOW_Z);
});

test("coffee ring never sits underneath any visible card across desktop viewports, shots, and parallax", () => {
  const viewports = [
    [1024, 768],
    [1280, 720],
    [1440, 900],
    [1920, 1080],
  ] as const;
  const pSamples = [
    ...new Set([...STEPS.map((s) => s.captionAt), ...Array.from({ length: 51 }, (_, i) => i / 50)]),
  ];
  const offsets = [
    idleOffsetAt({ x: 0, y: 0 }, 0, "desktop", true),
    idleOffsetAt({ x: -1, y: -1 }, 0, "desktop", true),
    idleOffsetAt({ x: 1, y: -1 }, 0, "desktop", true),
    idleOffsetAt({ x: -1, y: 1 }, 0, "desktop", true),
    idleOffsetAt({ x: 1, y: 1 }, 0, "desktop", true),
  ];

  const [wx, wy, wz] = DESK_COFFEE_RING.position;
  const radius = DESK_COFFEE_RING.radius;

  for (const [vw, vh] of viewports) {
    // Pastikan cincin kopi tampak di bidang awal saat hero dibuka.
    const [initX, initY] = projectWorldPoint(wx, wy, wz, poseAt(0, "desktop").camera, vw, vh);
    assert.ok(
      initX >= 0 && initX <= vw && initY >= 0 && initY <= vh,
      `coffee ring off-screen at p=0 for ${vw}x${vh}: (${initX.toFixed(1)}, ${initY.toFixed(1)})`,
    );

    for (const p of pSamples) {
      const s = poseAt(p, "desktop");
      const cards: ReadonlyArray<readonly [string, CardBox, ElementPose]> = [
        ["brief", BRIEF_BOARD_BOX, s.brief],
        [
          "offer0",
          { ...CARD_BOXES.offers[0], top: CARD_BOXES.offers[0].top - 80, height: CARD_BOXES.offers[0].height + 80 },
          s.offers[0],
        ],
        [
          "offer1",
          { ...CARD_BOXES.offers[1], top: CARD_BOXES.offers[1].top - 100, height: CARD_BOXES.offers[1].height + 100 },
          s.offers[1],
        ],
        [
          "offer2",
          { ...CARD_BOXES.offers[2], top: CARD_BOXES.offers[2].top - 80, height: CARD_BOXES.offers[2].height + 80 },
          s.offers[2],
        ],
        ["contract", CARD_BOXES.contract, s.contract],
        ["addendum", CARD_BOXES.addendum, s.addendum],
        ["preview", CARD_BOXES.preview, s.preview],
        ["invoice", CARD_BOXES.invoice, s.invoice],
        ["evidence", CARD_BOXES.evidence, s.evidence],
      ];

      for (const off of offsets) {
        const cam = applyCameraIdleOffset(s.camera, off);
        let rMinX = Infinity;
        let rMaxX = -Infinity;
        let rMinY = Infinity;
        let rMaxY = -Infinity;
        for (let a = 0; a < 16; a++) {
          const th = (a / 16) * Math.PI * 2;
          const [sx, sy] = projectWorldPoint(wx + Math.cos(th) * radius, wy + Math.sin(th) * radius, wz, cam, vw, vh);
          rMinX = Math.min(rMinX, sx);
          rMaxX = Math.max(rMaxX, sx);
          rMinY = Math.min(rMinY, sy);
          rMaxY = Math.max(rMaxY, sy);
        }

        for (const [name, box, el] of cards) {
          if (el.opacity <= 0.01) continue;
          let cMinX = Infinity;
          let cMaxX = -Infinity;
          let cMinY = Infinity;
          let cMaxY = -Infinity;
          for (const [cx, cy] of [
            [0, 0],
            [box.width, 0],
            [0, box.height],
            [box.width, box.height],
          ]) {
            const [sx, sy] = projectCardCorner(cx, cy, box, el, cam, vw, vh);
            cMinX = Math.min(cMinX, sx);
            cMaxX = Math.max(cMaxX, sx);
            cMinY = Math.min(cMinY, sy);
            cMaxY = Math.max(cMaxY, sy);
          }

          const dx = Math.max(0, Math.max(cMinX - rMaxX, rMinX - cMaxX));
          const dy = Math.max(0, Math.max(cMinY - rMaxY, rMinY - cMaxY));
          const clearance = Math.hypot(dx, dy);
          assert.ok(
            clearance >= 10,
            `coffee ring overlaps/crowds ${name} at ${vw}x${vh} p=${p.toFixed(2)}: clearance=${clearance.toFixed(1)}px`,
          );
        }
      }
    }
  }
});
