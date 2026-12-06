import { test } from "node:test";
import assert from "node:assert/strict";
import type * as THREE from "three";
import { CARD_BOXES, KEY_LIGHT_THREE, boxSizeToThree } from "../pose.ts";
import { FOLDER, createFolderBackGeometry, createFolderPocketGeometry } from "./folder.ts";
import { PAPER_THICKNESS } from "./paperMaterial.ts";
import { HERO_THEME, contrastFromLuminance, contrastRatio, litPaperLuminance, relativeLuminance } from "./theme.ts";

const [W, H] = boxSizeToThree(CARD_BOXES.evidence);

function assertFolderGeometry(make: () => THREE.BufferGeometry, width: number, height: number, depth: number) {
  const a = make();
  const b = make();
  assert.deepEqual(a.attributes.position.array, b.attributes.position.array);
  for (const name of ["position", "normal", "uv"] as const) {
    for (const v of a.attributes[name].array) assert.ok(Number.isFinite(v), `${name} has ${v}`);
  }
  for (const v of a.attributes.uv.array) assert.ok(v >= 0 && v <= 1, `uv ${v} out of [0,1]`);
  a.computeBoundingBox();
  const { min, max } = a.boundingBox!;
  [min.x + width / 2, max.x - width / 2, min.y + height / 2, max.y - height / 2, min.z + depth / 2, max.z - depth / 2]
    .forEach((d, i) => assert.ok(Math.abs(d) < 1e-4, `bbox side ${i} off by ${d}`));
  return a;
}

/** Rentang x titik geometri yang lebih tinggi dari `y`. */
function xRangeAbove(g: THREE.BufferGeometry, y: number): [number, number] {
  const p = g.attributes.position;
  const xs: number[] = [];
  for (let i = 0; i < p.count; i++) if (p.getY(i) > y) xs.push(p.getX(i));
  return [Math.min(...xs), Math.max(...xs)];
}

test("folder back panel is a deterministic thick sheet filling its box, with a tab on the top left", () => {
  const g = assertFolderGeometry(() => createFolderBackGeometry(W, H), W, H, PAPER_THICKNESS);
  const [minX, maxX] = xRangeAbove(g, H / 2 - FOLDER.tab.height / 2);
  assert.ok(Math.abs(minX + W / 2) < 0.05, `tab starts at ${minX}`);
  assert.ok(maxX <= -W / 2 + FOLDER.tab.width + 0.01 && maxX < 0.05, `tab ends at ${maxX}`);
  assert.deepEqual([...new Set(g.groups.map((group) => group.materialIndex))].sort(), [0, 1]);
});

test("folder front pocket is a deterministic flat sheet whose top edge drops to the right", () => {
  const { height, drop } = FOLDER.pocket;
  const g = assertFolderGeometry(() => createFolderPocketGeometry(W, height, drop), W, height, 0);
  const [, maxX] = xRangeAbove(g, height / 2 - drop / 2);
  assert.ok(maxX < 0, `right side is not lower: ${maxX}`);
});

test("folder holds the Kontrak, Addendum, and Pembayaran receipt tucked behind the pocket", () => {
  assert.deepEqual(Object.keys(FOLDER.sheets), ["contract", "addendum", "receipt"]);
  const pocketTop = -H / 2 + FOLDER.pocket.height;
  const tabBase = H / 2 - FOLDER.tab.height;
  const tabRight = -W / 2 + FOLDER.tab.width;

  for (const [name, s] of Object.entries(FOLDER.sheets)) {
    const cos = Math.cos(s.tilt);
    const sin = Math.sin(s.tilt);
    const corners = [-1, 1].flatMap((i) =>
      [-1, 1].map((j) => {
        const [x, y] = [(i * s.width) / 2, (j * s.height) / 2];
        return [s.x + x * cos - y * sin, H / 2 - s.top - s.height / 2 + x * sin + y * cos] as const;
      }),
    );
    for (const [x, y] of corners) {
      assert.ok(Math.abs(x) <= W / 2 && Math.abs(y) <= H / 2, `${name} sticks out of the folder box at ${x},${y}`);
      // Lembar berdiri di depan panel belakang: yang naik melewati dasar tab tidak boleh menutupi label di tab.
      if (y > tabBase) assert.ok(x > tabRight, `${name} covers the tab label at ${x},${y}`);
    }
    const ys = corners.map(([, y]) => y);
    assert.ok(Math.max(...ys) > pocketTop + 0.15, `${name} is not visible above the pocket`);
    assert.ok(Math.min(...ys) < pocketTop - FOLDER.pocket.drop, `${name} floats above the pocket`);
  }
});

test("folder ink keeps >= 4.5:1 on the tab and front pocket, unlit and lit, in light and dark", () => {
  for (const mode of ["light", "dark"] as const) {
    const theme = HERO_THEME[mode];
    for (const surface of [theme.folder, theme.folderBack]) {
      const unlit = contrastRatio(theme.cardInk, surface);
      assert.ok(unlit >= 4.5, `${mode} ink on ${surface} contrast ${unlit.toFixed(2)} < 4.5`);
      const lit = contrastFromLuminance(
        relativeLuminance(theme.cardInk),
        litPaperLuminance(theme, [0, 0, 1], KEY_LIGHT_THREE, surface),
      );
      assert.ok(lit >= 4.5, `${mode} lit ink on ${surface} contrast ${lit.toFixed(2)} < 4.5`);
    }
  }
});
