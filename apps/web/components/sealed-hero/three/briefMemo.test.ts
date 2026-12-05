import { test } from "node:test";
import assert from "node:assert/strict";
import type * as THREE from "three";
import { BRIEF_BOARD_BOX, CARD_BOXES } from "../pose.ts";
import {
  createBoardFrameGeometry,
  createCorkBoardGeometry,
  createPushPinGeometry,
  generateCorkTextureData,
} from "./briefGeometry.ts";
import { PAPER_THICKNESS } from "./paperMaterial.ts";
import { BRIEF_CONTENT } from "./stageCopy.ts";
import { HERO_THEME, contrastRatio } from "./theme.ts";

/** Deterministik, tanpa NaN, UV di [0,1]; mengembalikan bounding box. */
function checkGeometry(make: () => THREE.BufferGeometry): THREE.Box3 {
  const a = make();
  const b = make();
  assert.deepEqual(a.attributes.position.array, b.attributes.position.array);
  for (const name of ["position", "normal", "uv"] as const) {
    for (const v of a.attributes[name].array) assert.ok(Number.isFinite(v), `${name} has ${v}`);
  }
  for (const v of a.attributes.uv.array) assert.ok(v >= 0 && v <= 1, `uv ${v}`);
  a.computeBoundingBox();
  const box = a.boundingBox!.clone();
  a.dispose();
  b.dispose();
  return box;
}

function assertBox(box: THREE.Box3, min: number[], max: number[]) {
  [box.min.x, box.min.y, box.min.z].forEach((v, i) => assert.ok(Math.abs(v - min[i]) < 1e-5, `min[${i}] ${v} != ${min[i]}`));
  [box.max.x, box.max.y, box.max.z].forEach((v, i) => assert.ok(Math.abs(v - max[i]) < 1e-5, `max[${i}] ${v} != ${max[i]}`));
}

/** Papan duduk di antara muka belakang memo dan bidang bayangan meja (z = -0.06). */
const BOARD_FRONT = -PAPER_THICKNESS / 2;

test("cork board sits right behind the memo and above the desk", () => {
  const box = checkGeometry(() => createCorkBoardGeometry(2.4, 2));
  assert.ok(Math.abs(box.min.x + 1.2) < 1e-5 && Math.abs(box.min.y + 1) < 1e-5);
  assert.ok(Math.abs(box.max.x - 1.2) < 1e-5 && Math.abs(box.max.y - 1) < 1e-5);
  assert.ok(box.max.z <= BOARD_FRONT + 1e-6, `front ${box.max.z}`);
  assert.ok(box.min.z > -0.06, `back ${box.min.z} sinks into the desk`);
});

test("board frame rings the cork at its outer size without covering the memo face", () => {
  const box = checkGeometry(() => createBoardFrameGeometry(2.4, 2, 0.08));
  assert.ok(Math.abs(box.min.x + 1.2) < 1e-5 && Math.abs(box.max.x - 1.2) < 1e-5);
  assert.ok(Math.abs(box.min.y + 1) < 1e-5 && Math.abs(box.max.y - 1) < 1e-5);
  assert.ok(box.min.z > -0.06 && box.max.z < PAPER_THICKNESS / 2, `z [${box.min.z}, ${box.max.z}]`);
});

test("push pin stands on its base along +z with the given radius and height", () => {
  assertBox(checkGeometry(() => createPushPinGeometry(0.1, 0.18)), [-0.1, -0.1, 0], [0.1, 0.1, 0.18]);
});

test("cork texture is deterministic, opaque, and not flat", () => {
  const a = generateCorkTextureData(64);
  assert.deepEqual(a, generateCorkTextureData(64));
  const reds = a.filter((_, i) => i % 4 === 0);
  assert.ok(Math.max(...reds) - Math.min(...reds) > 40, "cork grain too flat");
  assert.ok(a.every((v, i) => i % 4 !== 3 || v === 255));
});

test("brief memo box is a memo sheet inset inside its board", () => {
  const memo = CARD_BOXES.brief;
  const board = BRIEF_BOARD_BOX;
  const ratio = memo.height / memo.width;
  assert.ok(ratio > 0.7 && ratio < 1.414, `memo ratio ${ratio}`);
  const margin = memo.left - board.left;
  assert.ok(margin > 0);
  assert.equal(memo.top - board.top, margin);
  assert.equal(board.width, memo.width + 2 * margin);
  assert.equal(board.height, memo.height + 2 * margin);
  // Papan tidak boleh menabrak baris Penawaran yang masuk saat Brief masih di meja.
  assert.ok(board.top + board.height < CARD_BOXES.offers[0].top);
});

test("brief copy lists the work needed, keeps budget label equal to its amount, and uses GLOSSARY terms", () => {
  assert.equal(BRIEF_CONTENT.eyebrow, "Brief · Papan Brief");
  assert.equal(BRIEF_CONTENT.title, "Logo kedai Kopi Senja");
  assert.ok(BRIEF_CONTENT.needs.length >= 2);
  assert.equal(BRIEF_CONTENT.budget, 1_200_000);
  assert.ok(BRIEF_CONTENT.budgetLabel.includes(`Rp${BRIEF_CONTENT.budget.toLocaleString("id-ID")}`));
  assert.ok(BRIEF_CONTENT.client.startsWith("Klien:"));
  const allText = JSON.stringify(BRIEF_CONTENT).toLowerCase();
  for (const banned of ["saldo", "dana ditahan", "escrow", "lowongan", "job post"]) {
    assert.ok(!allText.includes(banned), `brief copy must not contain "${banned}"`);
  }
});

test("memo inks keep >= 4.5:1 and the pin and cork stand out from the paper in light and dark", () => {
  for (const mode of ["light", "dark"] as const) {
    const theme = HERO_THEME[mode];
    assert.ok(contrastRatio(theme.cardInk, theme.paper) >= 4.5, `${mode} ink`);
    assert.ok(contrastRatio(theme.cardMuted, theme.paper) >= 4.5, `${mode} muted`);
    assert.ok(contrastRatio(theme.pinHead, theme.paper) >= 3, `${mode} pin`);
    assert.ok(contrastRatio(theme.cork, theme.paper) >= 1.5, `${mode} cork`);
  }
});
