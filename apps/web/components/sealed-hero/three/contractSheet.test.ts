import { test } from "node:test";
import assert from "node:assert/strict";
import { CARD_BOXES } from "../pose.ts";
import { PAPER_THICKNESS, createCurledPaperGeometry, paperCurlZ } from "./paperMaterial.ts";
import { createSignatureGeometry } from "./signature.ts";
import { CONTRACT_CONTENT } from "./stageCopy.ts";
import { HERO_THEME, contrastRatio } from "./theme.ts";

function bounds(arr: ArrayLike<number>, stride: number, offset: number): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (let i = offset; i < arr.length; i += stride) {
    assert.ok(Number.isFinite(arr[i]), `NaN/Infinity at ${i}`);
    min = Math.min(min, arr[i]);
    max = Math.max(max, arr[i]);
  }
  return [min, max];
}

test("contract box uses A4 portrait ratio", () => {
  const { width, height } = CARD_BOXES.contract;
  assert.ok(Math.abs(height / width - 1.414) < 0.01, `ratio ${height / width}`);
});

test("createCurledPaperGeometry keeps exact sheet size, lifts only the bottom edge, and stays deterministic", () => {
  const curl = 0.04;
  const a = createCurledPaperGeometry(2.2, 3.11, curl);
  const b = createCurledPaperGeometry(2.2, 3.11, curl);
  const pos = a.attributes.position.array;
  assert.deepEqual(pos, b.attributes.position.array);

  const [minX, maxX] = bounds(pos, 3, 0);
  const [minY, maxY] = bounds(pos, 3, 1);
  const [minZ, maxZ] = bounds(pos, 3, 2);
  assert.ok(Math.abs(minX + 1.1) < 1e-5 && Math.abs(maxX - 1.1) < 1e-5, `x [${minX}, ${maxX}]`);
  assert.ok(Math.abs(minY + 1.555) < 1e-5 && Math.abs(maxY - 1.555) < 1e-5, `y [${minY}, ${maxY}]`);
  assert.ok(Math.abs(minZ + PAPER_THICKNESS / 2) < 1e-5, `minZ ${minZ}`);
  assert.ok(maxZ > PAPER_THICKNESS / 2 + curl * 0.5 && maxZ <= PAPER_THICKNESS / 2 + curl + 1e-5, `maxZ ${maxZ}`);

  // Segmented: enough vertices for a smooth bend, not a flat board.
  assert.ok(a.attributes.position.count > 200);
  const [minU, maxU] = bounds(a.attributes.uv.array, 2, 0);
  const [minV, maxV] = bounds(a.attributes.uv.array, 2, 1);
  assert.ok(minU >= 0 && maxU <= 1 && minV >= 0 && maxV <= 1);
  assert.deepEqual([...new Set(a.groups.map((g) => g.materialIndex))].sort(), [0, 1]);
  for (const n of a.attributes.normal.array) assert.ok(Number.isFinite(n));

  a.dispose();
  b.dispose();
});

test("paperCurlZ is flat at the top and lifts toward the bottom edge", () => {
  const w = 2.2;
  const h = 3.11;
  assert.equal(paperCurlZ(0, h / 2, w, h, 0.04), 0);
  assert.equal(paperCurlZ(0, 0, w, h, 0.04), 0);
  const bottomRight = paperCurlZ(w / 2, -h / 2, w, h, 0.04);
  const bottomLeft = paperCurlZ(-w / 2, -h / 2, w, h, 0.04);
  assert.ok(bottomRight > bottomLeft && bottomLeft > 0);
  assert.ok(Math.abs(bottomRight - 0.04) < 1e-9);
});

test("createSignatureGeometry is a deterministic ink stroke inside its box with [0,1] UVs", () => {
  const a = createSignatureGeometry(7, 0.7, 0.24, 0.012);
  const b = createSignatureGeometry(7, 0.7, 0.24, 0.012);
  const c = createSignatureGeometry(13, 0.7, 0.24, 0.012);
  const pos = a.attributes.position.array;
  assert.deepEqual(pos, b.attributes.position.array);
  assert.notDeepEqual(pos, c.attributes.position.array);

  const [minX, maxX] = bounds(pos, 3, 0);
  const [minY, maxY] = bounds(pos, 3, 1);
  assert.ok(minX >= -0.35 - 1e-6 && maxX <= 0.35 + 1e-6, `x [${minX}, ${maxX}]`);
  assert.ok(minY >= -0.12 - 1e-6 && maxY <= 0.12 + 1e-6, `y [${minY}, ${maxY}]`);
  // Fills its box: a real flourish, not a flat line.
  assert.ok(maxX - minX > 0.6, `width ${maxX - minX}`);
  assert.ok(maxY - minY > 0.12, `height ${maxY - minY}`);

  const [minU, maxU] = bounds(a.attributes.uv.array, 2, 0);
  const [minV, maxV] = bounds(a.attributes.uv.array, 2, 1);
  assert.ok(minU >= 0 && maxU <= 1 && minV >= 0 && maxV <= 1);
  assert.ok(a.index && a.index.count > 0);

  a.dispose();
  b.dispose();
  c.dispose();
});

test("contract copy uses exact GLOSSARY terms and stays non-escrow", () => {
  assert.equal(CONTRACT_CONTENT.title, "Kontrak");
  assert.equal(CONTRACT_CONTENT.letterhead, "Sealed");
  assert.equal(CONTRACT_CONTENT.scope.length, 3);
  assert.ok(CONTRACT_CONTENT.revisionQuota.includes("Putaran"));
  assert.ok(CONTRACT_CONTENT.milestones.includes("Milestone"));
  assert.deepEqual(
    CONTRACT_CONTENT.signatures.map((s) => s.role),
    ["Freelancer", "Klien"],
  );
  assert.equal(CONTRACT_CONTENT.stampLabel, "Terkunci");

  const allText = JSON.stringify(CONTRACT_CONTENT).toLowerCase();
  for (const banned of ["saldo", "dana ditahan", "escrow", "kesepakatan", "amandemen", "revisi ke-"]) {
    assert.ok(!allText.includes(banned), `contract copy must not contain "${banned}"`);
  }
});

test("signature ink keeps >= 4.5:1 against paper in light and dark modes", () => {
  for (const mode of ["light", "dark"] as const) {
    const theme = HERO_THEME[mode];
    const ratio = contrastRatio(theme.signatureInk, theme.paper);
    assert.ok(ratio >= 4.5, `${mode} signatureInk contrast ${ratio.toFixed(2)} < 4.5`);
  }
});
