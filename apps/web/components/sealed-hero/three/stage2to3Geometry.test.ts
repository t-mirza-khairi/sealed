import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createCheckIconGeometry,
  createLockIconGeometry,
  createRoundedRectRingGeometry,
  createStampBorderGeometry,
  generateInkStampMaskData,
} from "./stage2to3Geometry.ts";

test("createRoundedRectRingGeometry builds flat centered ring with clamped radius and strokeWidth", () => {
  const ring = createRoundedRectRingGeometry(1.52, 0.58, 0.125, 0.028);
  ring.computeBoundingBox();
  const bbox = ring.boundingBox!;
  assert.ok(Math.abs(bbox.min.x - -0.76) < 1e-5, `min.x=${bbox.min.x}`);
  assert.ok(Math.abs(bbox.max.x - 0.76) < 1e-5, `max.x=${bbox.max.x}`);
  assert.ok(Math.abs(bbox.min.y - -0.29) < 1e-5, `min.y=${bbox.min.y}`);
  assert.ok(Math.abs(bbox.max.y - 0.29) < 1e-5, `max.y=${bbox.max.y}`);
  assert.ok(Math.abs(bbox.min.z) < 1e-6 && Math.abs(bbox.max.z) < 1e-6);

  const pos = ring.attributes.position;
  assert.ok(pos.count > 0);
  for (let i = 0; i < pos.count; i++) {
    assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
  }
  ring.dispose();

  const clamped = createRoundedRectRingGeometry(0.4, 0.2, 5, 5);
  clamped.computeBoundingBox();
  const cb = clamped.boundingBox!;
  assert.ok(Math.abs(cb.max.x - cb.min.x - 0.4) < 1e-5);
  assert.ok(Math.abs(cb.max.y - cb.min.y - 0.2) < 1e-5);
  const cpos = clamped.attributes.position;
  for (let i = 0; i < cpos.count; i++) {
    assert.ok(Number.isFinite(cpos.getX(i)) && Number.isFinite(cpos.getY(i)) && Number.isFinite(cpos.getZ(i)));
  }
  clamped.dispose();
});

test("generateInkStampMaskData is deterministic, RGBA, bounded, and blotchy for rubber-stamp ink", () => {
  const size = 64;
  const a = generateInkStampMaskData(size);
  const b = generateInkStampMaskData(size);

  assert.equal(a.length, size * size * 4);
  assert.deepEqual(a, b);

  let minMask = 255;
  let maxMask = 0;
  for (let i = 0; i < size * size; i++) {
    const r = a[i * 4];
    const g = a[i * 4 + 1];
    const bl = a[i * 4 + 2];
    const alpha = a[i * 4 + 3];
    assert.equal(r, g);
    assert.equal(g, bl);
    assert.equal(alpha, 255);
    if (r < minMask) minMask = r;
    if (r > maxMask) maxMask = r;
  }

  assert.ok(minMask >= 80 && maxMask <= 255, `mask out of [80, 255]: [${minMask}, ${maxMask}]`);
  assert.ok(maxMask - minMask >= 60, `blotch contrast too flat: [${minMask}, ${maxMask}]`);
});

test("createStampBorderGeometry has rough outer/inner edges, centered bbox, and normalized [0,1] UVs", () => {
  const w = 0.92;
  const h = 0.26;
  const r = 0.08;
  const sw = 0.022;

  const rough = createStampBorderGeometry(w, h, r, sw);
  const smooth = createRoundedRectRingGeometry(w, h, r, sw);

  rough.computeBoundingBox();
  const bbox = rough.boundingBox!;
  assert.ok(Math.abs(bbox.min.x - -w / 2) <= 0.01, `min.x=${bbox.min.x}`);
  assert.ok(Math.abs(bbox.max.x - w / 2) <= 0.01, `max.x=${bbox.max.x}`);
  assert.ok(Math.abs(bbox.min.y - -h / 2) <= 0.01, `min.y=${bbox.min.y}`);
  assert.ok(Math.abs(bbox.max.y - h / 2) <= 0.01, `max.y=${bbox.max.y}`);

  const pos = rough.attributes.position;
  const smoothPos = smooth.attributes.position;
  assert.ok(pos.count > 0);
  let maxDelta = 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z));
    if (i < smoothPos.count) {
      maxDelta = Math.max(maxDelta, Math.abs(x - smoothPos.getX(i)), Math.abs(y - smoothPos.getY(i)));
    }
  }
  assert.ok(maxDelta > 0.0002, `expected rough edge displacement, got maxDelta=${maxDelta}`);

  const uv = rough.attributes.uv;
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    assert.ok(u >= -0.02 && u <= 1.02, `u out of [0,1]: ${u}`);
    assert.ok(v >= -0.02 && v <= 1.02, `v out of [0,1]: ${v}`);
    minU = Math.min(minU, u);
    maxU = Math.max(maxU, u);
    minV = Math.min(minV, v);
    maxV = Math.max(maxV, v);
  }
  assert.ok(maxU - minU > 0.9 && maxV - minV > 0.9);

  rough.dispose();
  smooth.dispose();
});

test("createCheckIconGeometry and createLockIconGeometry produce finite bounded icons with normalized UVs", () => {
  const check = createCheckIconGeometry(0.12);
  check.computeBoundingBox();
  const cb = check.boundingBox!;
  assert.ok(cb.min.x >= -0.08 && cb.max.x <= 0.08);
  assert.ok(cb.min.y >= -0.08 && cb.max.y <= 0.08);
  const cpos = check.attributes.position;
  assert.ok(cpos.count > 0);
  for (let i = 0; i < cpos.count; i++) {
    assert.ok(Number.isFinite(cpos.getX(i)) && Number.isFinite(cpos.getY(i)) && Number.isFinite(cpos.getZ(i)));
  }
  check.dispose();

  const lockSize = 0.11;
  const lock = createLockIconGeometry(lockSize);
  lock.computeBoundingBox();
  const lb = lock.boundingBox!;
  const limit = lockSize / 2 + 0.02;
  assert.ok(lb.min.x >= -limit && lb.max.x <= limit, `lock x out of bounds: [${lb.min.x}, ${lb.max.x}]`);
  assert.ok(lb.min.y >= -limit && lb.max.y <= limit, `lock y out of bounds: [${lb.min.y}, ${lb.max.y}]`);
  const lpos = lock.attributes.position;
  assert.ok(lpos.count > 0);
  for (let i = 0; i < lpos.count; i++) {
    assert.ok(Number.isFinite(lpos.getX(i)) && Number.isFinite(lpos.getY(i)) && Number.isFinite(lpos.getZ(i)));
  }
  const luv = lock.attributes.uv;
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < luv.count; i++) {
    const u = luv.getX(i);
    const v = luv.getY(i);
    assert.ok(u >= -1e-5 && u <= 1 + 1e-5, `lock u out of [0,1]: ${u}`);
    assert.ok(v >= -1e-5 && v <= 1 + 1e-5, `lock v out of [0,1]: ${v}`);
    minU = Math.min(minU, u);
    maxU = Math.max(maxU, u);
    minV = Math.min(minV, v);
    maxV = Math.max(maxV, v);
  }
  assert.ok(maxU - minU > 0.7 && maxV - minV > 0.7);
  lock.dispose();
});
