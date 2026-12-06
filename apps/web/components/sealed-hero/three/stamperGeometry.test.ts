import { test } from "node:test";
import assert from "node:assert/strict";
import type * as THREE from "three";
import {
  STAMPER_DIMS,
  createStampHandleGeometry,
  createStampMountGeometry,
  createStampPadGeometry,
} from "./stamperGeometry.ts";

function assertFiniteGeometry(geom: THREE.BufferGeometry, label: string) {
  const pos = geom.attributes.position;
  assert.ok(pos.count > 0, `${label} must have vertices`);
  for (let i = 0; i < pos.count; i++) {
    assert.ok(
      Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)),
      `${label} has non-finite position at ${i}`,
    );
  }
  const normal = geom.attributes.normal;
  assert.ok(normal && normal.count === pos.count, `${label} must have vertex normals`);
  for (let i = 0; i < normal.count; i++) {
    assert.ok(
      Number.isFinite(normal.getX(i)) && Number.isFinite(normal.getY(i)) && Number.isFinite(normal.getZ(i)),
      `${label} has non-finite normal at ${i}`,
    );
  }
  geom.computeBoundingBox();
  return geom.boundingBox!;
}

test("stamper pad, mount, and handle build deterministic finite stacked geometries for Terkunci and Lunas", () => {
  const sizes = [
    { name: "Terkunci", width: 0.92, height: 0.26 },
    { name: "Lunas", width: 1.04, height: 0.34 },
  ] as const;

  const { padHeight, mountHeight, handleHeight, mountOverhang } = STAMPER_DIMS;

  for (const { name, width, height } of sizes) {
    const padA = createStampPadGeometry(width, height);
    const padB = createStampPadGeometry(width, height);
    assert.deepEqual(padA.attributes.position.array, padB.attributes.position.array);
    const padBox = assertFiniteGeometry(padA, `${name} pad`);
    assert.ok(Math.abs(padBox.min.x + width / 2) < 1e-4 && Math.abs(padBox.max.x - width / 2) < 1e-4);
    assert.ok(Math.abs(padBox.min.y + height / 2) < 1e-4 && Math.abs(padBox.max.y - height / 2) < 1e-4);
    assert.ok(Math.abs(padBox.min.z) < 1e-5, `${name} pad min.z=${padBox.min.z}`);
    assert.ok(Math.abs(padBox.max.z - padHeight) < 1e-5, `${name} pad max.z=${padBox.max.z}`);

    const mount = createStampMountGeometry(width, height);
    const mountBox = assertFiniteGeometry(mount, `${name} mount`);
    const mw = width + 2 * mountOverhang;
    const mh = height + 2 * mountOverhang;
    assert.ok(Math.abs(mountBox.min.x + mw / 2) < 1e-4 && Math.abs(mountBox.max.x - mw / 2) < 1e-4);
    assert.ok(Math.abs(mountBox.min.y + mh / 2) < 1e-4 && Math.abs(mountBox.max.y - mh / 2) < 1e-4);
    assert.ok(Math.abs(mountBox.min.z - padHeight) < 1e-5, `${name} mount min.z=${mountBox.min.z}`);
    assert.ok(Math.abs(mountBox.max.z - (padHeight + mountHeight)) < 1e-5, `${name} mount max.z=${mountBox.max.z}`);

    const handle = createStampHandleGeometry(height);
    const handleBox = assertFiniteGeometry(handle, `${name} handle`);
    assert.ok(Math.abs(handleBox.min.x + handleBox.max.x) < 1e-4, `${name} handle centered in x`);
    assert.ok(Math.abs(handleBox.min.y + handleBox.max.y) < 1e-4, `${name} handle centered in y`);
    assert.ok(handleBox.max.x <= mw / 2 && handleBox.max.y <= mh / 2, `${name} handle stays inside mount`);
    assert.ok(Math.abs(handleBox.min.z - (padHeight + mountHeight)) < 1e-5, `${name} handle min.z=${handleBox.min.z}`);
    assert.ok(
      Math.abs(handleBox.max.z - (padHeight + mountHeight + handleHeight)) < 1e-5,
      `${name} handle max.z=${handleBox.max.z}`,
    );

    padA.dispose();
    padB.dispose();
    mount.dispose();
    handle.dispose();
  }
});
