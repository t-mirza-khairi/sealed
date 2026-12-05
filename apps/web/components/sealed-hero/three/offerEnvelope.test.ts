import { test } from "node:test";
import assert from "node:assert/strict";
import type * as THREE from "three";
import { CARD_BOXES, KEY_LIGHT_THREE, boxSizeToThree, poseAt } from "../pose.ts";
import { ENVELOPE, createEnvelopeFlapGeometry, createEnvelopePocketGeometry, slipCenterY, slipTopY } from "./envelope.ts";
import { OFFERS_CONTENT } from "./stageCopy.ts";
import { HERO_THEME, contrastFromLuminance, contrastRatio, litPaperLuminance, relativeLuminance } from "./theme.ts";

test("offer copy: three Penawaran, matching nominal labels, picked one is the offer the pose picks", () => {
  assert.equal(OFFERS_CONTENT.label, "Penawaran");
  assert.equal(OFFERS_CONTENT.offers.length, 3);
  const picked = poseAt(0.17).offers;
  OFFERS_CONTENT.offers.forEach((offer, i) => {
    assert.equal(offer.priceLabel, `Rp${offer.amount.toLocaleString("id-ID")}`);
    assert.ok(offer.rounds.endsWith("Putaran"));
    assert.equal(offer.picked, picked[i].ringOpacity === 1);
  });

  const allText = JSON.stringify(OFFERS_CONTENT).toLowerCase();
  for (const banned of ["saldo", "dana ditahan", "escrow", "proposal", "revisi"]) {
    assert.ok(!allText.includes(banned), `offer copy must not contain "${banned}"`);
  }
});

test("envelope ink keeps >= 4.5:1 on the printed flap and pocket, unlit and lit, in light and dark", () => {
  for (const mode of ["light", "dark"] as const) {
    const theme = HERO_THEME[mode];
    for (const surface of [theme.envelope, theme.envelopeFlap]) {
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

const sheetSize = (g: THREE.BufferGeometry) => {
  g.computeBoundingBox();
  const b = g.boundingBox!;
  return [b.min.x, b.max.x, b.min.y, b.max.y, b.min.z, b.max.z];
};

function assertSheet(make: () => THREE.ShapeGeometry, width: number, height: number) {
  const a = make();
  const b = make();
  assert.deepEqual(a.attributes.position.array, b.attributes.position.array);
  for (const v of a.attributes.position.array) assert.ok(Number.isFinite(v), "NaN position");
  const [minX, maxX, minY, maxY, minZ, maxZ] = sheetSize(a);
  [minX + width / 2, maxX - width / 2, minY + height / 2, maxY - height / 2, minZ, maxZ].forEach((d, i) =>
    assert.ok(Math.abs(d) < 1e-5, `bbox side ${i} off by ${d}`),
  );
  for (const v of a.attributes.uv.array) assert.ok(v >= 0 && v <= 1, `uv ${v} out of [0,1]`);
  return a;
}

/** y tertinggi titik geometri pada |x| < 0.01, yaitu dasar takik V di tengah kantong. */
function topAtCenter(g: THREE.BufferGeometry): number {
  const p = g.attributes.position;
  let top = -Infinity;
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.01) top = Math.max(top, p.getY(i));
  return top;
}

test("envelope pocket is a deterministic flat sheet with a V notch cut into its top edge", () => {
  const g = assertSheet(() => createEnvelopePocketGeometry(1.5, 0.68, 0.22), 1.5, 0.68);
  assert.ok(Math.abs(topAtCenter(g) - (0.34 - 0.22)) < 1e-5, `notch at ${topAtCenter(g)}`);
});

test("envelope flap is a deterministic flat sheet that narrows to its tip", () => {
  const g = assertSheet(() => createEnvelopeFlapGeometry(1.5, 0.44), 1.5, 0.44);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.21) assert.ok(Math.abs(p.getX(i)) < 0.1, "tip too wide");
});

test("envelope box is landscape", () => {
  for (const box of CARD_BOXES.offers) {
    const ratio = box.width / box.height;
    assert.ok(ratio > 1.4 && ratio < 2, `ratio ${ratio}`);
  }
});

test("slip rests tucked in the pocket with its text above it, and the picked slip comes fully out", () => {
  const { slip, pocket } = ENVELOPE;
  const [envelopeW, envelopeH] = boxSizeToThree(CARD_BOXES.offers[1]);
  const pocketTop = -envelopeH / 2 + pocket.height;
  assert.ok(slip.width < envelopeW);

  const restBottom = slipCenterY(0) - slip.height / 2;
  assert.ok(restBottom < pocketTop - pocket.notch && restBottom > -envelopeH / 2, `rest bottom ${restBottom}`);
  const textBottom = slipTopY(0) - slip.roundsTop - slip.roundsSize * 1.25;
  assert.ok(textBottom > pocketTop, "price and Putaran hidden at rest");

  assert.ok(slipCenterY(1) - slip.height / 2 > pocketTop, "picked slip still inside the envelope");
  assert.ok(slipCenterY(0.5) > slipCenterY(0) && slipCenterY(0.5) < slipCenterY(1));
});
