import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  SHOWCASE_COPY,
  showcaseRoleTransition,
  showcaseScrollStateAt,
  showcaseStepTransition,
} from "./showcaseMotion.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOWCASE_SECTION_PATH = join(HERE, "ShowcaseSection.tsx");
const SEALED_HERO_PATH = join(HERE, "SealedHero.tsx");

test("SHOWCASE_COPY defines 4 workflow steps, 4 creative roles, and zero escrow wording", () => {
  assert.equal(SHOWCASE_COPY.eyebrow, "KAMI MEMPERSEMBAHKAN SEALED");
  assert.equal(SHOWCASE_COPY.titleLines.join(" "), "Untuk kerja kreatif yang layak dihargai sampai tuntas.");
  assert.equal(SHOWCASE_COPY.roles.length, 4);
  assert.equal(SHOWCASE_COPY.steps.length, 4);

  const allCopy = [
    SHOWCASE_COPY.eyebrow,
    ...SHOWCASE_COPY.titleLines,
    SHOWCASE_COPY.description,
    ...SHOWCASE_COPY.roles,
    SHOWCASE_COPY.panelBadge,
    ...SHOWCASE_COPY.steps.flatMap((s) => [s.title, s.description]),
    SHOWCASE_COPY.clientNote,
  ].join(" ");

  for (const required of ["Freelancer", "Klien", "pembayaran", "Pembayaran", "file asli"]) {
    assert.ok(allCopy.includes(required), `showcase copy must include "${required}"`);
  }

  for (const forbidden of [/\bescrow\b/i, /dana\s+ditahan/i, /\bsaldo\b/i, /\binvoice\b/i, /\bvendor\b/i, /\bkreator\b/i]) {
    assert.doesNotMatch(allCopy, forbidden, `showcase copy must not contain forbidden phrase ${forbidden}`);
  }
});

test("showcaseScrollStateAt settles smoothly to static rest state and respects prefers-reduced-motion", () => {
  const start = showcaseScrollStateAt(0);
  assert.ok(start.copyY > 0);
  assert.ok(start.panelY > start.copyY);
  assert.ok(start.panelScale < 1);

  for (const settled of [0.48, 0.75, 1]) {
    assert.deepEqual(showcaseScrollStateAt(settled), { copyY: 0, panelY: 0, panelScale: 1 });
  }

  for (const p of [0, 0.25, 0.5, 1]) {
    assert.deepEqual(showcaseScrollStateAt(p, true), { copyY: 0, panelY: 0, panelScale: 1 });
  }
});

test("showcaseStepTransition and showcaseRoleTransition reveal items strictly one by one", () => {
  const stepDelays = SHOWCASE_COPY.steps.map((_, i) => showcaseStepTransition(i).delay);
  for (let i = 1; i < stepDelays.length; i++) {
    assert.ok(stepDelays[i] > stepDelays[i - 1], `step ${i} must appear strictly after step ${i - 1}`);
  }

  const roleDelays = SHOWCASE_COPY.roles.map((_, i) => showcaseRoleTransition(i).delay);
  for (let i = 1; i < roleDelays.length; i++) {
    assert.ok(roleDelays[i] > roleDelays[i - 1], `role ${i} must appear strictly after role ${i - 1}`);
  }

  assert.equal(showcaseStepTransition(3, true).delay, 0);
  assert.equal(showcaseStepTransition(3, true).duration, 0);
  assert.equal(showcaseRoleTransition(3, true).delay, 0);
  assert.equal(showcaseRoleTransition(3, true).duration, 0);
});

test("ShowcaseSection uses Framer Motion scroll reveal and renders between ProblemSection and OutroSection", () => {
  const sectionSrc = readFileSync(SHOWCASE_SECTION_PATH, "utf8");
  assert.match(sectionSrc, /from "motion\/react"/);
  assert.match(sectionSrc, /useScroll/);
  assert.match(sectionSrc, /useTransform/);
  assert.match(sectionSrc, /whileInView/);
  assert.match(sectionSrc, /aria-labelledby="showcase-title"/);
  assert.match(sectionSrc, /id="showcase-title"/);

  const heroSrc = readFileSync(SEALED_HERO_PATH, "utf8");
  const problemPos = heroSrc.indexOf("<ProblemSection");
  const showcasePos = heroSrc.indexOf("<ShowcaseSection");
  const outroPos = heroSrc.indexOf("<OutroSection");
  assert.ok(problemPos > 0 && showcasePos > problemPos && outroPos > showcasePos, "order must be Problem -> Showcase -> Outro");
});
