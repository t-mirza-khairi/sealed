import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type * as THREE from "three";
import {
  PHONE_ANCHOR_Y,
  PHONE_DIMS,
  createPhoneBodyGeometry,
  createPhoneScreenGeometry,
  createScanFrameGeometry,
  createScanLineGeometry,
} from "./qrisPhoneGeometry.ts";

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

test("procedural phone body, rounded screen, scan frame, and scan line build deterministic stacked geometries", () => {
  const bodyA = createPhoneBodyGeometry();
  const bodyB = createPhoneBodyGeometry();
  assert.deepEqual(bodyA.attributes.position.array, bodyB.attributes.position.array);
  const bodyBox = assertFiniteGeometry(bodyA, "phoneBody");
  assert.ok(Math.abs(bodyBox.min.x + PHONE_DIMS.width / 2) < 1e-4);
  assert.ok(Math.abs(bodyBox.max.x - PHONE_DIMS.width / 2) < 1e-4);
  assert.ok(Math.abs(bodyBox.min.y + PHONE_DIMS.height / 2) < 1e-4);
  assert.ok(Math.abs(bodyBox.max.y - PHONE_DIMS.height / 2) < 1e-4);
  assert.ok(Math.abs(bodyBox.min.z) < 1e-5, `body min.z=${bodyBox.min.z}`);
  assert.ok(Math.abs(bodyBox.max.z - PHONE_DIMS.depth) < 1e-5, `body max.z=${bodyBox.max.z}`);

  // Sudut membulat: tidak ada vertex di sudut tajam tepat (±width/2, ±height/2).
  const bodyPos = bodyA.attributes.position;
  let sharpCornerVerts = 0;
  for (let i = 0; i < bodyPos.count; i++) {
    if (
      Math.abs(Math.abs(bodyPos.getX(i)) - PHONE_DIMS.width / 2) < 1e-4 &&
      Math.abs(Math.abs(bodyPos.getY(i)) - PHONE_DIMS.height / 2) < 1e-4
    ) {
      sharpCornerVerts++;
    }
  }
  assert.equal(sharpCornerVerts, 0, "phone body corners must be rounded");

  const screenA = createPhoneScreenGeometry();
  const screenB = createPhoneScreenGeometry();
  assert.deepEqual(screenA.attributes.position.array, screenB.attributes.position.array);
  const screenBox = assertFiniteGeometry(screenA, "phoneScreen");
  assert.ok(screenBox.min.x > bodyBox.min.x && screenBox.max.x < bodyBox.max.x, "screen inset horizontally");
  assert.ok(screenBox.min.y > bodyBox.min.y && screenBox.max.y < bodyBox.max.y, "screen inset vertically");
  assert.ok(screenBox.min.z > bodyBox.max.z, "screen sits in front of phone body");

  const frameA = createScanFrameGeometry();
  const frameB = createScanFrameGeometry();
  assert.deepEqual(frameA.attributes.position.array, frameB.attributes.position.array);
  const frameBox = assertFiniteGeometry(frameA, "scanFrame");
  assert.ok(frameBox.min.x > screenBox.min.x && frameBox.max.x < screenBox.max.x, "scan frame fits inside screen X");
  assert.ok(frameBox.min.y > screenBox.min.y && frameBox.max.y < screenBox.max.y, "scan frame fits inside screen Y");
  assert.ok(frameBox.min.z > screenBox.max.z, "scan frame sits in front of screen");
  assert.ok(Math.abs(frameBox.max.x - frameBox.min.x - PHONE_DIMS.frameWidth) < 1e-4);
  assert.ok(Math.abs(frameBox.max.y - frameBox.min.y - PHONE_DIMS.frameHeight) < 1e-4);

  const lineA = createScanLineGeometry();
  const lineB = createScanLineGeometry();
  assert.deepEqual(lineA.attributes.position.array, lineB.attributes.position.array);
  const lineBox = assertFiniteGeometry(lineA, "scanLine");
  assert.ok(lineBox.max.x - lineBox.min.x <= PHONE_DIMS.frameWidth, "scan line fits inside frame width");
  assert.ok(lineBox.max.y - lineBox.min.y < PHONE_DIMS.frameHeight, "scan line fits inside frame height");
  assert.ok(lineBox.min.z > frameBox.max.z, "scan line sits in front of scan frame");

  assert.ok(PHONE_ANCHOR_Y < 0, "phone anchors over lower QR portion of receipt");

  bodyA.dispose();
  bodyB.dispose();
  screenA.dispose();
  screenB.dispose();
  frameA.dispose();
  frameB.dispose();
  lineA.dispose();
  lineB.dispose();
});

test("phone geometry module contains no balance, wallet, or nominal copy", () => {
  const srcPath = join(dirname(fileURLToPath(import.meta.url)), "qrisPhoneGeometry.ts");
  const src = readFileSync(srcPath, "utf8").toLowerCase();
  for (const banned of ["saldo", "dompet", "dana ditahan", "escrow", "rp", "750", "600", "150"]) {
    assert.ok(!src.includes(banned), `qrisPhoneGeometry.ts must not include "${banned}"`);
  }
});
