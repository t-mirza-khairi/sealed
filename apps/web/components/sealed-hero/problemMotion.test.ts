import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  PROBLEM_COPY,
  problemCardTransition,
  problemScrollStateAt,
} from "./problemMotion.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const PROBLEM_SECTION_PATH = join(HERE, "ProblemSection.tsx");
const SEALED_HERO_PATH = join(HERE, "SealedHero.tsx");

test("PROBLEM_COPY defines 3 problem cards, matches domain terms, and avoids escrow wording", () => {
  assert.equal(PROBLEM_COPY.eyebrow, "MASALAH YANG KAMI SELESAIKAN");
  assert.equal(`${PROBLEM_COPY.titleLine1} ${PROBLEM_COPY.titleLine2}`, "Kerja sudah selesai. Kepastian belum tentu.");
  assert.equal(PROBLEM_COPY.cards.length, 3);

  const allCopy = [
    PROBLEM_COPY.eyebrow,
    PROBLEM_COPY.titleLine1,
    PROBLEM_COPY.titleLine2,
    ...PROBLEM_COPY.cards.flatMap((c) => [c.title, c.description]),
    PROBLEM_COPY.quote,
  ].join(" ");

  for (const required of ["Freelancer", "Permintaan", "Brief", "tagihan", "pembayaran"]) {
    assert.ok(allCopy.includes(required), `problem copy must include "${required}"`);
  }

  for (const forbidden of [/\bescrow\b/i, /dana\s+ditahan/i, /\bsaldo\b/i, /\binvoice\b/i, /\bvendor\b/i, /\bkreator\b/i]) {
    assert.doesNotMatch(allCopy, forbidden, `problem copy must not contain forbidden phrase ${forbidden}`);
  }
});

test("problemScrollStateAt glides smoothly on scroll and settles at static design state", () => {
  const start = problemScrollStateAt(0);
  assert.ok(start.contentY > 0);
  assert.ok(start.contentScale < 1);

  const mid = problemScrollStateAt(0.24);
  assert.ok(mid.contentY < start.contentY && mid.contentY > 0);
  assert.ok(mid.contentScale > start.contentScale && mid.contentScale < 1);

  for (const settled of [0.48, 0.75, 1]) {
    const rest = problemScrollStateAt(settled);
    assert.equal(rest.contentY, 0);
    assert.equal(rest.contentScale, 1);
  }
});

test("problemScrollStateAt returns static rest state under prefers-reduced-motion", () => {
  for (const p of [0, 0.25, 0.5, 0.75, 1]) {
    assert.deepEqual(problemScrollStateAt(p, true), { contentY: 0, contentScale: 1 });
  }
});

test("problemCardTransition staggers cards monotonically and zeroes timing under reduced motion", () => {
  const t0 = problemCardTransition(0);
  const t1 = problemCardTransition(1);
  const t2 = problemCardTransition(2);

  assert.ok(t0.delay > 0);
  assert.ok(t1.delay > t0.delay);
  assert.ok(t2.delay > t1.delay);
  assert.equal(t0.duration, t1.duration);

  const reduced = problemCardTransition(2, true);
  assert.equal(reduced.duration, 0);
  assert.equal(reduced.delay, 0);
});

test("ProblemSection uses Framer Motion scroll reveal hooks and sits before OutroSection in SealedHero", () => {
  const sectionSrc = readFileSync(PROBLEM_SECTION_PATH, "utf8");
  assert.match(sectionSrc, /from "motion\/react"/);
  assert.match(sectionSrc, /useScroll/);
  assert.match(sectionSrc, /useTransform/);
  assert.match(sectionSrc, /whileInView/);
  assert.match(sectionSrc, /viewport=/);
  assert.match(sectionSrc, /aria-labelledby="problem-title"/);
  assert.match(sectionSrc, /id="problem-title"/);

  const heroSrc = readFileSync(SEALED_HERO_PATH, "utf8");
  const problemPos = heroSrc.indexOf("<ProblemSection");
  const outroPos = heroSrc.indexOf("<OutroSection");
  assert.ok(problemPos > 0, "SealedHero must render ProblemSection");
  assert.ok(outroPos > problemPos, "ProblemSection must appear before OutroSection");
});
