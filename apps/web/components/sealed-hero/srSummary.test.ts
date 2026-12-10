import { test } from "node:test";
import assert from "node:assert/strict";
import { STEPS } from "./timeline.ts";
import { formatHeroSrSummary } from "./srSummary.ts";

test("formatHeroSrSummary includes all 11 step captions, all 7 real objects, consistent nominals, and valid GLOSSARY terms", () => {
  const summary = formatHeroSrSummary();

  for (let i = 0; i < STEPS.length; i++) {
    assert.ok(
      summary.includes(`${i + 1}. ${STEPS[i].caption}.`),
      `missing step ${i + 1} caption in sr-only summary`,
    );
  }

  for (const objectTerm of [
    "kartu Brief di folio",
    "amplop",
    "Kontrak A4",
    "stempel Terkunci",
    "cetakan foto Preview",
    "segel lilin",
    "Addendum",
    "staples",
    "struk",
    "dipindai ponsel lewat QRIS",
    "stempel Lunas",
    "map Paket Bukti",
  ]) {
    assert.ok(summary.includes(objectTerm), `expected sr-only summary to mention "${objectTerm}"`);
  }

  assert.ok(summary.includes("Rp750.000"), "missing total Pembayaran Rp750.000");
  assert.ok(summary.includes("Rp600.000"), "missing Tagihan Milestone 2 Rp600.000");
  assert.ok(summary.includes("Rp150.000"), "missing Tagihan Addendum #1 Rp150.000");

  const lower = summary.toLowerCase();
  for (const forbidden of [
    "saldo",
    "dompet",
    "dana ditahan",
    "escrow",
    "invoice",
    "audit log",
    "amandemen",
    "lowongan",
    "proposal",
    "papan gabus",
  ]) {
    assert.ok(!lower.includes(forbidden), `forbidden term "${forbidden}" found in sr-only summary`);
  }
});
