import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { CARD_BOXES, boxSizeToThree, type Vec3 } from "../pose.ts";
import { FOLDER } from "./folder.ts";
import { createHashThreadGeometry, hashChainAnchors, hashThreadDrawCount } from "./hashChain.ts";

const [W, H] = boxSizeToThree(CARD_BOXES.evidence);

function verticesOf(g: THREE.BufferGeometry): Vec3[] {
  const pos = g.attributes.position;
  const pts: Vec3[] = [];
  for (let i = 0; i < pos.count; i++) pts.push([pos.getX(i), pos.getY(i), pos.getZ(i)]);
  return pts;
}

test("hashChainAnchors derives left-to-right finite anchors from folder sheet poses", () => {
  const anchors = hashChainAnchors(FOLDER.sheets, H);
  const pts = [anchors.contract, anchors.addendum, anchors.receipt];

  for (const [x, y, z] of pts) {
    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z));
    assert.ok(Math.abs(x) <= W / 2 && Math.abs(y) <= H / 2, `anchor out of folder bounds: ${x},${y}`);
    assert.ok(y > -H / 2 + FOLDER.pocket.height, `anchor overlaps front pocket: y=${y}`);
  }
  assert.ok(anchors.contract[0] < anchors.addendum[0] && anchors.addendum[0] < anchors.receipt[0]);

  const shifted = {
    ...FOLDER.sheets,
    addendum: { ...FOLDER.sheets.addendum, x: FOLDER.sheets.addendum.x - 0.12, top: FOLDER.sheets.addendum.top + 0.05 },
  };
  const movedAnchors = hashChainAnchors(shifted, H);
  assert.ok(movedAnchors.addendum[0] < anchors.addendum[0]);
  assert.ok(movedAnchors.addendum[1] < anchors.addendum[1]);
  assert.deepEqual(movedAnchors.contract, anchors.contract);
  assert.deepEqual(movedAnchors.receipt, anchors.receipt);
});

test("hash thread geometry is deterministic, finite, bounded, and clears tab, pocket, and ink lines", () => {
  const anchors = hashChainAnchors(FOLDER.sheets, H);
  const g1 = createHashThreadGeometry(anchors.contract, anchors.addendum);
  const g1Copy = createHashThreadGeometry(anchors.contract, anchors.addendum);
  const g2 = createHashThreadGeometry(anchors.addendum, anchors.receipt);

  try {
    assert.deepEqual(g1.attributes.position.array, g1Copy.attributes.position.array);
    assert.ok(g1.index && g1.index.count > 0);
    assert.ok(g2.index && g2.index.count > 0);

    const tabRight = -W / 2 + FOLDER.tab.width;
    const tabBase = H / 2 - FOLDER.tab.height;
    const pocketTop = -H / 2 + FOLDER.pocket.height;
    // Area garis tulisan di tiap dokumen agar benang tidak menutupi konten yang terbaca.
    const inkBoxes: ReadonlyArray<readonly [string, number, number, number, number]> = [
      ["contract ink", -0.77, -0.27, 0.13, 0.23],
      ["addendum ink", 0.18, 0.62, 0.16, 0.31],
      ["receipt ink", 0.48, 0.76, 0.19, 0.405],
    ];

    for (const [label, g] of [["contract->addendum", g1], ["addendum->receipt", g2]] as const) {
      for (const name of ["position", "normal"] as const) {
        for (const v of g.attributes[name].array) {
          assert.ok(Number.isFinite(v), `${label} ${name} has non-finite ${v}`);
        }
      }
      for (const [x, y] of verticesOf(g)) {
        assert.ok(Math.abs(x) <= W / 2 && Math.abs(y) <= H / 2, `${label} exits folder at ${x},${y}`);
        assert.ok(!(x <= tabRight && y >= tabBase), `${label} covers tab label at ${x},${y}`);
        assert.ok(y > pocketTop, `${label} covers front pocket at y=${y}`);
        for (const [inkName, x0, x1, y0, y1] of inkBoxes) {
          assert.ok(!(x >= x0 && x <= x1 && y >= y0 && y <= y1), `${label} covers ${inkName} at ${x},${y}`);
        }
      }
    }
  } finally {
    g1.dispose();
    g1Copy.dispose();
    g2.dispose();
  }
});

test("hashThreadDrawCount reveals tube progressively from start to end", () => {
  const anchors = hashChainAnchors(FOLDER.sheets, H);
  const geom = createHashThreadGeometry(anchors.contract, anchors.addendum);
  try {
    const total = geom.index!.count;
    assert.equal(hashThreadDrawCount(geom, 0), 0);
    assert.equal(hashThreadDrawCount(geom, -0.2), 0);
    assert.equal(hashThreadDrawCount(geom, 1), total);
    assert.equal(hashThreadDrawCount(geom, 1.5), total);

    let prev = 0;
    for (let i = 0; i <= 20; i++) {
      const count = hashThreadDrawCount(geom, i / 20);
      assert.equal(count % 3, 0, `drawCount ${count} must stay triangle-aligned`);
      assert.ok(count >= prev && count <= total);
      prev = count;
    }

    const half = hashThreadDrawCount(geom, 0.5);
    assert.ok(half > 0 && half < total);
    const pos = geom.attributes.position;
    const fromVec = new THREE.Vector3(...anchors.contract);
    const toVec = new THREE.Vector3(...anchors.addendum);
    const p = new THREE.Vector3();
    for (let i = 0; i < half; i++) {
      const idx = geom.index!.getX(i);
      p.fromBufferAttribute(pos, idx);
      assert.ok(p.distanceTo(fromVec) <= p.distanceTo(toVec) + 0.12, `early vertex at index ${i} too close to destination`);
    }
  } finally {
    geom.dispose();
  }
});
