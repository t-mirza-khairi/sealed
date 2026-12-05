import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CARD_BOXES,
  KEY_LIGHT,
  cameraPerspectiveOrigin,
  cameraTransform,
  isMoving,
  poseAt,
  toDofFilter,
  toSheenTransform,
  toTransform,
  type CameraPose,
  type CardBox,
  type ElementPose,
  type PoseVariant,
  type ScenePose,
} from "./pose.ts";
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
  assert.equal(s0.camera.rotateX, 18);
  assert.equal(s0.camera.rotateY, -26);
  assert.equal(s0.camera.y, 0);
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
  assert.equal(s100.camera.rotateX, 6);
  assert.equal(s100.camera.rotateY, -6);
  assert.equal(s100.camera.y, -40);
  assert.equal(s100.openPill.opacity, 0);
});

test("toTransform and cameraTransform never produce NaN or undefined", () => {
  const samples = STEPS.map((s) => s.captionAt).concat(0.845);
  for (const p of samples) {
    const s = poseAt(p);
    const strings = [
      cameraTransform(s.camera),
      cameraPerspectiveOrigin(s.camera),
      toTransform(s.brief),
      toTransform(s.offers[0]),
      toTransform(s.offers[1]),
      toTransform(s.offers[2]),
      toTransform(s.contract),
      toTransform(s.contractStamp),
      toTransform(s.addendum),
      toTransform(s.preview),
      toTransform(s.openPill),
      toTransform(s.pin),
      toTransform(s.aiChip),
      toTransform(s.confirmedChip),
      ...s.seal.fragments.map(toTransform),
      toTransform(s.invoice),
      toTransform(s.invoiceStamp),
      toTransform(s.evidence),
    ];
    for (const str of strings) {
      assert.ok(!str.includes("NaN") && !str.includes("undefined"), `invalid transform at p=${p}: ${str}`);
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
    { impact: RANGES.contract.stamp[1], card: "contract", stamp: "contractStamp" },
    { impact: RANGES.invoice.stamp[1], card: "invoice", stamp: "invoiceStamp" },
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

test("camera dolly shifts perspective-origin and translateZ across p", () => {
  const s0 = poseAt(0).camera;
  const s50 = poseAt(0.5).camera;
  const s100 = poseAt(1).camera;

  assert.ok(s0.z < s50.z && s50.z < s100.z, `camera z must advance across p: ${s0.z}, ${s50.z}, ${s100.z}`);
  assert.notEqual(s0.perspectiveOriginX, s100.perspectiveOriginX);
  assert.notEqual(s0.perspectiveOriginY, s100.perspectiveOriginY);

  assert.equal(s0.rotateX, 18);
  assert.equal(s100.rotateX, 6);
  assert.equal(s0.rotateY, -26);
  assert.equal(s100.rotateY, -6);
  assert.equal(s0.y, 0);
  assert.equal(poseAt(0.9).camera.y, 0);
  assert.equal(s100.y, -40);

  for (const p of [0, 0.5, 1]) {
    const origin = cameraPerspectiveOrigin(poseAt(p).camera);
    assert.match(origin, /^-?\d+(\.\d+)?% -?\d+(\.\d+)?%$/);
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
  assert.ok(Math.min(...addendumX) < 0, "addendum.in x should overshoot past 0");
  assert.equal(poseAt(RANGES.addendum.in[1]).addendum.x, 0);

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

  const grid = Array.from({ length: 201 }, (_, i) => i * 0.005);

  for (const { key, range } of cases) {
    const [a, b] = range;
    for (const p of [0, a, b, 1, ...grid.filter((v) => v <= a || v >= b)]) {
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

test("depth-of-field blur applies 1-3px only when z < -80, with lower contrast", () => {
  const samples = Array.from({ length: 51 }, (_, i) => i * 0.02);
  const points = [...new Set([...samples, ...STEPS.map((s) => s.captionAt)])];

  for (const p of points) {
    for (const card of cardPoses(poseAt(p))) {
      if (card.z >= -80) {
        assert.equal(card.blur, 0, `expected zero DoF blur at z=${card.z} (p=${p})`);
        assert.equal(toDofFilter(card), "none");
      } else {
        assert.ok(card.blur >= 1 && card.blur <= 3, `expected 1 <= blur <= 3 at z=${card.z}, got ${card.blur}`);
        const filter = toDofFilter(card);
        assert.match(filter, /blur\(/);
        assert.match(filter, /contrast\(/);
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

test("toSheenTransform never produces NaN/undefined and shifts with rotateY", () => {
  for (const step of STEPS) {
    const s = poseAt(step.captionAt);
    for (const card of cardPoses(s)) {
      const sheen = toSheenTransform(card, s.camera);
      assert.ok(!sheen.includes("NaN") && !sheen.includes("undefined"), `invalid sheen at p=${step.captionAt}: ${sheen}`);
    }
  }

  const midFlip = poseAt(0.68);
  const doneFlip = poseAt(0.72);
  assert.notEqual(
    toSheenTransform(midFlip.invoice, midFlip.camera),
    toSheenTransform(doneFlip.invoice, doneFlip.camera),
  );
});

const MOBILE_VIEWPORT_WIDTH = 375;
const SCENE_SIZE = 300;
const MOBILE_SCALE = 0.75;
const SCENE_PERSPECTIVE = 1100;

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
      ["offers[0]", CARD_BOXES.offers[0], pose.offers[0]],
      ["offers[1]", CARD_BOXES.offers[1], pose.offers[1]],
      ["offers[2]", CARD_BOXES.offers[2], pose.offers[2]],
      ["contract", CARD_BOXES.contract, pose.contract],
      ["addendum", CARD_BOXES.addendum, pose.addendum],
      ["preview", CARD_BOXES.preview, pose.preview],
      ["invoice", CARD_BOXES.invoice, pose.invoice],
      ["evidence", CARD_BOXES.evidence, pose.evidence],
    ];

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
    }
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
  assert.equal(d64.addendum.x, 0);
  assert.equal(d64.addendum.z, -50);
  assert.ok(m64.addendum.x > 0);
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
    ["addendum", s.addendum],
    ["preview", s.preview],
    ["openPill", s.openPill],
    ["pin", s.pin],
    ["aiChip", s.aiChip],
    ["confirmedChip", s.confirmedChip],
    ["invoice", s.invoice],
    ["invoiceStamp", s.invoiceStamp],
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

test("isMoving marks only visible cards inside their active range (will-change)", () => {
  const between = (p: number, pick: (s: ScenePose) => ElementPose) => isMoving(pick(poseAt(p)), pick(poseAt(p + 0.002)));
  // Kontrak bergerak saat masuk dan saat stempel; diam di antara rentang.
  assert.equal(between(0.22, (s) => s.contract), true);
  assert.equal(between(0.5, (s) => s.contract), false);
  // Brief sudah keluar dan tak terlihat: tidak pernah aktif walau p berjalan.
  assert.equal(between(0.6, (s) => s.brief), false);
  // Pembayaran aktif selama flip, diam setelah pantulan stempel Lunas selesai (.772).
  assert.equal(between(0.68, (s) => s.invoice), true);
  assert.equal(between(0.8, (s) => s.invoice), false);
  // Pose yang sama persis tidak pernah aktif.
  for (const p of [0, 0.3, 0.64, 1]) assert.equal(isMoving(poseAt(p).preview, poseAt(p).preview), false);
});
