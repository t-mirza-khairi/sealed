import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  PAPER_BEVEL,
  PAPER_THICKNESS,
  applyOpacityTree,
  createPaperBackGeometry,
  createPaperGeometry,
  generateCardBackTextureData,
  generatePaperTextureData,
} from "./paperMaterial.ts";

test("createPaperGeometry builds centered cardstock with exact dimensions and 2 material groups", () => {
  const geom = createPaperGeometry(2.6, 1.2);
  geom.computeBoundingBox();
  const bbox = geom.boundingBox!;
  assert.ok(Math.abs(bbox.min.x - -1.3) < 1e-5, `min.x=${bbox.min.x}`);
  assert.ok(Math.abs(bbox.max.x - 1.3) < 1e-5, `max.x=${bbox.max.x}`);
  assert.ok(Math.abs(bbox.min.y - -0.6) < 1e-5, `min.y=${bbox.min.y}`);
  assert.ok(Math.abs(bbox.max.y - 0.6) < 1e-5, `max.y=${bbox.max.y}`);
  assert.ok(Math.abs(bbox.min.z - -PAPER_THICKNESS / 2) < 1e-5, `min.z=${bbox.min.z}`);
  assert.ok(Math.abs(bbox.max.z - PAPER_THICKNESS / 2) < 1e-5, `max.z=${bbox.max.z}`);

  const materialIndices = [...new Set(geom.groups.map((g) => g.materialIndex))];
  assert.deepEqual(materialIndices, [0, 1]);
  geom.dispose();
});

test("createPaperGeometry clamps corner radius cleanly for small cards", () => {
  const small = createPaperGeometry(1.5, 0.56, 0.8);
  small.computeBoundingBox();
  const bbox = small.boundingBox!;
  assert.ok(Math.abs(bbox.max.x - bbox.min.x - 1.5) < 1e-5);
  assert.ok(Math.abs(bbox.max.y - bbox.min.y - 0.56) < 1e-5);
  const pos = small.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
  }
  small.dispose();
});

test("generatePaperTextureData is deterministic, non-flat, tileable, and bounded for paper roughness", () => {
  const size = 64;
  const a = generatePaperTextureData(size);
  const b = generatePaperTextureData(size);

  assert.equal(a.bump.length, size * size * 4);
  assert.equal(a.roughness.length, size * size * 4);
  assert.deepEqual(a.bump, b.bump);
  assert.deepEqual(a.roughness, b.roughness);

  let minRough = 255;
  let maxRough = 0;
  let minBump = 255;
  let maxBump = 0;
  for (let i = 0; i < size * size; i++) {
    const r = a.roughness[i * 4];
    const h = a.bump[i * 4];
    if (r < minRough) minRough = r;
    if (r > maxRough) maxRough = r;
    if (h < minBump) minBump = h;
    if (h > maxBump) maxBump = h;
  }

  assert.ok(minRough >= 180 && maxRough <= 242, `roughness out of [180,242]: [${minRough}, ${maxRough}]`);
  assert.ok(maxRough - minRough >= 15, `roughness too flat: [${minRough}, ${maxRough}]`);
  assert.ok(maxBump - minBump >= 40, `bump too flat: [${minBump}, ${maxBump}]`);

  // Sambungan tile tanpa garis: selisih tepi atas-bawah dan kiri-kanan tetap wajar.
  let maxWrapDiff = 0;
  for (let i = 0; i < size; i++) {
    const horiz = Math.abs(a.bump[(i * size + (size - 1)) * 4] - a.bump[(i * size + 0) * 4]);
    const vert = Math.abs(a.bump[((size - 1) * size + i) * 4] - a.bump[(0 * size + i) * 4]);
    if (horiz > maxWrapDiff) maxWrapDiff = horiz;
    if (vert > maxWrapDiff) maxWrapDiff = vert;
  }
  assert.ok(maxWrapDiff < 140, `seam discontinuity too high: ${maxWrapDiff}`);
});

test("createPaperBackGeometry builds inset flat rounded rect with [0,1] UVs", () => {
  const geom = createPaperBackGeometry(2.2, 2.6);
  geom.computeBoundingBox();
  const bbox = geom.boundingBox!;
  const expectedHalfW = 1.1 - PAPER_BEVEL;
  const expectedHalfH = 1.3 - PAPER_BEVEL;
  assert.ok(Math.abs(bbox.min.x - -expectedHalfW) < 1e-5);
  assert.ok(Math.abs(bbox.max.x - expectedHalfW) < 1e-5);
  assert.ok(Math.abs(bbox.min.y - -expectedHalfH) < 1e-5);
  assert.ok(Math.abs(bbox.max.y - expectedHalfH) < 1e-5);
  assert.ok(Math.abs(bbox.min.z) < 1e-5 && Math.abs(bbox.max.z) < 1e-5);

  const uv = geom.attributes.uv;
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < uv.count; i++) {
    minU = Math.min(minU, uv.getX(i));
    maxU = Math.max(maxU, uv.getX(i));
    minV = Math.min(minV, uv.getY(i));
    maxV = Math.max(maxV, uv.getY(i));
  }
  assert.ok(minU >= -1e-5 && maxU <= 1 + 1e-5);
  assert.ok(minV >= -1e-5 && maxV <= 1 + 1e-5);
  assert.ok(maxU - minU > 0.9 && maxV - minV > 0.9);
  geom.dispose();
});

test("generateCardBackTextureData produces deterministic tileable subtle diagonal hatch", () => {
  const size = 64;
  const a = generateCardBackTextureData(size);
  const b = generateCardBackTextureData(size);
  assert.equal(a.length, size * size * 4);
  assert.deepEqual(a, b);

  let minLum = 255;
  let maxLum = 0;
  for (let i = 0; i < size * size; i++) {
    const v = a[i * 4];
    minLum = Math.min(minLum, v);
    maxLum = Math.max(maxLum, v);
    assert.equal(a[i * 4 + 3], 255);
  }
  assert.ok(minLum >= 210 && maxLum === 255, `unexpected hatch range: [${minLum}, ${maxLum}]`);
  assert.ok(maxLum - minLum >= 12, `hatch contrast too subtle: [${minLum}, ${maxLum}]`);
});

test("applyOpacityTree multiplies parent opacity with nested userData.opacityScale and skips ownOpacity", () => {
  const root = new THREE.Group();
  const plainMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial(),
  );
  const childGroup = new THREE.Group();
  childGroup.userData.opacityScale = 0.5;
  const scaledMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial(),
  );
  const nestedGroup = new THREE.Group();
  nestedGroup.userData.opacityScale = 0.25;
  const nestedMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial(),
  );
  const ownGroup = new THREE.Group();
  ownGroup.userData.ownOpacity = true;
  const ownMat = new THREE.MeshBasicMaterial({ opacity: 0.42 });
  const ownMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ownMat);
  ownGroup.add(ownMesh);

  nestedGroup.add(nestedMesh);
  childGroup.add(scaledMesh, nestedGroup);
  root.add(plainMesh, childGroup, ownGroup);

  applyOpacityTree(root, 0.8);

  assert.equal((plainMesh.material as THREE.MeshBasicMaterial).transparent, true);
  assert.ok(Math.abs((plainMesh.material as THREE.MeshBasicMaterial).opacity - 0.8) < 1e-6);
  assert.ok(Math.abs((scaledMesh.material as THREE.MeshBasicMaterial).opacity - 0.4) < 1e-6);
  assert.ok(Math.abs((nestedMesh.material as THREE.MeshBasicMaterial).opacity - 0.1) < 1e-6);
  assert.ok(Math.abs(ownMat.opacity - 0.42) < 1e-6);

  plainMesh.geometry.dispose();
  (plainMesh.material as THREE.Material).dispose();
  scaledMesh.geometry.dispose();
  (scaledMesh.material as THREE.Material).dispose();
  nestedMesh.geometry.dispose();
  (nestedMesh.material as THREE.Material).dispose();
  ownMesh.geometry.dispose();
  ownMat.dispose();
});
