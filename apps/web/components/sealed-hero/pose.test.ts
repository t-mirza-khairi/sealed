import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BRIEF_FOLIO_BOX,
  BRIEF_REST_OFFSET_Z,
  CARD_BOXES,
  DESK_REST_SHOT,
  DESKTOP_SHOTS,
  KEY_LIGHT,
  KEY_LIGHT_THREE,
  SCENE_PERSPECTIVE,
  SCENE_SIZE,
  WORLD_UNIT,
  boxSizeToThree,
  cameraToThree,
  elementToThree,
  idleOffsetAt,
  keyLightPosition,
  GATHER,
  poseAt,
  stageFovForViewport,
  stageScaleForViewport,
  storyStageLiftAt,
  studioCameraAt,
  studioIdleCameraOffset,
  ZERO_IDLE_OFFSET,
  activeCardAt,
  applyCameraIdleOffset,
  isIdleActive,
  stamperContactAt,
  type CameraPose,
  type CardBox,
  type ElementPose,
  type PoseVariant,
  type ScenePose,
} from "./pose.ts";
import { ENVELOPE, slipTopY } from "./three/envelope.ts";
import { PAPER_FRONT_Z } from "./three/paperMaterial.ts";
import { PHONE_ANCHOR_Y, PHONE_DIMS } from "./three/qrisPhoneGeometry.ts";
import { RANGES, STEPS, stepAt } from "./timeline.ts";

const VARIANTS: readonly PoseVariant[] = ["desktop", "mobile", "reduced"];

test("KEY_LIGHT points from top-left with unit length", () => {
  assert.ok(KEY_LIGHT.x < 0);
  assert.ok(KEY_LIGHT.y < 0);
  assert.ok(KEY_LIGHT.z > 0);
  const len = Math.hypot(KEY_LIGHT.x, KEY_LIGHT.y, KEY_LIGHT.z);
  assert.ok(Math.abs(len - 1) < 1e-9);
});

test("poseAt is deterministic across forward and reverse scroll", () => {
  const samples = Array.from({ length: 21 }, (_, idx) => idx / 20);
  const points = [...new Set([...samples, ...STEPS.map((s) => s.captionAt)])].sort((a, b) => a - b);

  for (const variant of VARIANTS) {
    const recorded = points.map((p) => poseAt(p, variant));
    for (let i = points.length - 1; i >= 0; i--) {
      assert.deepEqual(poseAt(points[i], variant), recorded[i]);
    }
  }
});

test("openPill stays hidden before Lunas stamp finishes (p <= 0.76)", () => {
  const samples = Array.from({ length: 153 }, (_, idx) => idx * 0.005);
  const points = [...new Set([...samples, 0.7599, 0.76])].filter((p) => p <= 0.76);

  for (const variant of VARIANTS) {
    if (variant !== "reduced") {
      for (const p of points) assert.equal(poseAt(p, variant).openPill.opacity, 0, `openPill must be hidden at p=${p}`);
    }
    for (const p of SAMPLES) {
      const s = poseAt(p, variant);
      if (s.openPill.opacity > 0) assert.equal(s.invoiceStamp.opacity, 1, `${variant} openPill before Lunas at p=${p}`);
    }
    const after = Array.from({ length: 50 }, (_, idx) => 0.77 + idx * 0.004);
    assert.ok(after.some((p) => poseAt(p, variant).openPill.opacity > 0), `openPill never shows in ${variant}`);
  }
});

test("story beat poses match captionAt thresholds", () => {
  const s0 = poseAt(0);
  // Kamera drift lama tetap dipakai mobile dan reduced; desktop memakai DESKTOP_SHOTS (tes terpisah).
  const m0 = poseAt(0, "mobile").camera;
  assert.equal(m0.rotateX, 18);
  assert.equal(m0.rotateY, -26);
  assert.equal(m0.y, 0);
  assert.equal(s0.hint.opacity, 1);
  assert.equal(s0.seal.state, "intact");

  const s17 = poseAt(0.17);
  assert.equal(s17.offers[1].ringOpacity, 1);
  assert.equal(s17.offers[1].scale, 1.08);

  const s30 = poseAt(0.3);
  assert.equal(s30.contractStamp.opacity, 1);
  assert.ok(s30.contract.x < 0);

  const s43 = poseAt(0.43);
  assert.equal(s43.pin.opacity, 1);
  assert.equal(s43.pin.z, 6);

  const s49 = poseAt(0.49);
  assert.equal(s49.aiChip.opacity, 1);
  assert.equal(s49.confirmedChip.opacity, 0);

  const s54 = poseAt(0.54);
  assert.equal(s54.aiChip.opacity, 0);
  assert.equal(s54.confirmedChip.opacity, 1);

  const s64 = poseAt(0.64);
  assert.equal(s64.addendum.opacity, 1);
  assert.equal(s64.addendum.approvedOpacity, 1);
  assert.equal(s64.invoice.opacity, 0);

  const s77 = poseAt(0.77);
  assert.equal(s77.invoice.opacity, 1);
  assert.equal(s77.invoice.rotateY, 0);
  assert.equal(s77.invoiceStamp.opacity, 1);
  assert.equal(s77.seal.state, "intact");

  const s80 = poseAt(0.8);
  assert.equal(s80.seal.state, "cracking");
  assert.ok(s80.seal.crack > 0 && s80.seal.crack < 1);

  const s90 = poseAt(0.9);
  assert.equal(s90.seal.state, "broken");
  assert.equal(s90.seal.opacity, 0);
  assert.equal(s90.watermark.opacity, 0);
  assert.ok(s90.openPill.opacity > 0);

  const s100 = poseAt(1);
  assert.equal(s100.evidence.opacity, 1);
  assert.equal(s100.evidence.z, 70);
  const m100 = poseAt(1, "mobile").camera;
  assert.equal(m100.rotateX, 6);
  assert.equal(m100.rotateY, -6);
  assert.equal(m100.y, -40);
  assert.equal(s100.openPill.opacity, 0);
});

test("elementToThree and cameraToThree never produce NaN or Infinity across all steps", () => {
  const samples = STEPS.map((s) => s.captionAt).concat(0.845);
  for (const p of samples) {
    const s = poseAt(p);
    const cam = cameraToThree(s.camera);
    for (const v of [...cam.position, ...cam.rotation, cam.perspectiveOriginX, cam.perspectiveOriginY]) {
      assert.ok(Number.isFinite(v), `non-finite camera value at p=${p}: ${v}`);
    }
    const threePoses = [
      elementToThree(s.brief, CARD_BOXES.brief),
      elementToThree(s.offers[0], CARD_BOXES.offers[0]),
      elementToThree(s.offers[1], CARD_BOXES.offers[1]),
      elementToThree(s.offers[2], CARD_BOXES.offers[2]),
      elementToThree(s.contract, CARD_BOXES.contract),
      elementToThree(s.contractStamp),
      elementToThree(s.contractSignature.pen),
      elementToThree(s.contractStamper),
      elementToThree(s.addendum, CARD_BOXES.addendum),
      elementToThree(s.preview, CARD_BOXES.preview),
      elementToThree(s.openPill),
      elementToThree(s.pin),
      elementToThree(s.aiChip),
      elementToThree(s.confirmedChip),
      ...s.seal.fragments.map((f) => elementToThree(f)),
      elementToThree(s.invoice, CARD_BOXES.invoice),
      elementToThree(s.invoicePhone.pose),
      elementToThree(s.invoiceStamp),
      elementToThree(s.invoiceStamper),
      elementToThree(s.evidence, CARD_BOXES.evidence),
    ];
    for (const tp of threePoses) {
      for (const v of [...tp.position, ...tp.rotation, tp.scale, tp.opacity]) {
        assert.ok(Number.isFinite(v), `non-finite element value at p=${p}: ${v}`);
      }
    }
  }
});

test("wax seal stays intact before .78, cracks in .78-.81, shatters into 5-7 fragments until .88, and leaves residue", () => {
  for (const p of [0, 0.5, 0.77, 0.7799]) {
    const { seal } = poseAt(p);
    assert.equal(seal.state, "intact", `expected intact at p=${p}`);
    assert.equal(seal.opacity, 1);
    assert.equal(seal.crack, 0);
    assert.equal(seal.lockOpacity, 1);
    assert.equal(seal.residueOpacity, 0);
    assert.ok(seal.fragments.length >= 5 && seal.fragments.length <= 7);
    for (const f of seal.fragments) {
      assert.equal(f.opacity, 0);
    }
  }

  for (const p of [0.79, 0.8]) {
    const { seal } = poseAt(p);
    assert.equal(seal.state, "cracking", `expected cracking at p=${p}`);
    assert.ok(seal.crack > 0 && seal.crack < 1);
    assert.equal(seal.opacity, 1);
    assert.ok(seal.lockOpacity > 0 && seal.lockOpacity < 1);
    assert.equal(seal.residueOpacity, 0);
    for (const f of seal.fragments) {
      assert.equal(f.opacity, 0);
    }
  }

  assert.equal(poseAt(0.82).seal.lockOpacity, 0);

  const mid = poseAt(0.845).seal;
  assert.equal(mid.state, "shattering");
  assert.equal(mid.crack, 1);
  assert.equal(mid.opacity, 0);
  assert.ok(mid.residueOpacity > 0);
  assert.ok(mid.fragments.length >= 5 && mid.fragments.length <= 7);
  for (const f of mid.fragments) {
    assert.ok(f.opacity > 0);
  }

  for (const p of [0.88, 0.9, 1]) {
    const { seal } = poseAt(p);
    assert.equal(seal.state, "broken", `expected broken at p=${p}`);
    assert.equal(seal.opacity, 0);
    assert.equal(seal.lockOpacity, 0);
    assert.ok(seal.residueOpacity > 0);
    for (const f of seal.fragments) {
      assert.equal(f.opacity, 0);
    }
  }
});

test("stamp impact dips the card 1–2px at the hit, bounces back, with motion blur only around impact", () => {
  const cases = [
    { impact: stamperContactAt(RANGES.contract.stamper), card: "contract", stamp: "contractStamp" },
    { impact: stamperContactAt(RANGES.invoice.stamper), card: "invoice", stamp: "invoiceStamp" },
  ] as const;

  for (const { impact, card, stamp } of cases) {
    const hit = poseAt(impact);
    assert.ok(hit[card].y >= 1 && hit[card].y <= 2, `${card} must dip 1–2px at p=${impact}, got ${hit[card].y}`);
    assert.ok(hit[stamp].blur > 0, `${stamp} must blur at impact`);
    assert.equal(poseAt(impact - 0.005)[card].y, 0, `${card} must not sink before the stamp lands`);

    const after = Array.from({ length: 30 }, (_, i) => poseAt(impact + i * 0.001)[card].y);
    assert.ok(Math.min(...after) < 0, `${card} must bounce back up past rest`);

    for (const far of [impact - 0.03, impact + 0.03]) {
      assert.equal(poseAt(far)[card].y, 0, `${card} must be back at rest at p=${far}`);
      assert.equal(poseAt(far)[stamp].blur, 0, `${stamp} must be sharp at p=${far}`);
    }
  }
});

test("pin shadow shrinks and sharpens as the pin drops toward the preview", () => {
  // Fase jatuh saja (sebelum pantulan), dari z 260 ke permukaan.
  const [a, b] = RANGES.pin.drop;
  const falling = [0.02, 0.2, 0.4, 0.6].map((t) => poseAt(a + (b - a) * t).pin);
  for (let i = 1; i < falling.length; i++) {
    const [hi, lo] = [falling[i - 1], falling[i]];
    assert.ok(lo.z < hi.z, `pin must keep falling at step ${i}`);
    assert.ok(lo.shadow.blur < hi.shadow.blur, "shadow sharpens as z drops");
    assert.ok(lo.shadow.spread < hi.shadow.spread, "shadow shrinks as z drops");
    assert.ok(Math.hypot(lo.shadow.offsetX, lo.shadow.offsetY) < Math.hypot(hi.shadow.offsetX, hi.shadow.offsetY));
  }
  const high = poseAt(a + (b - a) * 0.1).pin.shadow;
  assert.ok(high.offsetX > 0 && high.offsetY > 0, "shadow falls away from the top-left key light");
});

test("pin lands with a small bounce that settles before the drop range ends", () => {
  const REST = 6;
  const [a, b] = RANGES.pin.drop;
  const samples = Array.from({ length: 201 }, (_, i) => a + ((b - a) * i) / 200);
  const zs = samples.map((p) => poseAt(p).pin.z);
  const firstTouch = zs.findIndex((z) => z <= REST + 1e-9);
  assert.ok(firstTouch > 0 && samples[firstTouch] < b, "pin touches the preview inside the drop range");

  const after = zs.slice(firstTouch);
  const peak = Math.max(...after);
  assert.ok(peak > REST + 1, "pin bounces back up after touching down");
  assert.ok(peak <= REST + 10, `bounce stays small (peak z=${peak})`);
  for (const z of after) assert.ok(z >= REST - 1e-9, "pin never sinks below the surface");

  // Pantulan sudah selesai sebelum ujung rentang, bukan tepat di ujungnya.
  const settled = samples.filter((p) => p >= a + (b - a) * 0.9);
  for (const p of [...settled, 0.5, 0.8]) assert.equal(poseAt(p).pin.z, REST, `pin rests at p=${p}`);
});

test("PREVIEW watermark fades with a light blur, not opacity alone", () => {
  const before = poseAt(0.79).watermark;
  assert.ok(before.opacity > 0);
  assert.equal(before.blur, 0, "watermark is sharp print before the fade");

  const mid = poseAt(0.85).watermark;
  assert.ok(mid.opacity > 0 && mid.opacity < before.opacity);
  assert.ok(mid.blur > 0 && mid.blur <= 4, `blur stays light (blur=${mid.blur})`);

  assert.equal(poseAt(0.9).watermark.opacity, 0);
});

test("mobile camera dolly shifts perspective-origin and translateZ across p", () => {
  const s0 = poseAt(0, "mobile").camera;
  const s50 = poseAt(0.5, "mobile").camera;
  const s100 = poseAt(1, "mobile").camera;

  assert.ok(s0.z < s50.z && s50.z < s100.z, `camera z must advance across p: ${s0.z}, ${s50.z}, ${s100.z}`);
  assert.notEqual(s0.perspectiveOriginX, s100.perspectiveOriginX);
  assert.notEqual(s0.perspectiveOriginY, s100.perspectiveOriginY);

  assert.equal(s0.rotateX, 18);
  assert.equal(s100.rotateX, 6);
  assert.equal(s0.rotateY, -26);
  assert.equal(s100.rotateY, -6);
  assert.equal(s0.y, 0);
  assert.equal(poseAt(0.9, "mobile").camera.y, 0);
  assert.equal(s100.y, -40);

  for (const p of [0, 0.5, 1]) {
    const cam = cameraToThree(poseAt(p, "mobile").camera);
    assert.ok(cam.perspectiveOriginX > 0 && cam.perspectiveOriginX < 100);
    assert.ok(cam.perspectiveOriginY > 0 && cam.perspectiveOriginY < 100);
  }
});

function sampleRange([a, b]: readonly [number, number], count = 40): number[] {
  return Array.from({ length: count + 1 }, (_, i) => a + ((b - a) * i) / count);
}

test("contract, addendum, invoice, and evidence overshoot slightly before settling", () => {
  const contractInSamples = sampleRange(RANGES.contract.in);
  const contractInZ = contractInSamples.map((p) => poseAt(p).contract.z);
  assert.ok(Math.max(...contractInZ) > 0, "contract.in z should overshoot past 0");
  assert.equal(poseAt(RANGES.contract.in[1]).contract.z, 0);

  const contractAsideSamples = sampleRange(RANGES.contract.aside);
  const contractAsideX = contractAsideSamples.map((p) => poseAt(p).contract.x);
  assert.ok(Math.min(...contractAsideX) < -190, "contract.aside x should overshoot past -190");
  assert.equal(poseAt(RANGES.contract.aside[1]).contract.x, -190);

  const addendumSamples = sampleRange(RANGES.addendum.in);
  const addendumX = addendumSamples.map((p) => poseAt(p).addendum.x);
  // Posisi diam Addendum diturunkan dari lembar Kontrak tempat ia di-staples, ≈ tengah kotaknya.
  const addendumRestX = poseAt(RANGES.addendum.in[1]).addendum.x;
  const addendumRestY = poseAt(RANGES.addendum.in[1]).addendum.y;
  assert.ok(Math.hypot(addendumRestX, addendumRestY) < 1, `addendum rests at its box, got ${addendumRestX},${addendumRestY}`);
  assert.ok(Math.min(...addendumX) < addendumRestX, "addendum.in x should overshoot past rest");

  const invoiceSamples = sampleRange(RANGES.invoice.flip);
  const invoiceRotY = invoiceSamples.map((p) => poseAt(p).invoice.rotateY);
  const minInvoiceRotY = Math.min(...invoiceRotY);
  assert.ok(minInvoiceRotY < 0 && minInvoiceRotY > -15, `invoice.flip rotateY overshoot expected in (-15, 0), got ${minInvoiceRotY}`);
  assert.equal(poseAt(RANGES.invoice.flip[1]).invoice.rotateY, 0);

  const evidenceSamples = sampleRange(RANGES.evidence.in);
  const evidenceY = evidenceSamples.map((p) => poseAt(p).evidence.y);
  const evidenceZ = evidenceSamples.map((p) => poseAt(p).evidence.z);
  assert.ok(Math.min(...evidenceY) < 0, "evidence.in y should overshoot past 0");
  assert.ok(Math.max(...evidenceZ) > 70, "evidence.in z should overshoot past 70");
  assert.equal(poseAt(RANGES.evidence.in[1]).evidence.y, 0);
  assert.equal(poseAt(RANGES.evidence.in[1]).evidence.z, 70);

  for (const p of [
    ...contractInSamples,
    ...contractAsideSamples,
    ...addendumSamples,
    ...invoiceSamples,
    ...evidenceSamples,
  ]) {
    const s = poseAt(p);
    for (const card of [s.contract, s.addendum, s.invoice, s.evidence]) {
      assert.ok(card.opacity >= 0 && card.opacity <= 1, `opacity out of [0,1] at p=${p}: ${card.opacity}`);
    }
  }
});

test("sideways motion tilts contract and addendum within 1–2 deg and returns to 0 outside range", () => {
  const cases = [
    { key: "contract", range: RANGES.contract.aside },
    { key: "addendum", range: RANGES.addendum.in },
  ] as const;

  // Finale Paket Bukti (p >= 0.9) sengaja memiringkan dokumen saat mengorbit map; dites terpisah.
  const grid = Array.from({ length: 201 }, (_, i) => i * 0.005).filter((p) => p < 0.9);

  for (const { key, range } of cases) {
    const [a, b] = range;
    for (const p of [0, a, b, ...grid.filter((v) => v <= a || v >= b)]) {
      assert.equal(poseAt(p)[key].rotateZ, 0, `${key}.rotateZ must be 0 outside range at p=${p}`);
    }

    const inside = sampleRange(range, 40);
    const tilts = inside.map((p) => Math.abs(poseAt(p)[key].rotateZ));
    const peak = Math.max(...tilts);
    assert.ok(peak >= 1 && peak <= 2, `${key} peak tilt must be in [1, 2], got ${peak}`);

    for (const p of grid) {
      assert.ok(Math.abs(poseAt(p)[key].rotateZ) <= 2, `${key}.rotateZ exceeds 2 deg at p=${p}`);
    }
  }
});

test("shadow grows wider, blurrier, fainter, and shifts away from KEY_LIGHT as z rises", () => {
  const poses = [
    poseAt(0.1).brief, // z = 0
    poseAt(0.17).offers[1], // z = 30
    poseAt(0.98).evidence, // z = 70
    poseAt(0.77).invoice, // z = 90
  ];

  for (let i = 0; i < poses.length; i++) {
    const sh = poses[i].shadow;
    assert.ok(sh.offsetX > 0, `offsetX must shift away from top-left KEY_LIGHT at index ${i}`);
    assert.ok(sh.offsetY > 0, `offsetY must shift away from top-left KEY_LIGHT at index ${i}`);
    if (i > 0) {
      const prev = poses[i - 1].shadow;
      assert.ok(sh.blur > prev.blur, `blur should increase from z=${poses[i - 1].z} to z=${poses[i].z}`);
      assert.ok(sh.spread > prev.spread, `spread should increase from z=${poses[i - 1].z} to z=${poses[i].z}`);
      assert.ok(sh.opacity < prev.opacity, `opacity should decrease from z=${poses[i - 1].z} to z=${poses[i].z}`);
      assert.ok(sh.offsetX > prev.offsetX, `offsetX should increase from z=${poses[i - 1].z} to z=${poses[i].z}`);
      assert.ok(sh.offsetY > prev.offsetY, `offsetY should increase from z=${poses[i - 1].z} to z=${poses[i].z}`);
    }
  }

  const evLow = poseAt(0.92).evidence;
  const evHigh = poseAt(0.98).evidence;
  assert.ok(evHigh.z > evLow.z);
  assert.ok(evHigh.shadow.blur > evLow.shadow.blur);
  assert.ok(evHigh.shadow.spread > evLow.shadow.spread);
  assert.ok(evHigh.shadow.opacity < evLow.shadow.opacity);
  assert.ok(evHigh.shadow.offsetX > evLow.shadow.offsetX);
  assert.ok(evHigh.shadow.offsetY > evLow.shadow.offsetY);
});

test("contact shadow is full on the desk and fades out when lifted or recessed", () => {
  const resting = poseAt(0.1).brief;
  const lifted = poseAt(0.77).invoice;
  const recessed = poseAt(0.43).contract;
  assert.equal(resting.z, 0);
  assert.equal(resting.shadow.contactOpacity, 1);
  assert.equal(lifted.z, 90);
  assert.equal(lifted.shadow.contactOpacity, 0);
  assert.equal(recessed.z, -110);
  assert.equal(recessed.shadow.contactOpacity, 0);
});

test("wax fragments tumble in 3D with downward gravity", () => {
  const f1 = poseAt(0.82).seal.fragments;
  const f2 = poseAt(0.845).seal.fragments;
  const f3 = poseAt(0.87).seal.fragments;

  assert.ok(f2.some((f) => f.x < 0) && f2.some((f) => f.x > 0), "fragments must disperse left and right");

  for (let i = 0; i < f1.length; i++) {
    const dy1 = f2[i].y - f1[i].y;
    const dy2 = f3[i].y - f2[i].y;
    assert.ok(dy2 > dy1, `fragment ${i} must accelerate downward under gravity: dy1=${dy1}, dy2=${dy2}`);
    assert.ok(f3[i].y > 0, `fragment ${i} must have net downward displacement near end of flight`);
    assert.ok(
      Math.abs(f2[i].rotateX) > 0 && Math.abs(f2[i].rotateY) > 0 && Math.abs(f2[i].rotateZ) > 0,
      `fragment ${i} must rotate on all 3 axes`,
    );
  }
});

test("wax seal and fragment shadows fall opposite top-left KEY_LIGHT", () => {
  const intact = poseAt(0.5).seal;
  assert.ok(intact.shadow.offsetX > 0 && intact.shadow.offsetY > 0 && intact.shadow.opacity > 0);

  const mid = poseAt(0.845).seal;
  for (const f of mid.fragments) {
    assert.ok(f.shadow.offsetX > 0 && f.shadow.offsetY > 0 && f.shadow.opacity > 0);
  }

  const broken = poseAt(0.9).seal;
  assert.equal(broken.shadow.opacity, 0);
  for (const f of broken.fragments) {
    assert.equal(f.shadow.opacity, 0);
  }
});

test("reverse scroll reassembles wax seal identically across .76-.90", () => {
  const points = [0.76, 0.77, 0.78, 0.79, 0.8, 0.81, 0.82, 0.84, 0.86, 0.88, 0.9];
  const recorded = points.map((p) => poseAt(p).seal);
  for (let i = points.length - 1; i >= 0; i--) {
    assert.deepEqual(poseAt(points[i]).seal, recorded[i]);
  }
});

const cardPoses = (s: ScenePose) => [
  s.brief,
  ...s.offers,
  s.contract,
  s.addendum,
  s.preview,
  s.invoice,
  s.evidence,
];

test("depth-of-field blur applies 1-3px only when z < -80", () => {
  const samples = Array.from({ length: 51 }, (_, i) => i * 0.02);
  const points = [...new Set([...samples, ...STEPS.map((s) => s.captionAt)])];

  for (const p of points) {
    for (const card of cardPoses(poseAt(p))) {
      if (card.z >= -80) {
        assert.equal(card.blur, 0, `expected zero DoF blur at z=${card.z} (p=${p})`);
      } else {
        assert.ok(card.blur >= 1 && card.blur <= 3, `expected 1 <= blur <= 3 at z=${card.z}, got ${card.blur}`);
      }
    }
  }

  const s43 = poseAt(0.43);
  assert.equal(s43.contract.z, -110);
  assert.ok(s43.contract.blur >= 1 && s43.contract.blur <= 3);
  assert.equal(s43.preview.z, 0);
  assert.equal(s43.preview.blur, 0);

  const s30 = poseAt(0.3);
  assert.equal(s30.preview.z, -220);
  assert.equal(s30.preview.blur, 3);
});

const MOBILE_VIEWPORT_WIDTH = 375;
const MOBILE_VIEWPORT_HEIGHT = 667;
const MOBILE_SCALE = 0.75;

/** Dua sudut atas slip, relatif terhadap sudut kiri atas badan amplop (cy negatif = menjulur di atasnya). */
function slipTopCorners(pick: number): ReadonlyArray<readonly [number, number]> {
  const box = CARD_BOXES.offers[0];
  const inset = (box.width - ENVELOPE.slip.width / WORLD_UNIT) / 2;
  const cy = box.height / 2 - slipTopY(pick) / WORLD_UNIT;
  return [[inset, cy], [box.width - inset, cy]];
}

function projectCornerX(cx: number, cy: number, box: CardBox, el: ElementPose, cam: CameraPose): number {
  const rad = Math.PI / 180;
  let x = (cx - box.width / 2) * el.scale;
  let y = (cy - box.height / 2) * el.scale;
  let z = 0;

  const cz = Math.cos(el.rotateZ * rad);
  const sz = Math.sin(el.rotateZ * rad);
  [x, y] = [x * cz - y * sz, x * sz + y * cz];

  const cyr = Math.cos(el.rotateY * rad);
  const syr = Math.sin(el.rotateY * rad);
  [x, z] = [x * cyr + z * syr, -x * syr + z * cyr];

  const cxr = Math.cos(el.rotateX * rad);
  const sxr = Math.sin(el.rotateX * rad);
  [y, z] = [y * cxr - z * sxr, y * sxr + z * cxr];

  x += el.x + box.left + box.width / 2 - SCENE_SIZE / 2 + cam.x;
  y += el.y + box.top + box.height / 2 - SCENE_SIZE / 2 + cam.y;
  z += el.z + cam.z;

  const camCy = Math.cos(cam.rotateY * rad);
  const camSy = Math.sin(cam.rotateY * rad);
  [x, z] = [x * camCy + z * camSy, -x * camSy + z * camCy];

  const camCx = Math.cos(cam.rotateX * rad);
  const camSx = Math.sin(cam.rotateX * rad);
  [y, z] = [y * camCx - z * camSx, y * camSx + z * camCx];

  const ox = (cam.perspectiveOriginX / 100 - 0.5) * SCENE_SIZE;
  const factor = SCENE_PERSPECTIVE / (SCENE_PERSPECTIVE - z);
  return MOBILE_VIEWPORT_WIDTH / 2 + MOBILE_SCALE * (ox + (x - ox) * factor);
}

test("mobile and reduced variants keep every visible card within 375px after 0.75 scale at every captionAt", () => {
  const checkpoints = [...STEPS.map((s) => s.captionAt), 1];
  for (const p of checkpoints) for (const variant of ["mobile", "reduced"] as const) {
    const pose = poseAt(p, variant);
    const cards: ReadonlyArray<readonly [string, CardBox, ElementPose]> = [
      ["brief", CARD_BOXES.brief, pose.brief],
      ["briefFolio", BRIEF_FOLIO_BOX, pose.brief],
      ["offers[0]", CARD_BOXES.offers[0], pose.offers[0]],
      ["offers[1]", CARD_BOXES.offers[1], pose.offers[1]],
      ["offers[2]", CARD_BOXES.offers[2], pose.offers[2]],
      ["contract", CARD_BOXES.contract, pose.contract],
      ["addendum", CARD_BOXES.addendum, pose.addendum],
      ["preview", CARD_BOXES.preview, pose.preview],
      ["invoice", CARD_BOXES.invoice, pose.invoice],
      ["evidence", CARD_BOXES.evidence, pose.evidence],
    ];

    for (const [i, offer] of pose.offers.entries()) {
      if (offer.opacity <= 0) continue;
      for (const [cx, cy] of slipTopCorners(1)) {
        const x = projectCornerX(cx, cy, CARD_BOXES.offers[i], offer, pose.camera);
        assert.ok(x >= 0 && x <= MOBILE_VIEWPORT_WIDTH, `offers[${i}] slip overflows 375px at p=${p}: ${x.toFixed(1)}`);
      }
    }

    for (const [name, box, el] of cards) {
      if (el.opacity <= 0) continue;
      const centerX = box.left + box.width / 2 + el.x - SCENE_SIZE / 2;
      const halfW = (box.width * el.scale) / 2;
      const flatLeft = MOBILE_VIEWPORT_WIDTH / 2 + MOBILE_SCALE * (centerX - halfW);
      const flatRight = MOBILE_VIEWPORT_WIDTH / 2 + MOBILE_SCALE * (centerX + halfW);
      assert.ok(
        flatLeft >= 0 && flatRight <= MOBILE_VIEWPORT_WIDTH,
        `2D ${name} overflows 375px at p=${p}: [${flatLeft.toFixed(1)}, ${flatRight.toFixed(1)}]`,
      );

      const projected = [
        [0, 0],
        [box.width, 0],
        [0, box.height],
        [box.width, box.height],
      ].map(([cx, cy]) => projectCornerX(cx, cy, box, el, pose.camera));
      const minX = Math.min(...projected);
      const maxX = Math.max(...projected);
      assert.ok(
        minX >= 0 && maxX <= MOBILE_VIEWPORT_WIDTH,
        `3D ${name} overflows 375px at p=${p}: [${minX.toFixed(1)}, ${maxX.toFixed(1)}]`,
      );

      // Lembar A4 (Kontrak, Addendum), folio Brief, dan struk Pembayaran tinggi: tepi atas/bawahnya juga harus muat di layar 375×667.
      if (["contract", "addendum", "briefFolio", "invoice"].includes(name)) {
        const ys = [
          [0, 0],
          [box.width, 0],
          [0, box.height],
          [box.width, box.height],
        ].map(([cx, cy]) => MOBILE_VIEWPORT_HEIGHT / 2 + projectCornerCssY(cx, cy, box, el, pose.camera));
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);
        assert.ok(
          minY >= 0 && maxY <= MOBILE_VIEWPORT_HEIGHT,
          `3D ${name} overflows 667px height at p=${p} (${variant}): [${minY.toFixed(1)}, ${maxY.toFixed(1)}]`,
        );
      }
    }
  }
});

test("desktop Preview never covers the Addendum text from approval onward", () => {
  const corners = (p: number, box: CardBox, el: ElementPose) =>
    [
      [0, 0],
      [box.width, 0],
      [0, box.height],
      [box.width, box.height],
    ].map(([cx, cy]) => projectCornerX(cx, cy, box, el, poseAt(p).camera));
  for (const p of [0.63, 0.64, 0.72, 0.77, 0.9, 1]) {
    const s = poseAt(p);
    if (s.addendum.opacity <= 0) continue; // sudah masuk map Paket Bukti
    const addendumRight = Math.max(...corners(p, CARD_BOXES.addendum, s.addendum));
    const previewLeft = Math.min(...corners(p, CARD_BOXES.preview, s.preview));
    assert.ok(addendumRight <= previewLeft, `Preview covers Addendum at p=${p}: ${addendumRight.toFixed(1)} > ${previewLeft.toFixed(1)}`);
    // Selama tahap Addendum ia tetap di dalam bingkai; sesudahnya kamera boleh berpindah ke struk.
    if (p > 0.64) continue;
    const addendumLeft = Math.min(...corners(p, CARD_BOXES.addendum, s.addendum));
    assert.ok(375 / 2 - addendumLeft <= 0.75 * 440, `Addendum leaves the desktop stage at p=${p}`);
  }
});

test("mobile tightens side cards while desktop stays unchanged", () => {
  const d08 = poseAt(0.08, "desktop");
  const m08 = poseAt(0.08, "mobile");
  assert.equal(d08.offers[0].x, 0);
  assert.equal(d08.offers[2].x, 0);
  assert.ok(m08.offers[0].x > 0);
  assert.ok(m08.offers[2].x < 0);

  const d43 = poseAt(0.43, "desktop");
  const m43 = poseAt(0.43, "mobile");
  assert.equal(d43.contract.x, -190);
  assert.ok(m43.contract.x > -190);

  const d64 = poseAt(0.64, "desktop");
  const m64 = poseAt(0.64, "mobile");
  assert.ok(d64.addendum.z < 0);
  assert.ok(m64.addendum.x > d64.addendum.x);
  assert.ok(m64.addendum.z > 0);

  const d77 = poseAt(0.77, "desktop");
  const m77 = poseAt(0.77, "mobile");
  assert.equal(d77.invoice.x, 0);
  assert.ok(m77.invoice.x < 0);
});

const SAMPLES = Array.from({ length: 401 }, (_, idx) => idx / 400);

function elementsOf(s: ScenePose): ReadonlyArray<readonly [string, ElementPose]> {
  return [
    ["brief", s.brief],
    ...s.offers.map((o, i) => [`offers[${i}]`, o] as const),
    ["contract", s.contract],
    ["contractStamp", s.contractStamp],
    ["contractSignature.pen", s.contractSignature.pen],
    ["contractStamper", s.contractStamper],
    ["addendum", s.addendum],
    ["preview", s.preview],
    ["openPill", s.openPill],
    ["pin", s.pin],
    ["aiChip", s.aiChip],
    ["confirmedChip", s.confirmedChip],
    ["invoice", s.invoice],
    ["invoicePhone.pose", s.invoicePhone.pose],
    ["invoiceStamp", s.invoiceStamp],
    ["invoiceStamper", s.invoiceStamper],
    ["evidence", s.evidence],
  ];
}

test("reduced variant has no seal fragments and no blur anywhere", () => {
  for (const p of SAMPLES) {
    const s = poseAt(p, "reduced");
    for (const f of s.seal.fragments) assert.equal(f.opacity, 0, `fragment visible at p=${p}`);
    for (const [name, e] of elementsOf(s)) assert.equal(e.blur, 0, `${name} blurred at p=${p}`);
    assert.equal(s.watermark.blur, 0, `watermark blurred at p=${p}`);
  }
});

const transformOf = (e: ElementPose) => [e.x, e.y, e.z, e.rotateX, e.rotateY, e.rotateZ, e.scale];

test("reduced variant only shows each step's final position, with no in-between translation or rotation", () => {
  const settled = STEPS.map((s) => poseAt(s.captionAt, "reduced"));
  for (const p of SAMPLES) {
    const i = stepAt(p);
    const allowed = [settled[i], settled[i + 1] ?? settled[i]];
    const s = poseAt(p, "reduced");
    assert.ok(
      allowed.some((a) => JSON.stringify(a.camera) === JSON.stringify(s.camera)),
      `camera moves at p=${p}`,
    );
    elementsOf(s).forEach(([name, e], k) => {
      const ok = allowed.some((a) => JSON.stringify(transformOf(elementsOf(a)[k][1])) === JSON.stringify(transformOf(e)));
      assert.ok(ok, `${name} is between positions at p=${p}`);
    });
  }

  // Tiap tahap langsung tampil di posisi akhirnya: Kontrak sudah berstempel Terkunci, Tagihan sudah Lunas.
  const contractStep = settled[STEPS.findIndex((s) => s.caption.startsWith("Kontrak"))];
  assert.equal(contractStep.contractStamp.opacity, 1);
  assert.equal(contractStep.contractStamp.scale, 1);
  const paidStep = settled[STEPS.findIndex((s) => s.caption.startsWith("Tagihan lunas"))];
  assert.equal(paidStep.invoice.rotateY, 0);
  assert.equal(paidStep.invoiceStamp.opacity, 1);
});

test("reduced variant crossfades opacity between steps and holds still inside a step", () => {
  for (let i = 1; i < STEPS.length; i++) {
    const b = STEPS[i].captionAt;
    const mid = (b + (STEPS[i + 1]?.captionAt ?? 1)) / 2;
    assert.deepEqual(poseAt(mid, "reduced"), poseAt(b, "reduced"), `step ${i + 1} moves while held`);

    let prev = poseAt(b - 0.04, "reduced");
    for (let p = b - 0.04 + 0.0005; p <= b + 1e-9; p += 0.0005) {
      const s = poseAt(p, "reduced");
      elementsOf(s).forEach(([name, e], k) => {
        const jump = Math.abs(e.opacity - elementsOf(prev)[k][1].opacity);
        assert.ok(jump <= 0.2, `${name} cuts by ${jump.toFixed(2)} at p=${p.toFixed(4)} instead of crossfading`);
      });
      prev = s;
    }
  }
});

test("reduced first step shows only the Brief, with no Penawaran ghosting in", () => {
  const s = poseAt(0.04, "reduced");
  assert.equal(s.brief.opacity, 1);
  for (const o of s.offers) assert.equal(o.opacity, 0);
});

test("Pembayaran card flips 180→0 over .64–.72 with shading that follows the key light", () => {
  assert.equal(poseAt(0.64).invoice.rotateY, 180);
  assert.equal(poseAt(0.72).invoice.rotateY, 0);
  // Ujung flip: sisi yang menghadap lurus ke depan tanpa bayangan tambahan, agar QR terbaca.
  assert.equal(poseAt(0.64).invoice.backShade, 0);
  assert.equal(poseAt(0.72).invoice.frontShade, 0);
  assert.equal(poseAt(0.9).invoice.frontShade, 0);

  // Tiap sisi diberi shading sendiri, karena kamera ikut memutar kartu dan menggeser kapan sisi berganti.
  // Paruh pertama: sisi belakang menghadap kiri, ke arah cahaya → lebih terang (shade < 0).
  // Paruh kedua: sisi depan menghadap kanan, menjauhi cahaya → lebih gelap (shade > 0).
  const firstHalf = poseAt(0.66).invoice;
  // .69, bukan .70: overshoot (#35) sudah melewati 0° di .70 sehingga sisi depan sesaat menghadap cahaya.
  const secondHalf = poseAt(0.69).invoice;
  assert.ok(secondHalf.rotateY > 0);
  assert.ok(firstHalf.rotateY > 90, `back face must face viewer early in the flip, got ${firstHalf.rotateY}`);
  assert.ok(firstHalf.backShade < 0, `back face toward light must brighten, got ${firstHalf.backShade}`);
  assert.ok(secondHalf.rotateY < 90);
  assert.ok(secondHalf.frontShade > 0, `front face away from light must darken, got ${secondHalf.frontShade}`);
});

test("elementToThree and boxSizeToThree convert CSS px/deg/y-down to three.js world units, radians, and y-up", () => {
  const [w, h] = boxSizeToThree(CARD_BOXES.brief);
  assert.ok(Math.abs(w - 2.1) < 1e-9);
  assert.ok(Math.abs(h - 1.68) < 1e-9);

  // Brief box: left=45, top=-26, width=210, height=168 -> CSS center relative to 300x300 is (0, -92).
  // In three.js Y-up with WORLD_UNIT=0.01, position at p=0 is (0, +0.92, 0).
  const brief0 = elementToThree(poseAt(0).brief, CARD_BOXES.brief);
  assert.equal(brief0.position[0], 0);
  assert.ok(Math.abs(brief0.position[1] - 0.92) < 1e-9);
  assert.equal(brief0.position[2], 0);
  assert.equal(brief0.opacity, 1);

  // Positive CSS y moves down -> negative three.js y; degrees -> radians with X/Z negated for right-handed Y-up.
  const custom = elementToThree({
    x: 50,
    y: 40,
    z: -100,
    rotateX: 18,
    rotateY: 90,
    rotateZ: -12,
    scale: 0.9,
    opacity: 0.75,
    blur: 0,
    shadow: poseAt(0).brief.shadow,
  });
  assert.ok(Math.abs(custom.position[0] - 50 * WORLD_UNIT) < 1e-9);
  assert.ok(Math.abs(custom.position[1] - -40 * WORLD_UNIT) < 1e-9);
  assert.ok(Math.abs(custom.position[2] - -100 * WORLD_UNIT) < 1e-9);
  assert.ok(Math.abs(custom.rotation[0] - (-18 * Math.PI) / 180) < 1e-9);
  assert.ok(Math.abs(custom.rotation[1] - (90 * Math.PI) / 180) < 1e-9);
  assert.ok(Math.abs(custom.rotation[2] - (12 * Math.PI) / 180) < 1e-9);
  assert.equal(custom.scale, 0.9);
  assert.equal(custom.opacity, 0.75);

  for (const step of STEPS) {
    const t = elementToThree(poseAt(step.captionAt).brief, CARD_BOXES.brief);
    for (const v of [...t.position, ...t.rotation, t.scale, t.opacity]) {
      assert.ok(Number.isFinite(v), `non-finite value at p=${step.captionAt}`);
    }
  }
});

function projectCornerThree(
  cx: number,
  cy: number,
  box: CardBox,
  el: ElementPose,
  cam: CameraPose,
): readonly [number, number] {
  const pose = elementToThree(el, box);
  const c = cameraToThree(cam);
  let x = (cx - box.width / 2) * WORLD_UNIT * pose.scale;
  let y = -(cy - box.height / 2) * WORLD_UNIT * pose.scale;
  let z = 0;

  // Euler "XYZ": R_x * R_y * R_z (intrinsic XYZ = Z then Y then X)
  const [rx, ry, rz] = pose.rotation;
  [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
  [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
  [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];

  x += pose.position[0] - c.position[0];
  y += pose.position[1] - c.position[1];
  z += pose.position[2] - c.position[2];

  // Inverse of camera Euler "YXZ" (R_y(cy) * R_x(cx)) is R_x(-cx) * R_y(-cy)
  const [crx, cry] = c.rotation;
  [x, z] = [x * Math.cos(-cry) + z * Math.sin(-cry), -x * Math.sin(-cry) + z * Math.cos(-cry)];
  [y, z] = [y * Math.cos(-crx) - z * Math.sin(-crx), y * Math.sin(-crx) + z * Math.cos(-crx)];

  const d = SCENE_PERSPECTIVE * WORLD_UNIT;
  const ox = (c.perspectiveOriginX / 100 - 0.5) * SCENE_SIZE * WORLD_UNIT;
  const oyDown = (c.perspectiveOriginY / 100 - 0.5) * SCENE_SIZE * WORLD_UNIT;
  const screenWorldX = ox + (x * d) / -z;
  const screenWorldYDown = oyDown + (-y * d) / -z;
  return [
    MOBILE_VIEWPORT_WIDTH / 2 + MOBILE_SCALE * (screenWorldX / WORLD_UNIT),
    MOBILE_SCALE * (screenWorldYDown / WORLD_UNIT),
  ];
}

function projectCornerCssY(cx: number, cy: number, box: CardBox, el: ElementPose, cam: CameraPose): number {
  const rad = Math.PI / 180;
  let x = (cx - box.width / 2) * el.scale;
  let y = (cy - box.height / 2) * el.scale;
  let z = 0;

  [x, y] = [x * Math.cos(el.rotateZ * rad) - y * Math.sin(el.rotateZ * rad), x * Math.sin(el.rotateZ * rad) + y * Math.cos(el.rotateZ * rad)];
  [x, z] = [x * Math.cos(el.rotateY * rad) + z * Math.sin(el.rotateY * rad), -x * Math.sin(el.rotateY * rad) + z * Math.cos(el.rotateY * rad)];
  [y, z] = [y * Math.cos(el.rotateX * rad) - z * Math.sin(el.rotateX * rad), y * Math.sin(el.rotateX * rad) + z * Math.cos(el.rotateX * rad)];

  x += el.x + box.left + box.width / 2 - SCENE_SIZE / 2 + cam.x;
  y += el.y + box.top + box.height / 2 - SCENE_SIZE / 2 + cam.y;
  z += el.z + cam.z;

  [x, z] = [x * Math.cos(cam.rotateY * rad) + z * Math.sin(cam.rotateY * rad), -x * Math.sin(cam.rotateY * rad) + z * Math.cos(cam.rotateY * rad)];
  [y, z] = [y * Math.cos(cam.rotateX * rad) - z * Math.sin(cam.rotateX * rad), y * Math.sin(cam.rotateX * rad) + z * Math.cos(cam.rotateX * rad)];

  const oy = (cam.perspectiveOriginY / 100 - 0.5) * SCENE_SIZE;
  return MOBILE_SCALE * (oy + ((y - oy) * SCENE_PERSPECTIVE) / (SCENE_PERSPECTIVE - z));
}

test("cameraToThree and stageFovForViewport match CSS camera projection and viewport scale", () => {
  const c0 = cameraToThree(poseAt(0, "mobile").camera);
  const c1 = cameraToThree(poseAt(1, "mobile").camera);

  assert.equal(c0.order, "YXZ");
  assert.ok(Math.abs(c0.rotation[0] - (18 * Math.PI) / 180) < 1e-9);
  assert.ok(Math.abs(c0.rotation[1] - (26 * Math.PI) / 180) < 1e-9);
  assert.equal(c0.rotation[2], 0);

  // Camera dolly z increases in CSS (closer to viewer -> smaller camera-to-origin distance in three.js).
  assert.ok(Math.hypot(...c1.position) < Math.hypot(...c0.position));
  // CSS camera.y = -40 shifts the world up on screen, so the three.js camera moves down by 0.4 world units.
  const baseCam = poseAt(0.9, "mobile").camera;
  const liftedCam = { ...baseCam, y: -40 };
  assert.ok(Math.abs(cameraToThree(liftedCam).position[1] - cameraToThree(baseCam).position[1] - -0.4) < 1e-9);

  // Projection of Brief corners via cameraToThree matches CSS projection on both X and Y across steps.
  for (const step of STEPS) {
    const s = poseAt(step.captionAt, "mobile");
    for (const [cx, cy] of [
      [0, 0],
      [CARD_BOXES.brief.width, 0],
      [0, CARD_BOXES.brief.height],
      [CARD_BOXES.brief.width, CARD_BOXES.brief.height],
    ]) {
      const cssX = projectCornerX(cx, cy, CARD_BOXES.brief, s.brief, s.camera);
      const cssY = projectCornerCssY(cx, cy, CARD_BOXES.brief, s.brief, s.camera);
      const [threeX, threeY] = projectCornerThree(cx, cy, CARD_BOXES.brief, s.brief, s.camera);
      assert.ok(Math.abs(cssX - threeX) < 1e-6, `X projection mismatch at p=${step.captionAt}: ${cssX} vs ${threeX}`);
      assert.ok(Math.abs(cssY - threeY) < 1e-6, `Y projection mismatch at p=${step.captionAt}: ${cssY} vs ${threeY}`);
    }
  }

  assert.ok(Math.abs(stageScaleForViewport(375, 667) - 0.75) < 1e-9);
  assert.ok(Math.abs(stageScaleForViewport(1440, 900) - 1.35) < 1e-9);
  const fovDesktop = stageFovForViewport(1440, 900);
  const fovMobile = stageFovForViewport(375, 667);
  assert.ok(fovDesktop > 25 && fovDesktop < 45, `unexpected desktop fov=${fovDesktop}`);
  assert.ok(fovMobile > 35 && fovMobile < 55, `unexpected mobile fov=${fovMobile}`);
});

test("KEY_LIGHT_THREE and keyLightPosition point from top-left-front with Y flipped from KEY_LIGHT", () => {
  assert.equal(KEY_LIGHT_THREE[0], KEY_LIGHT.x);
  assert.equal(KEY_LIGHT_THREE[1], -KEY_LIGHT.y);
  assert.equal(KEY_LIGHT_THREE[2], KEY_LIGHT.z);
  assert.ok(KEY_LIGHT_THREE[0] < 0);
  assert.ok(KEY_LIGHT_THREE[1] > 0);
  assert.ok(KEY_LIGHT_THREE[2] > 0);
  assert.ok(Math.abs(Math.hypot(...KEY_LIGHT_THREE) - 1) < 1e-9);

  const pos = keyLightPosition(12);
  assert.ok(Math.abs(Math.hypot(...pos) - 12) < 1e-9);
  assert.ok(Math.abs(pos[0] / 12 - KEY_LIGHT.x) < 1e-9);
  assert.ok(Math.abs(pos[1] / 12 - -KEY_LIGHT.y) < 1e-9);
  assert.ok(Math.abs(pos[2] / 12 - KEY_LIGHT.z) < 1e-9);
});

test("Three.js projection matches CSS and keeps stage 2-3 offers and contract within 375px", () => {
  const checkpoints = [0.08, 0.13, 0.17, 0.22, 0.26, 0.29, 0.3, 0.36];
  const targets: ReadonlyArray<readonly [string, CardBox, (s: ScenePose) => ElementPose]> = [
    ["offers[0]", CARD_BOXES.offers[0], (s) => s.offers[0]],
    ["offers[1]", CARD_BOXES.offers[1], (s) => s.offers[1]],
    ["offers[2]", CARD_BOXES.offers[2], (s) => s.offers[2]],
    ["contract", CARD_BOXES.contract, (s) => s.contract],
  ];

  for (const p of checkpoints) {
    for (const variant of ["mobile", "reduced"] as const) {
      const s = poseAt(p, variant);
      for (const [name, box, select] of targets) {
        const el = select(s);
        if (el.opacity <= 0) continue;
        for (const [cx, cy] of [
          [0, 0],
          [box.width, 0],
          [0, box.height],
          [box.width, box.height],
        ]) {
          const cssX = projectCornerX(cx, cy, box, el, s.camera);
          const cssY = projectCornerCssY(cx, cy, box, el, s.camera);
          const [threeX, threeY] = projectCornerThree(cx, cy, box, el, s.camera);
          assert.ok(Math.abs(cssX - threeX) < 1e-6, `${variant} ${name} X mismatch at p=${p}: ${cssX} vs ${threeX}`);
          assert.ok(Math.abs(cssY - threeY) < 1e-6, `${variant} ${name} Y mismatch at p=${p}: ${cssY} vs ${threeY}`);
          assert.ok(
            threeX >= 0 && threeX <= MOBILE_VIEWPORT_WIDTH,
            `${variant} ${name} overflows 375px in Three.js at p=${p}: x=${threeX.toFixed(1)}`,
          );
        }
      }
    }
  }
});

test("elementToThree maps contractStamp landing and contract impact dip/rebound", () => {
  const contactAt = stamperContactAt(RANGES.contract.stamper);
  const before = elementToThree(poseAt(RANGES.contract.stamper[0]).contractStamp);
  const atContact = elementToThree(poseAt(contactAt).contractStamp);
  const after = elementToThree(poseAt(RANGES.contract.stamper[1]).contractStamp);

  assert.equal(before.opacity, 0);
  assert.equal(before.scale, 1);
  assert.equal(atContact.opacity, 0);
  assert.equal(atContact.scale, 1);
  assert.equal(after.opacity, 1);
  assert.equal(after.scale, 1);
  assert.ok(Math.abs(after.rotation[2] - (6 * Math.PI) / 180) < 1e-9);

  const stamperHit = elementToThree(poseAt(contactAt).contractStamper);
  const stamperEnd = elementToThree(poseAt(RANGES.contract.stamper[1]).contractStamper);
  assert.equal(stamperHit.position[2], 0);
  assert.equal(stamperHit.opacity, 1);
  assert.equal(stamperEnd.opacity, 0);

  const restY = elementToThree(poseAt(contactAt - 0.005).contract, CARD_BOXES.contract).position[1];
  const hitY = elementToThree(poseAt(contactAt).contract, CARD_BOXES.contract).position[1];
  assert.ok(hitY < restY, `contract must dip downward in Y-up at impact: hitY=${hitY}, restY=${restY}`);

  const reboundYs = Array.from({ length: 15 }, (_, i) =>
    elementToThree(poseAt(contactAt + (i + 1) * 0.001).contract, CARD_BOXES.contract).position[1],
  );
  assert.ok(Math.max(...reboundYs) > restY, "contract must rebound upward past rest");
});

test("picked slip never rises over the Brief on screen while both are readable", () => {
  for (const variant of VARIANTS) {
    for (let p = 0.13; p <= 0.24; p += 0.002) {
      const s = poseAt(p, variant);
      const offer = s.offers[1];
      if (offer.opacity * s.brief.opacity <= 0.05) continue;
      const brief = CARD_BOXES.brief;
      const [left, right] = [0, brief.width].map((cx) => ({
        x: projectCornerX(cx, brief.height, brief, s.brief, s.camera),
        y: projectCornerCssY(cx, brief.height, brief, s.brief, s.camera),
      }));
      for (const [cx, cy] of slipTopCorners(offer.ringOpacity)) {
        const box = CARD_BOXES.offers[1];
        const x = projectCornerX(cx, cy, box, offer, s.camera);
        const briefY = left.y + ((right.y - left.y) * (x - left.x)) / (right.x - left.x);
        const slipY = projectCornerCssY(cx, cy, box, offer, s.camera);
        assert.ok(slipY >= briefY, `${variant} slip covers Brief by ${(briefY - slipY).toFixed(1)}px at p=${p.toFixed(3)}`);
      }
    }
  }
});

test("Kontrak signatures draw progressively and finish before Terkunci stamp", () => {
  for (const variant of ["desktop", "mobile"] as const) {
    assert.equal(poseAt(0, variant).contractSignature.freelancer, 0);
    assert.equal(poseAt(0, variant).contractSignature.client, 0);
    assert.equal(poseAt(RANGES.contract.in[0], variant).contractSignature.freelancer, 0);
    assert.equal(poseAt(RANGES.contract.in[0], variant).contractSignature.client, 0);

    let prevF = 0;
    let prevC = 0;
    for (let i = 0; i <= 200; i++) {
      const p = i / 200;
      const sig = poseAt(p, variant).contractSignature;
      assert.ok(sig.freelancer >= prevF, `${variant} freelancer regressed at p=${p}`);
      assert.ok(sig.client >= prevC, `${variant} client regressed at p=${p}`);
      prevF = sig.freelancer;
      prevC = sig.client;
    }

    for (const p of [0.2495, RANGES.contract.stamp[0], 0.3, 1]) {
      const sig = poseAt(p, variant).contractSignature;
      assert.equal(sig.freelancer, 1, `${variant} freelancer not 1 at p=${p}`);
      assert.equal(sig.client, 1, `${variant} client not 1 at p=${p}`);
    }
  }
});

test("ink stays hidden before rubber stamper touches paper and never scales down from oversized", () => {
  const cases = [
    { range: RANGES.contract.stamper, stampKey: "contractStamp" },
    { range: RANGES.invoice.stamper, stampKey: "invoiceStamp" },
  ] as const;

  for (const variant of ["desktop", "mobile"] as const) {
    for (const { range, stampKey } of cases) {
      const contactAt = stamperContactAt(range);
      const liftAt = range[0] + (range[1] - range[0]) * 0.56;

      for (const p of SAMPLES) {
        const stamp = poseAt(p, variant)[stampKey];
        assert.equal(stamp.scale, 1, `${variant} ${stampKey} must keep scale=1 at p=${p}`);
        if (p < contactAt) {
          assert.equal(stamp.opacity, 0, `${variant} ${stampKey} visible before contact at p=${p}`);
        }
        if (p >= liftAt) {
          assert.equal(stamp.opacity, 1, `${variant} ${stampKey} incomplete at lift p=${p}`);
        }
      }
      assert.equal(poseAt(contactAt - 0.0005, variant)[stampKey].opacity, 0);
      assert.equal(poseAt(contactAt, variant)[stampKey].opacity, 0);
    }
  }
});

test("Kontrak signature pen writes Freelancer then Klien, lifts on hop, disappears before stamp, and fits 375px", () => {
  for (const p of [0, RANGES.contract.in[0], RANGES.contract.stamp[0], 0.3, 1]) {
    assert.equal(poseAt(p).contractSignature.pen.opacity, 0, `pen must be hidden at p=${p}`);
  }

  const writingFreelancer = poseAt(0.217).contractSignature.pen;
  const hopping = poseAt(0.2275).contractSignature.pen;
  const writingClient = poseAt(0.237).contractSignature.pen;

  assert.ok(writingFreelancer.opacity > 0.9, `pen visible while writing Freelancer: ${writingFreelancer.opacity}`);
  assert.ok(writingFreelancer.x < 0, `Freelancer signature is on left column: ${writingFreelancer.x}`);
  assert.ok(hopping.z > 0, `pen lifts during hop: z=${hopping.z}`);
  assert.ok(writingClient.opacity > 0.9, `pen visible while writing Klien: ${writingClient.opacity}`);
  assert.ok(writingClient.x > 0, `Klien signature is on right column: ${writingClient.x}`);

  for (const p of [0.208, 0.217, 0.2275, 0.237, 0.246]) {
    const s = poseAt(p, "mobile");
    const pen = s.contractSignature.pen;
    const tipX = projectCornerX(
      CARD_BOXES.contract.width / 2 + pen.x,
      CARD_BOXES.contract.height / 2 + pen.y,
      CARD_BOXES.contract,
      s.contract,
      s.camera,
    );
    assert.ok(tipX >= 0 && tipX <= MOBILE_VIEWPORT_WIDTH, `mobile pen tip overflows 375px at p=${p}: ${tipX}`);
  }
});

test("reverse scroll erases Kontrak signatures identically to forward scroll", () => {
  const points = [0.18, 0.2, 0.208, 0.215, 0.226, 0.2275, 0.232, 0.246, 0.25, 0.28];
  const recorded = points.map((p) => poseAt(p).contractSignature);
  for (let i = points.length - 1; i >= 0; i--) {
    assert.deepEqual(poseAt(points[i]).contractSignature, recorded[i]);
  }
});

test("reduced variant shows full Kontrak signatures without pen", () => {
  for (const p of SAMPLES) {
    const sig = poseAt(p, "reduced").contractSignature;
    assert.equal(sig.freelancer, 1, `reduced freelancer must be 1 at p=${p}`);
    assert.equal(sig.client, 1, `reduced client must be 1 at p=${p}`);
    assert.equal(sig.pen.opacity, 0, `reduced pen must be hidden at p=${p}`);
  }
});

test("idleOffsetAt clamps camera offsets to +-2 deg, breathes periodically, and is zero for mobile, reduced, or coarse pointer", () => {
  const topLeft = idleOffsetAt({ x: -1, y: -1 }, 0, "desktop", true);
  assert.equal(topLeft.cameraRotateX, -2);
  assert.equal(topLeft.cameraRotateY, 2);
  assert.equal(topLeft.activeCardY, 0);

  const clamped = idleOffsetAt({ x: 3.5, y: -4.2 }, 1, "desktop", true);
  assert.equal(clamped.cameraRotateX, -2);
  assert.equal(clamped.cameraRotateY, -2);
  assert.ok(Math.abs(clamped.activeCardY - 3) < 1e-9, `expected +3px peak at quarter period, got ${clamped.activeCardY}`);

  const halfPeriod = idleOffsetAt({ x: 0, y: 0 }, 2, "desktop", true);
  assert.ok(Math.abs(halfPeriod.activeCardY) < 1e-9);

  const threeQuarter = idleOffsetAt({ x: 0, y: 0 }, 3, "desktop", true);
  assert.ok(Math.abs(threeQuarter.activeCardY - -3) < 1e-9);

  const fullPeriod = idleOffsetAt({ x: 0, y: 0 }, 4, "desktop", true);
  assert.ok(Math.abs(fullPeriod.activeCardY) < 1e-9);

  const nonFinite = idleOffsetAt({ x: Number.NaN, y: Number.POSITIVE_INFINITY }, Number.NaN, "desktop", true);
  assert.deepEqual(nonFinite, ZERO_IDLE_OFFSET);

  for (const variant of ["mobile", "reduced"] as const) {
    assert.deepEqual(idleOffsetAt({ x: 1, y: -1 }, 1, variant, true), ZERO_IDLE_OFFSET);
  }
  assert.deepEqual(idleOffsetAt({ x: 1, y: -1 }, 1, "desktop", false), ZERO_IDLE_OFFSET);
});

test("applyCameraIdleOffset and keyLightPosition compose offsets without mutating poseAt", () => {
  const before = poseAt(0.49, "desktop");
  const baseCam = before.camera;
  assert.equal(applyCameraIdleOffset(baseCam, ZERO_IDLE_OFFSET), baseCam);

  const offset = idleOffsetAt({ x: 1, y: -1 }, 1, "desktop", true);
  const shiftedCam = applyCameraIdleOffset(baseCam, offset);
  assert.equal(shiftedCam.rotateX, baseCam.rotateX - 2);
  assert.equal(shiftedCam.rotateY, baseCam.rotateY - 2);
  assert.equal(shiftedCam.x, baseCam.x);
  assert.equal(shiftedCam.y, baseCam.y);
  assert.equal(shiftedCam.z, baseCam.z);

  const threeCam = cameraToThree(shiftedCam);
  for (const v of [...threeCam.position, ...threeCam.rotation]) {
    assert.ok(Number.isFinite(v));
  }

  const baseLight = keyLightPosition(10);
  assert.deepEqual(keyLightPosition(10, ZERO_IDLE_OFFSET), baseLight);
  const shiftedLight = keyLightPosition(10, offset);
  assert.ok(Math.abs(Math.hypot(...shiftedLight) - 10) < 1e-9, "light distance remains constant");
  assert.ok(shiftedLight[0] > baseLight[0], "light X shifts with pointer X");
  assert.ok(shiftedLight[1] > baseLight[1], "light Y shifts up when pointer Y is up");

  assert.deepEqual(poseAt(0.49, "desktop"), before);
});

test("activeCardAt selects the active story card via RANGES and isIdleActive gates desktop fine-pointer visible in-view", () => {
  assert.equal(activeCardAt(0), "brief");
  assert.equal(activeCardAt(0.08), "offerPicked");
  assert.equal(activeCardAt(0.17), "offerPicked");
  assert.equal(activeCardAt(0.25), "contract");
  assert.equal(activeCardAt(0.3), "preview");
  assert.equal(activeCardAt(0.38), "preview");
  assert.equal(activeCardAt(0.49), "preview");
  assert.equal(activeCardAt(0.54), "addendum");
  assert.equal(activeCardAt(0.64), "invoice");
  assert.equal(activeCardAt(0.77), "invoice");
  assert.equal(activeCardAt(0.8), "preview");
  assert.equal(activeCardAt(0.9), "preview");
  assert.equal(activeCardAt(1), "evidence");

  assert.equal(isIdleActive({ variant: "desktop", finePointer: true, inView: true, pageVisible: true }), true);
  assert.equal(isIdleActive({ variant: "mobile", finePointer: true, inView: true, pageVisible: true }), false);
  assert.equal(isIdleActive({ variant: "reduced", finePointer: true, inView: true, pageVisible: true }), false);
  assert.equal(isIdleActive({ variant: "desktop", finePointer: false, inView: true, pageVisible: true }), false);
  assert.equal(isIdleActive({ variant: "desktop", finePointer: true, inView: false, pageVisible: true }), false);
  assert.equal(isIdleActive({ variant: "desktop", finePointer: true, inView: true, pageVisible: false }), false);
});

test("desktop camera holds each stage's shot from restAt until the next stage, and moves only during the stage", () => {
  STEPS.forEach((step, i) => {
    const shot = DESKTOP_SHOTS[i];
    const next = STEPS[i + 1]?.captionAt ?? 1.0001;
    for (const p of [step.restAt, (step.restAt + next) / 2]) {
      if (p > 1) continue;
      const cam = poseAt(p, "desktop").camera;
      assert.deepEqual(
        [cam.x, cam.y, cam.z, cam.rotateX, cam.rotateY],
        [-shot.fx + 0, -shot.fy + 0, shot.z, shot.rotateX, shot.rotateY],
        `stage ${i + 1} camera is not on its shot at p=${p}`,
      );
    }
    if (i > 0 && step.restAt > step.captionAt) {
      const mid = poseAt((step.captionAt + step.restAt) / 2, "desktop").camera;
      const prev = DESKTOP_SHOTS[i - 1];
      assert.ok(mid.z !== prev.z || mid.x !== -prev.fx || mid.y !== -prev.fy, `stage ${i + 1} camera does not move`);
    }
  });
});

test("Kontrak, Addendum, and Pembayaran disappear into the Paket Bukti folder by the end", () => {
  const end = poseAt(1, "desktop");
  assert.equal(end.contract.opacity, 0);
  assert.equal(end.addendum.opacity, 0);
  assert.equal(end.invoice.opacity, 0);
  assert.equal(end.evidence.opacity, 1);
  const before = poseAt(0.9, "desktop");
  assert.ok(before.contract.opacity > 0 && before.invoice.opacity > 0);
});

test("finale: documents orbit the evidence folder at different depths, then tuck in one after another along an arc", () => {
  const bundleZ = poseAt(GATHER.bundle.tuck[0]).contract.z;
  const invoiceZ = poseAt(GATHER.invoice.tuck[0]).invoice.z;
  assert.ok(bundleZ < invoiceZ, `orbit layers: bundle z ${bundleZ} should sit behind invoice z ${invoiceZ}`);

  // Bergiliran: saat bundel sudah separuh jalan, struk belum mulai menukik.
  assert.ok(GATHER.invoice.tuck[0] > GATHER.bundle.tuck[0], "invoice tucks after the contract bundle");
  assert.ok(GATHER.invoice.tuck[1] > GATHER.bundle.tuck[1]);

  // Busur: di tengah lintasan dokumen lebih tinggi daripada kedua ujungnya.
  for (const [key, { tuck }] of [["contract", GATHER.bundle], ["invoice", GATHER.invoice]] as const) {
    const [a, b] = tuck;
    const start = poseAt(a)[key].z;
    const mid = poseAt((a + b) / 2)[key].z;
    const end = poseAt(b)[key].z;
    assert.ok(mid > start && mid > end, `${key} z arc: ${start} -> ${mid} -> ${end}`);
  }

  const end = poseAt(1);
  for (const card of [end.contract, end.addendum, end.invoice]) assert.equal(card.opacity, 0);
  assert.equal(end.evidence.opacity, 1);
});

test("finale on mobile orbits closer to the folder than on desktop, then fades documents in turn", () => {
  const p = GATHER.bundle.tuck[0];
  const desk = poseAt(p);
  const mob = poseAt(p, "mobile");
  const restDesk = poseAt(0.899);
  const restMob = poseAt(0.899, "mobile");
  const spread = (a: number, b: number) => Math.abs(a - b);
  assert.ok(spread(mob.invoice.x, restMob.invoice.x) > 0, "mobile documents move in the finale");
  assert.ok(
    spread(mob.invoice.x, restMob.invoice.x) < spread(desk.invoice.x, restDesk.invoice.x),
    "mobile orbit is tighter than desktop",
  );
  const mid = poseAt(GATHER.bundle.tuck[1], "mobile");
  assert.equal(mid.contract.opacity, 0);
  assert.ok(mid.invoice.opacity > 0, "invoice still visible after the bundle has faded");
});

test("rubber stamper descends to paper, holds contact, and lifts out of frame", () => {
  const cases = [
    { range: RANGES.contract.stamper, key: "contractStamper", stepEnd: 0.3 },
    { range: RANGES.invoice.stamper, key: "invoiceStamper", stepEnd: 0.77 },
  ] as const;

  for (const variant of ["desktop", "mobile"] as const) {
    for (const { range, key, stepEnd } of cases) {
      const [a, b] = range;
      const contactAt = stamperContactAt(range);
      const liftAt = a + (b - a) * 0.56;

      for (const p of [0, a, b, stepEnd, 1, ...SAMPLES.filter((v) => v <= a || v >= b)]) {
        assert.equal(poseAt(p, variant)[key].opacity, 0, `${variant} ${key} visible outside range at p=${p}`);
      }

      const descent = Array.from({ length: 10 }, (_, i) => a + ((contactAt - a) * (i + 1)) / 10).map(
        (p) => poseAt(p, variant)[key].z,
      );
      for (let i = 1; i < descent.length; i++) {
        assert.ok(descent[i] <= descent[i - 1], `${variant} ${key} must descend monotonically`);
      }
      assert.equal(descent[descent.length - 1], 0);

      for (const p of [contactAt, (contactAt + liftAt) / 2, liftAt]) {
        const s = poseAt(p, variant)[key];
        assert.equal(s.z, 0, `${key} must stay on paper during press at p=${p}`);
        assert.equal(s.opacity, 1, `${key} must stay opaque during press at p=${p}`);
      }

      const midLift = poseAt((liftAt + b) / 2, variant)[key];
      assert.ok(midLift.z > 0, `${key} must lift off paper`);
      assert.equal(poseAt(b, variant)[key].opacity, 0);
    }
  }
});

test("hashChain threads appear sequentially matching document tuck order and finish intact at p = 1", () => {
  for (const variant of ["desktop", "mobile"] as const) {
    assert.deepEqual(poseAt(0.9, variant).hashChain, [0, 0]);
    assert.deepEqual(poseAt(RANGES.hashChain.contractToAddendum[0], variant).hashChain, [0, 0]);

    const midFirst = poseAt(0.955, variant).hashChain;
    assert.ok(midFirst[0] > 0 && midFirst[0] < 1, `${variant} segment 1 mid=${midFirst[0]}`);
    assert.equal(midFirst[1], 0, `${variant} segment 2 must wait until segment 1 advances`);

    const midSecond = poseAt(0.97, variant).hashChain;
    assert.equal(midSecond[0], 1, `${variant} segment 1 must be complete during segment 2`);
    assert.ok(midSecond[1] > 0 && midSecond[1] < 1, `${variant} segment 2 mid=${midSecond[1]}`);

    assert.deepEqual(poseAt(1, variant).hashChain, [1, 1]);

    let prev0 = 0;
    let prev1 = 0;
    for (let i = 0; i <= 40; i++) {
      const p = RANGES.evidence.tuck[0] + ((1 - RANGES.evidence.tuck[0]) * i) / 40;
      const [contractToAddendum, addendumToReceipt] = poseAt(p, variant).hashChain;
      assert.ok(contractToAddendum >= prev0 && addendumToReceipt >= prev1, `${variant} hashChain regressed at p=${p}`);
      prev0 = contractToAddendum;
      prev1 = addendumToReceipt;
    }
  }
});

test("reduced variant omits rubber stamper and shows final ink stamps", () => {
  for (const p of SAMPLES) {
    const s = poseAt(p, "reduced");
    assert.equal(s.contractStamper.opacity, 0, `reduced contractStamper visible at p=${p}`);
    assert.equal(s.invoiceStamper.opacity, 0, `reduced invoiceStamper visible at p=${p}`);
  }
  const contractStep = poseAt(STEPS[2].captionAt, "reduced");
  assert.equal(contractStep.contractStamp.opacity, 1);
  assert.equal(contractStep.contractStamp.scale, 1);
  const paidStep = poseAt(STEPS[8].captionAt, "reduced");
  assert.equal(paidStep.invoiceStamp.opacity, 1);
  assert.equal(paidStep.invoiceStamp.scale, 1);
});

function projectReceiptLocalToViewport(
  rx: number,
  ry: number,
  rz: number,
  invoice: ElementPose,
  cam: CameraPose,
  viewportW: number,
  viewportH: number,
  scale: number,
): readonly [number, number] {
  const pose = elementToThree(invoice, CARD_BOXES.invoice);
  const c = cameraToThree(cam);
  let x = rx * pose.scale;
  let y = ry * pose.scale;
  let z = rz * pose.scale;

  const [irx, iry, irz] = pose.rotation;
  [x, y] = [x * Math.cos(irz) - y * Math.sin(irz), x * Math.sin(irz) + y * Math.cos(irz)];
  [x, z] = [x * Math.cos(iry) + z * Math.sin(iry), -x * Math.sin(iry) + z * Math.cos(iry)];
  [y, z] = [y * Math.cos(irx) - z * Math.sin(irx), y * Math.sin(irx) + z * Math.cos(irx)];

  x += pose.position[0] - c.position[0];
  y += pose.position[1] - c.position[1];
  z += pose.position[2] - c.position[2];

  const [crx, cry] = c.rotation;
  [x, z] = [x * Math.cos(-cry) + z * Math.sin(-cry), -x * Math.sin(-cry) + z * Math.cos(-cry)];
  [y, z] = [y * Math.cos(-crx) - z * Math.sin(-crx), y * Math.sin(-crx) + z * Math.cos(-crx)];

  const d = SCENE_PERSPECTIVE * WORLD_UNIT;
  const ox = (c.perspectiveOriginX / 100 - 0.5) * SCENE_SIZE * WORLD_UNIT;
  const oyDown = (c.perspectiveOriginY / 100 - 0.5) * SCENE_SIZE * WORLD_UNIT;
  const screenWorldX = ox + (x * d) / -z;
  const screenWorldYDown = oyDown + (-y * d) / -z;
  return [
    viewportW / 2 + scale * (screenWorldX / WORLD_UNIT),
    viewportH / 2 + scale * (screenWorldYDown / WORLD_UNIT),
  ];
}

function phoneLocalCorners(phone: ElementPose): ReadonlyArray<readonly [number, number, number]> {
  const pt = elementToThree(phone);
  const [prx, pry, prz] = pt.rotation;
  const hw = PHONE_DIMS.width / 2;
  const hh = PHONE_DIMS.height / 2;
  const out: Array<readonly [number, number, number]> = [];
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const pz of [0, PHONE_DIMS.depth + 0.006]) {
        let x = sx * hw * pt.scale;
        let y = sy * hh * pt.scale;
        let z = pz * pt.scale;
        [x, y] = [x * Math.cos(prz) - y * Math.sin(prz), x * Math.sin(prz) + y * Math.cos(prz)];
        [x, z] = [x * Math.cos(pry) + z * Math.sin(pry), -x * Math.sin(pry) + z * Math.cos(pry)];
        [y, z] = [y * Math.cos(prx) - z * Math.sin(prx), y * Math.sin(prx) + z * Math.cos(prx)];
        out.push([pt.position[0] + x, PHONE_ANCHOR_Y + pt.position[1] + y, PAPER_FRONT_Z + 0.004 + pt.position[2] + z]);
      }
    }
  }
  return out;
}

test("QRIS phone enters, sweeps scan line across QR, and disappears completely before Lunas stamper starts", () => {
  const [scanA, scanB] = RANGES.invoice.scan;

  for (const variant of ["desktop", "mobile"] as const) {
    for (const p of [0, scanA, RANGES.invoice.stamper[0], RANGES.invoice.stamper[1], 1]) {
      const ph = poseAt(p, variant).invoicePhone;
      assert.equal(ph.pose.opacity, 0, `${variant} phone must be hidden at p=${p}`);
      assert.equal(ph.scanLineOpacity, 0, `${variant} scan line must be hidden at p=${p}`);
    }

    const samples = Array.from({ length: 49 }, (_, i) => scanA + ((scanB - scanA) * i) / 48);
    let maxOpacity = 0;
    let maxScanLineOpacity = 0;
    let prevScan = 0;
    for (const p of samples) {
      const ph = poseAt(p, variant).invoicePhone;
      maxOpacity = Math.max(maxOpacity, ph.pose.opacity);
      maxScanLineOpacity = Math.max(maxScanLineOpacity, ph.scanLineOpacity);
      assert.ok(ph.scanProgress >= prevScan, `${variant} scanProgress regressed at p=${p}`);
      prevScan = ph.scanProgress;
    }
    assert.equal(maxOpacity, 1, `${variant} phone never reaches full opacity`);
    assert.ok(maxScanLineOpacity > 0.9, `${variant} scan line never lights up`);
    assert.equal(poseAt(scanB - 0.0001, variant).invoicePhone.scanProgress, 1);

    const recorded = samples.map((p) => poseAt(p, variant).invoicePhone);
    for (let i = samples.length - 1; i >= 0; i--) {
      assert.deepEqual(poseAt(samples[i], variant).invoicePhone, recorded[i]);
    }
  }
});

test("reduced variant omits QRIS phone", () => {
  for (const p of SAMPLES) {
    const ph = poseAt(p, "reduced").invoicePhone;
    assert.equal(ph.pose.opacity, 0, `reduced phone visible at p=${p}`);
    assert.equal(ph.scanLineOpacity, 0, `reduced scan line visible at p=${p}`);
  }
});

test("QRIS phone never covers receipt Total (Rp750.000) on desktop or mobile and fits 375px viewport", () => {
  const [scanA, scanB] = RANGES.invoice.scan;
  const totalBottomWorldY = CARD_BOXES.invoice.height * WORLD_UNIT * 0.5 - 1.17 + 0.02 - 0.17;
  const scanCheckpoints = Array.from({ length: 41 }, (_, i) => scanA + ((scanB - scanA) * i) / 40);

  for (const variant of ["desktop", "mobile"] as const) {
    const vw = variant === "desktop" ? 1440 : MOBILE_VIEWPORT_WIDTH;
    const vh = variant === "desktop" ? 900 : MOBILE_VIEWPORT_HEIGHT;
    const scale = variant === "desktop" ? stageScaleForViewport(vw, vh) : MOBILE_SCALE;

    for (const p of scanCheckpoints) {
      const s = poseAt(p, variant);
      if (s.invoicePhone.pose.opacity <= 0) continue;

      const totalBottomScreenY = Math.max(
        ...[-0.82, 0.82].map((rx) => projectReceiptLocalToViewport(rx, totalBottomWorldY, PAPER_FRONT_Z, s.invoice, s.camera, vw, vh, scale)[1]),
      );

      for (const [rx, ry, rz] of phoneLocalCorners(s.invoicePhone.pose)) {
        const [sx, sy] = projectReceiptLocalToViewport(rx, ry, rz, s.invoice, s.camera, vw, vh, scale);
        assert.ok(
          sy > totalBottomScreenY,
          `${variant} phone covers receipt Total at p=${p.toFixed(4)}: phoneTopY=${sy.toFixed(1)} <= totalBottomY=${totalBottomScreenY.toFixed(1)}`,
        );
        if (variant === "mobile") {
          assert.ok(sx >= 0 && sx <= MOBILE_VIEWPORT_WIDTH, `mobile phone overflows 375px at p=${p.toFixed(4)}: x=${sx.toFixed(1)}`);
          assert.ok(sy >= 0 && sy <= MOBILE_VIEWPORT_HEIGHT, `mobile phone overflows 667px at p=${p.toFixed(4)}: y=${sy.toFixed(1)}`);
        }
      }
    }
  }
});

test("reduced variant shows full hashChain at Paket Bukti end pose with no growth animation", () => {
  assert.deepEqual(poseAt(0.85, "reduced").hashChain, [0, 0]);
  for (const p of [0.89, 0.9, 0.95, 1]) {
    assert.deepEqual(poseAt(p, "reduced").hashChain, [1, 1], `reduced hashChain must be full at p=${p}`);
  }
});

test("storyStageLiftAt rests flat on the desk at p = 0, lifts upright over 0 -> 0.065, and is deterministic forward/reverse", () => {
  for (const variant of ["desktop", "mobile"] as const) {
    const rest = storyStageLiftAt(0, variant);
    assert.equal(rest.lift, 0);
    assert.equal(rest.isRestingOnDesk, true);
    assert.equal(rest.offsetX, 0);
    assert.equal(rest.offsetY, 0);
    assert.equal(rest.offsetZ, BRIEF_REST_OFFSET_Z);
    assert.equal(rest.rotateXRad, 0);
    assert.equal(rest.rotateZRad, 0);

    const mid = storyStageLiftAt(0.03, variant);
    assert.ok(mid.lift > 0 && mid.lift < 1, `${variant} mid lift=${mid.lift}`);
    assert.equal(mid.isRestingOnDesk, false);
    assert.ok(mid.rotateXRad > 0 && mid.rotateXRad < (variant === "desktop" ? 0.7 : 0.64));

    const lifted = storyStageLiftAt(0.065, variant);
    assert.equal(lifted.lift, 1);
    assert.equal(lifted.isRestingOnDesk, false);
    assert.equal(lifted.rotateXRad, variant === "desktop" ? 0.7 : 0.64);
    assert.ok(lifted.offsetZ > 0.9);

    const pts = [0, 0.002, 0.01, 0.03, 0.065, 0.12, 0.25, 0.5, 0.85, 0.95, 1];
    const recorded = pts.map((p) => storyStageLiftAt(p, variant));
    for (let i = pts.length - 1; i >= 0; i--) {
      assert.deepEqual(storyStageLiftAt(pts[i], variant), recorded[i]);
    }
  }
});

test("studioCameraAt keeps horizontal desk angle (desktop rotateX 48-54, rotateY +-5; mobile 48->46, x=0) and runs 11-step choreography", () => {
  assert.deepEqual(studioCameraAt(0, "desktop"), DESK_REST_SHOT.desktop);
  assert.deepEqual(studioCameraAt(0, "mobile"), DESK_REST_SHOT.mobile);

  for (const p of SAMPLES) {
    const desk = studioCameraAt(p, "desktop");
    assert.ok(desk.rotateX >= 48 && desk.rotateX <= 54, `desktop rotateX=${desk.rotateX} out of [48, 54] at p=${p}`);
    assert.ok(desk.rotateY >= -5 && desk.rotateY <= 5, `desktop rotateY=${desk.rotateY} out of [-5, 5] at p=${p}`);
    for (const v of [desk.x, desk.y, desk.z, desk.rotateX, desk.rotateY, desk.perspectiveOriginX, desk.perspectiveOriginY]) {
      assert.ok(Number.isFinite(v), `non-finite desktop studio camera at p=${p}`);
    }

    const mob = studioCameraAt(p, "mobile");
    assert.equal(mob.x, 0, `mobile x must stay 0 at p=${p}`);
    assert.ok(mob.rotateX >= 46 && mob.rotateX <= 48, `mobile rotateX=${mob.rotateX} out of [46, 48] at p=${p}`);
    assert.ok(mob.rotateY >= -5 && mob.rotateY <= 5, `mobile rotateY=${mob.rotateY} out of [-5, 5] at p=${p}`);
  }

  // Koreografi 11 tahap di atas meja horizontal: pan kiri ke Addendum, pan kanan ke struk QRIS, dolly zoom ke Pin & AI chip.
  const camContract = studioCameraAt(STEPS[2].restAt, "desktop");
  const camAiChip = studioCameraAt(STEPS[5].restAt, "desktop");
  const camAddendum = studioCameraAt(STEPS[7].restAt, "desktop");
  const camReceipt = studioCameraAt(STEPS[8].restAt, "desktop");
  assert.ok(camAiChip.z > camContract.z, "camera dollies closer for AI chip close-up");
  assert.ok(camAddendum.x > 0, "camera pans left toward Addendum (positive camera x shifts world right)");
  assert.ok(camReceipt.x < 0, "camera pans right toward QRIS receipt (negative camera x shifts world left)");

  // Determinisme maju/mundur penuh untuk kamera meja horizontal.
  const pts = [...new Set([...STEPS.map((s) => s.captionAt), ...STEPS.map((s) => s.restAt), 0.03, 1])].sort((a, b) => a - b);
  for (const variant of ["desktop", "mobile"] as const) {
    const recorded = pts.map((p) => studioCameraAt(p, variant));
    for (let i = pts.length - 1; i >= 0; i--) {
      assert.deepEqual(studioCameraAt(pts[i], variant), recorded[i]);
    }
  }
});

test("studioIdleCameraOffset disables cursor parallax while resting on desk (p = 0) and softens it after lifting", () => {
  const raw = idleOffsetAt({ x: 1, y: -1 }, 1, "desktop", true);
  assert.deepEqual(studioIdleCameraOffset(raw, storyStageLiftAt(0, "desktop")), ZERO_IDLE_OFFSET);
  assert.deepEqual(studioIdleCameraOffset(raw, storyStageLiftAt(0.002, "desktop")), ZERO_IDLE_OFFSET);

  const lifted = studioIdleCameraOffset(raw, storyStageLiftAt(0.065, "desktop"));
  assert.ok(Math.abs(lifted.cameraRotateX - raw.cameraRotateX * 0.45) < 1e-9);
  assert.ok(Math.abs(lifted.cameraRotateY - raw.cameraRotateY * 0.55) < 1e-9);
  assert.ok(Math.abs(lifted.cameraRotateX) < Math.abs(raw.cameraRotateX));
  assert.ok(Math.abs(lifted.cameraRotateY) < Math.abs(raw.cameraRotateY));
});
