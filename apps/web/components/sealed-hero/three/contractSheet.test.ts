import { test } from "node:test";
import assert from "node:assert/strict";
import { CARD_BOXES } from "../pose.ts";
import { KEY_LIGHT_THREE } from "../pose.ts";
import { PAPER_THICKNESS, createCurledPaperGeometry, paperCurlZ } from "./paperMaterial.ts";
import {
  createPenGeometry,
  createSignatureGeometry,
  sampleSignaturePoint,
  signatureDrawCount,
} from "./signature.ts";
import { createSignaturePoints } from "./signaturePath.ts";
import { CONTRACT_CONTENT } from "./stageCopy.ts";
import {
  HERO_THEME,
  contrastFromLuminance,
  contrastRatio,
  litPaperLuminance,
  relativeLuminance,
} from "./theme.ts";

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

test("createSignatureGeometry follows writing order and signatureDrawCount steps in whole triangles", () => {
  const geom = createSignatureGeometry(7, 0.76, 0.24, 0.014);
  const uv = geom.attributes.uv;
  const samples = uv.count / 2;
  let prevU = -1;
  for (let i = 0; i < samples; i++) {
    const u = uv.getX(i * 2);
    assert.ok(u > prevU, `uv.u must strictly increase at sample ${i}: ${u} <= ${prevU}`);
    assert.equal(u, uv.getX(i * 2 + 1));
    prevU = u;
  }
  assert.equal(uv.getX(0), 0);
  assert.equal(uv.getX((samples - 1) * 2), 1);

  const index = geom.index!;
  const segments = index.count / 6;
  assert.equal(segments, samples - 1);
  for (let k = 0; k < segments; k++) {
    const a = k * 2;
    assert.deepEqual(Array.from(index.array.slice(k * 6, k * 6 + 6)), [a, a + 1, a + 2, a + 1, a + 3, a + 2]);
  }

  assert.equal(signatureDrawCount(index.count, -0.5), 0);
  assert.equal(signatureDrawCount(index.count, 0), 0);
  assert.equal(signatureDrawCount(index.count, 1), index.count);
  assert.equal(signatureDrawCount(index.count, 1.5), index.count);

  let prevCount = 0;
  for (let i = 0; i <= 20; i++) {
    const count = signatureDrawCount(index.count, i / 20);
    assert.equal(count % 6, 0, `draw count must be a multiple of 6, got ${count}`);
    assert.ok(count >= prevCount, `draw count decreased: ${count} < ${prevCount}`);
    prevCount = count;
  }

  geom.dispose();
});

test("sampleSignaturePoint matches start/end vertex midpoints and stays inside the signature box", () => {
  const [w, h, stroke] = [0.76, 0.24, 0.014];
  const geom = createSignatureGeometry(7, w, h, stroke);
  const pts = createSignaturePoints(7, w, h, stroke);
  const pos = geom.attributes.position;

  const start = sampleSignaturePoint(pts, 0);
  assert.ok(Math.abs(start[0] - (pos.getX(0) + pos.getX(1)) / 2) < 1e-6);
  assert.ok(Math.abs(start[1] - (pos.getY(0) + pos.getY(1)) / 2) < 1e-6);

  const last = pos.count - 2;
  const end = sampleSignaturePoint(pts, 1);
  assert.ok(Math.abs(end[0] - (pos.getX(last) + pos.getX(last + 1)) / 2) < 1e-6);
  assert.ok(Math.abs(end[1] - (pos.getY(last) + pos.getY(last + 1)) / 2) < 1e-6);

  for (let i = 0; i <= 40; i++) {
    const [x, y] = sampleSignaturePoint(pts, i / 40);
    assert.ok(Number.isFinite(x) && Number.isFinite(y));
    assert.ok(x >= -w / 2 - 1e-6 && x <= w / 2 + 1e-6, `x=${x} out of bounds`);
    assert.ok(y >= -h / 2 - 1e-6 && y <= h / 2 + 1e-6, `y=${y} out of bounds`);
  }

  geom.dispose();
});

test("createPenGeometry is deterministic, finite, bounded with nib at y=0, and has 2 material groups", () => {
  const a = createPenGeometry(0.56, 0.026);
  const b = createPenGeometry(0.56, 0.026);
  assert.deepEqual(a.attributes.position.array, b.attributes.position.array);

  for (const name of ["position", "normal", "uv"] as const) {
    for (const v of a.attributes[name].array) {
      assert.ok(Number.isFinite(v), `${name} has non-finite ${v}`);
    }
  }
  const [minU, maxU] = bounds(a.attributes.uv.array, 2, 0);
  const [minV, maxV] = bounds(a.attributes.uv.array, 2, 1);
  assert.ok(minU >= 0 && maxU <= 1 && minV >= 0 && maxV <= 1, `uv out of [0,1]: [${minU},${maxU}] [${minV},${maxV}]`);

  a.computeBoundingBox();
  const box = a.boundingBox!;
  assert.ok(box.min.x >= -0.026 - 1e-5 && box.max.x <= 0.026 + 1e-5, `x [${box.min.x}, ${box.max.x}]`);
  assert.ok(box.min.z >= -0.026 - 1e-5 && box.max.z <= 0.026 + 1e-5, `z [${box.min.z}, ${box.max.z}]`);
  assert.ok(Math.abs(box.min.y) < 1e-5, `nib tip must sit at y=0, got ${box.min.y}`);
  assert.ok(Math.abs(box.max.y - 0.56) < 1e-5, `pen length must be 0.56, got ${box.max.y}`);
  assert.deepEqual([...new Set(a.groups.map((g) => g.materialIndex))].sort(), [0, 1]);

  a.dispose();
  b.dispose();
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

test("signature ink and pen tokens keep required contrast against paper and lit Kontrak in light and dark modes", () => {
  const normals = [0, 7, 14].map((deg) => {
    const ay = (deg * Math.PI) / 180;
    return [Math.sin(ay), 0, Math.cos(ay)] as const;
  });

  for (const mode of ["light", "dark"] as const) {
    const theme = HERO_THEME[mode];
    const ratio = contrastRatio(theme.signatureInk, theme.paper);
    assert.ok(ratio >= 4.5, `${mode} signatureInk contrast ${ratio.toFixed(2)} < 4.5`);

    const inkLum = relativeLuminance(theme.signatureInk);
    for (const normal of normals) {
      const paperLum = litPaperLuminance(theme, normal, KEY_LIGHT_THREE);
      const litContrast = contrastFromLuminance(inkLum, paperLum);
      assert.ok(litContrast >= 4.5, `${mode} lit signatureInk contrast ${litContrast.toFixed(2)} < 4.5`);
    }

    const bodyRatio = contrastRatio(theme.penBody, theme.paper);
    assert.ok(bodyRatio >= 4.5, `${mode} penBody contrast ${bodyRatio.toFixed(2)} < 4.5`);
    const nibRatio = contrastRatio(theme.penNib, theme.paper);
    assert.ok(nibRatio >= 4.5, `${mode} penNib contrast ${nibRatio.toFixed(2)} < 4.5`);
  }
});
