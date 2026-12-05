import { test } from "node:test";
import assert from "node:assert/strict";
import { KEY_LIGHT, cameraTransform, poseAt, toDofFilter, toSheenTransform, toTransform, type PoseVariant, type ScenePose } from "./pose.ts";
import { RANGES, STEPS } from "./timeline.ts";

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
    for (const p of points) {
      assert.equal(poseAt(p, variant).openPill.opacity, 0, `openPill must be hidden at p=${p}`);
    }
    assert.ok(poseAt(0.9, variant).openPill.opacity > 0);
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
