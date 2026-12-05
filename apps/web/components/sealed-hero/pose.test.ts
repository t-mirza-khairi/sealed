import { test } from "node:test";
import assert from "node:assert/strict";
import { KEY_LIGHT, cameraTransform, poseAt, toTransform, type PoseVariant } from "./pose.ts";
import { STEPS } from "./timeline.ts";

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
  for (const step of STEPS) {
    const s = poseAt(step.captionAt);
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
      toTransform(s.seal.leftHalf),
      toTransform(s.seal.rightHalf),
      toTransform(s.invoice),
      toTransform(s.invoiceStamp),
      toTransform(s.evidence),
    ];
    for (const str of strings) {
      assert.ok(!str.includes("NaN") && !str.includes("undefined"), `invalid transform at p=${step.captionAt}: ${str}`);
    }
  }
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
  const secondHalf = poseAt(0.70).invoice;
  assert.ok(firstHalf.rotateY > 90, `back face must face viewer early in the flip, got ${firstHalf.rotateY}`);
  assert.ok(firstHalf.backShade < 0, `back face toward light must brighten, got ${firstHalf.backShade}`);
  assert.ok(secondHalf.rotateY < 90);
  assert.ok(secondHalf.frontShade > 0, `front face away from light must darken, got ${secondHalf.frontShade}`);
});
