import { test } from "node:test";
import assert from "node:assert/strict";
import { RANGES, STEPS, lerp, sg, stepAt } from "./timeline.ts";

test("sg menjepit, halus, dan naik", () => {
  assert.equal(sg(-1, 0.2, 0.4), 0);
  assert.equal(sg(0.2, 0.2, 0.4), 0);
  assert.ok(Math.abs(sg(0.3, 0.2, 0.4) - 0.5) < 1e-9);
  assert.equal(sg(0.4, 0.2, 0.4), 1);
  assert.equal(sg(2, 0.2, 0.4), 1);
  let prev = 0;
  for (let p = 0.2; p <= 0.4; p += 0.01) {
    const v = sg(p, 0.2, 0.4);
    assert.ok(v >= prev);
    prev = v;
  }
});

test("lerp", () => {
  assert.equal(lerp(18, 6, 0), 18);
  assert.equal(lerp(18, 6, 1), 6);
  assert.equal(lerp(-26, -6, 0.5), -16);
});

test("semua rentang valid di dalam 0–1", () => {
  for (const [group, ranges] of Object.entries(RANGES)) {
    for (const [name, [a, b]] of Object.entries(ranges)) {
      assert.ok(a >= 0 && b <= 1 && a < b, `${group}.${name} = [${a}, ${b}]`);
    }
  }
});

test("Kontrak signature ranges sit inside contract.in and finish before Terkunci stamp", () => {
  const { in: enter, signFreelancer, signClient, stamp } = RANGES.contract;
  assert.ok(signFreelancer[0] >= enter[0] && signFreelancer[1] <= enter[1]);
  assert.ok(signClient[0] >= enter[0] && signClient[1] <= enter[1]);
  assert.ok(signFreelancer[1] < signClient[0]);
  assert.ok(signClient[1] < stamp[0]);
});

test("11 tahap dengan ambang caption sesuai brief", () => {
  assert.deepEqual(
    STEPS.map((s) => s.captionAt),
    [0, 0.08, 0.17, 0.3, 0.38, 0.43, 0.49, 0.54, 0.64, 0.77, 0.9],
  );
});

test("stepAt berganti tepat di ambang", () => {
  STEPS.forEach((s, i) => {
    assert.equal(stepAt(s.captionAt), i);
    if (i > 0) assert.equal(stepAt(s.captionAt - 0.0001), i - 1);
  });
  assert.equal(stepAt(1), 10);
});

test("stamper ranges wrap stamp ranges and finish before the next stage", () => {
  const { contract, invoice } = RANGES;
  assert.ok(contract.stamper[0] <= contract.stamp[0] && contract.stamper[1] >= contract.stamp[1]);
  assert.ok(contract.stamper[1] <= STEPS[3].captionAt);

  assert.ok(invoice.stamper[0] <= invoice.stamp[0] && invoice.stamper[1] >= invoice.stamp[1]);
  assert.ok(invoice.stamper[0] >= invoice.flip[1]);
  assert.ok(invoice.stamper[1] <= STEPS[9].captionAt);
});

test("invoice.scan sits between end of flip and start of Lunas stamper", () => {
  const { flip, scan, stamper } = RANGES.invoice;
  assert.ok(scan[0] >= flip[1], `scan starts at ${scan[0]} before flip ends at ${flip[1]}`);
  assert.ok(scan[1] < stamper[0], `scan ends at ${scan[1]} not strictly before stamper ${stamper[0]}`);
});

test("hashChain ranges stay sequential inside Paket Bukti tuck range", () => {
  const tuck = RANGES.evidence.tuck;
  const first = RANGES.hashChain.contractToAddendum;
  const second = RANGES.hashChain.addendumToReceipt;

  assert.ok(tuck[0] >= 0 && tuck[1] <= 1 && tuck[0] < tuck[1]);
  assert.ok(first[0] >= tuck[0] && first[1] <= tuck[1]);
  assert.ok(second[0] >= tuck[0] && second[1] <= tuck[1]);
  assert.ok(first[0] < second[0] && first[1] < second[1]);
});
