import { test } from "node:test";
import assert from "node:assert/strict";
import { CARD_BOXES, KEY_LIGHT_THREE, SCENE_SIZE, poseAt } from "../pose.ts";
import { CONFIRMED_CHIP_BOX } from "./previewLayout.ts";
import {
  PAPER_THICKNESS,
  createCurledPaperGeometry,
  generatePaperTextureData,
  generateThermalTextureData,
} from "./paperMaterial.ts";
import { INVOICE_CONTENT } from "./stageCopy.ts";
import { HERO_THEME, contrastFromLuminance, contrastRatio, litPaperLuminance, relativeLuminance } from "./theme.ts";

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

test("Pembayaran box is a long receipt, at least 1.7 times taller than wide", () => {
  const { width, height } = CARD_BOXES.invoice;
  assert.ok(height / width >= 1.7, `ratio ${height / width}`);
});

test("receipt sheet has torn zigzag top and bottom edges inside its exact box", () => {
  const torn = { teeth: 14, depth: 0.05 };
  const a = createCurledPaperGeometry(1.9, 3.4, 0.06, torn);
  const b = createCurledPaperGeometry(1.9, 3.4, 0.06, torn);
  const pos = a.attributes.position;
  assert.deepEqual(pos.array, b.attributes.position.array);

  const [minX, maxX] = bounds(pos.array, 3, 0);
  const [minY, maxY] = bounds(pos.array, 3, 1);
  const [minZ, maxZ] = bounds(pos.array, 3, 2);
  assert.ok(Math.abs(minX + 0.95) < 1e-5 && Math.abs(maxX - 0.95) < 1e-5, `x [${minX}, ${maxX}]`);
  assert.ok(Math.abs(minY + 1.7) < 1e-5 && Math.abs(maxY - 1.7) < 1e-5, `y [${minY}, ${maxY}]`);
  assert.ok(Math.abs(minZ + PAPER_THICKNESS / 2) < 1e-5 && maxZ <= PAPER_THICKNESS / 2 + 0.06 + 1e-5);

  // Tiap tepi bergantian antara puncak (y = ±1.7) dan lembah sedalam `depth`.
  const edge = new Map<number, number>();
  const bottom = new Map<number, number>();
  for (let i = 0; i < pos.count; i++) {
    const x = Math.round(pos.getX(i) * 1e4);
    const y = pos.getY(i);
    if (y > 1.6) edge.set(x, y);
    if (y < -1.6) bottom.set(x, y);
  }
  for (const [row, sign] of [[edge, 1], [bottom, -1]] as const) {
    const ys = [...row.entries()].sort((p, q) => p[0] - q[0]).map(([, y]) => y * sign);
    assert.equal(ys.length, torn.teeth * 2 + 1);
    ys.forEach((y, i) => assert.ok(Math.abs(y - (i % 2 ? 1.65 : 1.7)) < 1e-5, `tooth ${i}: ${y}`));
  }

  const [minU, maxU] = bounds(a.attributes.uv.array, 2, 0);
  const [minV, maxV] = bounds(a.attributes.uv.array, 2, 1);
  assert.ok(minU >= 0 && maxU <= 1 && minV >= 0 && maxV <= 1);
  for (const n of a.attributes.normal.array) assert.ok(Number.isFinite(n));
  assert.deepEqual([...new Set(a.groups.map((g) => g.materialIndex))].sort(), [0, 1]);

  a.dispose();
  b.dispose();
});

test("thermal paper texture is deterministic, non-flat, tileable, and slicker than cotton paper", () => {
  const size = 64;
  const a = generateThermalTextureData(size);
  const b = generateThermalTextureData(size);
  assert.equal(a.bump.length, size * size * 4);
  assert.equal(a.roughness.length, size * size * 4);
  assert.deepEqual(a.bump, b.bump);
  assert.deepEqual(a.roughness, b.roughness);

  const [minBump, maxBump] = bounds(a.bump, 4, 0);
  const [minRough, maxRough] = bounds(a.roughness, 4, 0);
  assert.ok(maxBump - minBump >= 40, `bump too flat: [${minBump}, ${maxBump}]`);
  assert.ok(maxRough - minRough >= 12, `roughness too flat: [${minRough}, ${maxRough}]`);
  assert.ok(maxRough < bounds(generatePaperTextureData(size).roughness, 4, 0)[0], `not slicker: ${maxRough}`);

  let maxWrapDiff = 0;
  for (let i = 0; i < size; i++) {
    const horiz = Math.abs(a.bump[(i * size + size - 1) * 4] - a.bump[i * size * 4]);
    const vert = Math.abs(a.bump[((size - 1) * size + i) * 4] - a.bump[i * 4]);
    maxWrapDiff = Math.max(maxWrapDiff, horiz, vert);
  }
  assert.ok(maxWrapDiff < 140, `seam discontinuity too high: ${maxWrapDiff}`);
});

test("inks keep >= 4.5:1 on thermal paper, flat and lit, in light and dark modes", () => {
  const tilts = [-30, 0, 30].map((deg) => (deg * Math.PI) / 180);
  for (const mode of ["light", "dark"] as const) {
    const theme = HERO_THEME[mode];
    const thermal = { ...theme, paper: theme.thermalPaper };
    // Thermal harus putih kebiruan: kanal biru di atas kanal merah.
    const [r, , bl] = [1, 3, 5].map((i) => parseInt(theme.thermalPaper.slice(i, i + 2), 16));
    assert.ok(bl > r, `${mode} thermalPaper ${theme.thermalPaper} is not bluish`);

    for (const key of ["thermalInk", "thermalMuted", "success"] as const) {
      const flat = contrastRatio(theme[key], theme.thermalPaper);
      assert.ok(flat >= 4.5, `${mode} ${key} contrast ${flat.toFixed(2)} < 4.5`);
      for (const ax of tilts) {
        for (const ay of tilts) {
          const normal = [Math.sin(ay) * Math.cos(ax), -Math.sin(ax), Math.cos(ay) * Math.cos(ax)] as const;
          const lit = contrastFromLuminance(relativeLuminance(theme[key]), litPaperLuminance(thermal, normal, KEY_LIGHT_THREE));
          // Stempel hanya dibaca saat struk menghadap depan; teks rincian dijaga di semua kemiringan.
          if (key !== "success" || (ax === 0 && ay === 0)) assert.ok(lit >= 4.5, `${mode} lit ${key} ${lit.toFixed(2)} < 4.5`);
        }
      }
    }
  }
});

test("receipt copy lists Tagihan that add up to the Pembayaran total and stays non-escrow", () => {
  assert.deepEqual(
    INVOICE_CONTENT.items.map((i) => [i.label, i.amount, i.amountLabel]),
    [
      ["Tagihan Milestone 2", 600_000, "Rp600.000"],
      ["Tagihan Addendum #1", 150_000, "Rp150.000"],
    ],
  );
  assert.equal(INVOICE_CONTENT.items.reduce((sum, i) => sum + i.amount, 0), 750_000);
  assert.equal(INVOICE_CONTENT.totalAmount, 750_000);
  assert.equal(INVOICE_CONTENT.totalLabel, "Rp750.000");
  assert.equal(INVOICE_CONTENT.totalRowLabel, "Total");
  assert.equal(INVOICE_CONTENT.merchant, "Sealed");
  assert.equal(INVOICE_CONTENT.project, "Logo Kopi Senja");
  assert.equal(INVOICE_CONTENT.label, "Pembayaran · QRIS");
  assert.equal(INVOICE_CONTENT.stampLabel, "Lunas");

  const allText = JSON.stringify(INVOICE_CONTENT).toLowerCase();
  for (const banned of ["saldo", "dana ditahan", "escrow", "invoice", "kesepakatan"]) {
    assert.ok(!allText.includes(banned), `receipt copy must not contain "${banned}"`);
  }
});

test("receipt stays below the confirmed label chip and, on 375px layouts, above the headline", () => {
  const box = CARD_BOXES.invoice;
  const chipBottom = CARD_BOXES.preview.top + CONFIRMED_CHIP_BOX.top + CONFIRMED_CHIP_BOX.height - SCENE_SIZE / 2;
  for (const variant of ["desktop", "mobile", "reduced"] as const) {
    for (let i = 0; i <= 280; i++) {
      const p = 0.72 + i * 0.001;
      const el = poseAt(p, variant).invoice;
      if (el.opacity <= 0) continue;
      const center = box.top + box.height / 2 + el.y - SCENE_SIZE / 2;
      const half = (box.height * el.scale) / 2;
      assert.ok(center - half >= chipBottom - 4, `${variant} receipt covers the chip at p=${p}: top ${center - half}`);
      // Di bawah y=190 (px adegan) struk menabrak headline pada 375×667.
      if (variant !== "desktop") assert.ok(center + half <= 190, `${variant} receipt hits headline at p=${p}: ${center + half}`);
    }
  }
});
