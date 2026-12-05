import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CARD_BOXES,
  SCENE_PERSPECTIVE,
  SCENE_SIZE,
  WORLD_UNIT,
  cameraToThree,
  elementToThree,
  poseAt,
  type CameraPose,
  type CardBox,
  type ElementPose,
  type PoseVariant,
} from "../pose.ts";
import { RANGES } from "../timeline.ts";
import {
  OPEN_PILL_BOX,
  OPEN_PILL_LABEL,
  SEAL_BOX,
  createWaxBasinGeometry,
  createWaxCracksGeometry,
  createWaxPadlockGeometry,
  createWaxResidueGeometries,
  createWaxRimGeometry,
  createWaxShardGeometries,
  generateWaxBumpTextureData,
  openPillToThree,
  sealToThree,
} from "./waxSealGeometry.ts";

test("sealToThree stays intact before crack, cracks in crack range, shatters into 6 tumbling shards, and leaves residue", () => {
  for (const p of [0, 0.5, 0.77, 0.7799]) {
    const s = poseAt(p);
    const mapped = sealToThree(s.seal, s.preview.opacity);
    const expectedVisible = s.preview.opacity > 0.001;
    assert.equal(mapped.bodyVisible, expectedVisible, `bodyVisible at p=${p}`);
    assert.equal(mapped.bodyOpacity, s.preview.opacity);
    assert.equal(mapped.lockVisible, expectedVisible);
    assert.equal(mapped.crackVisible, false);
    assert.equal(mapped.residueVisible, false);
    assert.equal(mapped.fragments.length, 6);
    for (const f of mapped.fragments) {
      assert.equal(f.visible, false);
      assert.equal(f.opacity, 0);
    }
  }

  const c1 = sealToThree(poseAt(0.79).seal, poseAt(0.79).preview.opacity);
  const c2 = sealToThree(poseAt(0.805).seal, poseAt(0.805).preview.opacity);
  assert.equal(c1.bodyVisible, true);
  assert.equal(c1.crackVisible, true);
  assert.ok(c1.crackScale > 0.15 && c2.crackScale > c1.crackScale && c2.crackScale <= 1);
  assert.equal(c1.residueVisible, false);
  for (const f of c1.fragments) assert.equal(f.visible, false);

  const mid = sealToThree(poseAt(0.845).seal, poseAt(0.845).preview.opacity);
  const late = sealToThree(poseAt(0.87).seal, poseAt(0.87).preview.opacity);
  assert.equal(mid.bodyVisible, false);
  assert.equal(mid.crackVisible, false);
  assert.equal(mid.residueVisible, true);
  assert.ok(mid.fragments.some((f) => f.position[0] < 0) && mid.fragments.some((f) => f.position[0] > 0));
  for (let i = 0; i < 6; i++) {
    const fm = mid.fragments[i];
    const fl = late.fragments[i];
    assert.equal(fm.visible, true);
    assert.ok(fl.position[1] < fm.position[1], `fragment ${i} must fall downward in Y-up`);
    assert.ok(fl.opacity < fm.opacity, `fragment ${i} must fade out`);
    assert.ok(Math.abs(fm.rotation[0]) > 0 && Math.abs(fm.rotation[1]) > 0 && Math.abs(fm.rotation[2]) > 0);
  }

  for (const p of [RANGES.seal.open[1], 0.9, 1]) {
    const s = poseAt(p);
    const done = sealToThree(s.seal, s.preview.opacity);
    assert.equal(done.bodyVisible, false);
    assert.equal(done.residueVisible, true);
    assert.equal(done.residueOpacity, s.preview.opacity);
    for (const f of done.fragments) {
      assert.equal(f.visible, false);
      assert.equal(f.opacity, 0);
    }
  }

  const points = [0.76, 0.78, 0.8, 0.82, 0.85, 0.88, 0.9];
  const recorded = points.map((p) => sealToThree(poseAt(p).seal, poseAt(p).preview.opacity));
  for (let i = points.length - 1; i >= 0; i--) {
    assert.deepEqual(sealToThree(poseAt(points[i]).seal, poseAt(points[i]).preview.opacity), recorded[i]);
  }
});

test("openPillToThree never shows before Lunas stamp finishes, shows in stage 10, and hides at p=1", () => {
  assert.equal(OPEN_PILL_LABEL, "File asli terbuka");
  const variants: readonly PoseVariant[] = ["desktop", "mobile", "reduced"];
  const samples = Array.from({ length: 201 }, (_, i) => i * 0.005);

  for (const variant of variants) {
    for (const p of samples) {
      const s = poseAt(p, variant);
      const pill = openPillToThree(s.openPill, s.preview.opacity);
      if (p <= 0.76 && variant !== "reduced") {
        assert.equal(pill.visible, false, `${variant} openPill visible at p=${p}`);
        assert.equal(pill.opacity, 0);
      }
      if (pill.visible) {
        assert.equal(s.invoiceStamp.opacity, 1, `${variant} openPill visible before Lunas at p=${p}`);
      }
    }

    const s86 = poseAt(0.86, variant);
    const pill86 = openPillToThree(s86.openPill, s86.preview.opacity);
    assert.equal(pill86.visible, true, `${variant} openPill should be visible at p=0.86`);
    assert.equal(pill86.opacity, 1);

    const s100 = poseAt(1, variant);
    assert.equal(openPillToThree(s100.openPill, s100.preview.opacity).visible, false);
  }
});

function projectCornerThreeX(cx: number, cy: number, box: CardBox, el: ElementPose, cam: CameraPose): number {
  const pose = elementToThree(el, box);
  const c = cameraToThree(cam);
  let x = (cx - box.width / 2) * WORLD_UNIT * pose.scale;
  let y = -(cy - box.height / 2) * WORLD_UNIT * pose.scale;
  let z = 0;

  const [rx, ry, rz] = pose.rotation;
  [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
  [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
  [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];

  x += pose.position[0] - c.position[0];
  y += pose.position[1] - c.position[1];
  z += pose.position[2] - c.position[2];

  const [crx, cry] = c.rotation;
  [x, z] = [x * Math.cos(-cry) + z * Math.sin(-cry), -x * Math.sin(-cry) + z * Math.cos(-cry)];
  [y, z] = [y * Math.cos(-crx) - z * Math.sin(-crx), y * Math.sin(-crx) + z * Math.cos(-crx)];

  const d = SCENE_PERSPECTIVE * WORLD_UNIT;
  const ox = (c.perspectiveOriginX / 100 - 0.5) * SCENE_SIZE * WORLD_UNIT;
  const screenWorldX = ox + (x * d) / -z;
  return 375 / 2 + 0.75 * (screenWorldX / WORLD_UNIT);
}

test("stage 10 wax seal and File asli terbuka pill stay inside 375px viewport on mobile and reduced", () => {
  const checkpoints = [0.77, 0.79, 0.81, 0.84, 0.86, 0.88, 0.9];
  for (const variant of ["mobile", "reduced"] as const) {
    for (const p of checkpoints) {
      const s = poseAt(p, variant);
      const targets: ReadonlyArray<readonly [string, CardBox, ElementPose]> = [
        ["preview", CARD_BOXES.preview, s.preview],
        ["seal", SEAL_BOX, { ...s.preview, opacity: s.preview.opacity * s.seal.opacity }],
        ["openPill", OPEN_PILL_BOX, { ...s.openPill, z: s.preview.z + s.openPill.z }],
      ];

      for (const [name, box, el] of targets) {
        if (el.opacity <= 0) continue;
        for (const [cx, cy] of [
          [0, 0],
          [box.width, 0],
          [0, box.height],
          [box.width, box.height],
        ]) {
          const x = projectCornerThreeX(cx, cy, box, el, s.camera);
          assert.ok(x >= 0 && x <= 375, `${variant} ${name} overflows 375px at p=${p}: x=${x.toFixed(1)}`);
        }
      }
    }
  }
});

test("wax rim, recessed basin, embossed padlock, and cracks build finite bounded 3D geometries", () => {
  const rim = createWaxRimGeometry();
  const basin = createWaxBasinGeometry();
  const lock = createWaxPadlockGeometry();
  const cracks = createWaxCracksGeometry();

  for (const [name, geom] of [
    ["rim", rim],
    ["basin", basin],
    ["lock", lock],
    ["cracks", cracks],
  ] as const) {
    geom.computeBoundingBox();
    const pos = geom.attributes.position;
    assert.ok(pos.count > 0, `${name} must have vertices`);
    for (let i = 0; i < pos.count; i++) {
      assert.ok(
        Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)),
        `${name} has non-finite vertex at ${i}`,
      );
    }
  }

  const rimBox = rim.boundingBox!;
  const basinBox = basin.boundingBox!;
  const lockBox = lock.boundingBox!;
  assert.ok(Math.abs(rimBox.min.z) < 1e-6);
  assert.ok(Math.abs(basinBox.min.z) < 1e-6);
  assert.ok(Math.abs(lockBox.min.z) < 1e-6);
  assert.ok(rimBox.max.z > basinBox.max.z, "rim must rise above recessed wax basin");
  assert.ok(rimBox.max.x <= 0.45 && rimBox.min.x >= -0.45);
  assert.ok(lockBox.max.x < 0.16 && lockBox.min.x > -0.16);

  rim.dispose();
  basin.dispose();
  lock.dispose();
  cracks.dispose();
});

test("createWaxShardGeometries builds 6 centered 3D shards matching flight quadrants with 2 material groups", () => {
  const shards = createWaxShardGeometries();
  assert.equal(shards.length, 6);

  const mid = sealToThree(poseAt(0.845).seal, 1).fragments;

  for (let i = 0; i < shards.length; i++) {
    const shard = shards[i];
    assert.equal(shard.index, i);
    const [cx, cy] = shard.centroid;
    const [fx, fy] = mid[i].position;
    // Centroid tiap keping searah dengan arah lemparan fragmennya di kuadran yang sama.
    assert.ok(cx * fx + cy * fy > 0, `shard ${i} centroid (${cx}, ${cy}) opposes flight (${fx}, ${fy})`);

    const geom = shard.geometry;
    geom.computeBoundingBox();
    const bbox = geom.boundingBox!;
    assert.ok(Math.abs(bbox.min.z) < 1e-6);
    assert.ok(bbox.max.z > 0.04);
    const materialIndices = [...new Set(geom.groups.map((g) => g.materialIndex))];
    assert.deepEqual(materialIndices, [0, 1]);

    const pos = geom.attributes.position;
    assert.ok(pos.count > 0);
    for (let v = 0; v < pos.count; v++) {
      assert.ok(Number.isFinite(pos.getX(v)) && Number.isFinite(pos.getY(v)) && Number.isFinite(pos.getZ(v)));
    }
    geom.dispose();
  }
});

test("createWaxResidueGeometries and generateWaxBumpTextureData build valid residue and deterministic bump", () => {
  const { stainRing, crumbs } = createWaxResidueGeometries();
  stainRing.computeBoundingBox();
  assert.ok(stainRing.attributes.position.count > 0);
  assert.equal(crumbs.length, 5);
  for (const crumb of crumbs) {
    crumb.geometry.computeBoundingBox();
    assert.ok(crumb.geometry.attributes.position.count > 0);
    assert.ok(Math.abs(crumb.geometry.boundingBox!.min.z) < 1e-6);
    crumb.geometry.dispose();
  }
  stainRing.dispose();

  const size = 64;
  const a = generateWaxBumpTextureData(size);
  const b = generateWaxBumpTextureData(size);
  assert.equal(a.length, size * size * 4);
  assert.deepEqual(a, b);
  let min = 255;
  let max = 0;
  for (let i = 0; i < size * size; i++) {
    const v = a[i * 4];
    if (v < min) min = v;
    if (v > max) max = v;
    assert.equal(a[i * 4 + 3], 255);
  }
  assert.ok(max - min >= 40, `wax bump too flat: [${min}, ${max}]`);
});
