import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  FEATURES_COPY,
  featureCardRowTransition,
  featurePointTransition,
  featuresScrollStateAt,
} from "./featuresMotion.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const FEATURES_SECTION_PATH = join(HERE, "FeaturesSection.tsx");
const SEALED_HERO_PATH = join(HERE, "SealedHero.tsx");

test("FEATURES_COPY defines 3 card rows, 3 numbered points, and zero escrow language", () => {
  assert.equal(FEATURES_COPY.eyebrow, "FITUR UNGGULAN");
  assert.equal(`${FEATURES_COPY.titleLine1} ${FEATURES_COPY.titleLine2}`, "Satu alur dari sepakat sampai lunas.");
  assert.equal(FEATURES_COPY.cardRows.length, 3);
  assert.equal(FEATURES_COPY.points.length, 3);
  assert.deepEqual(
    FEATURES_COPY.points.map((p) => p.number),
    ["01", "02", "03"],
  );

  const allCopy = [
    FEATURES_COPY.eyebrow,
    FEATURES_COPY.titleLine1,
    FEATURES_COPY.titleLine2,
    FEATURES_COPY.cardStatus,
    FEATURES_COPY.cardTotalLabel,
    ...FEATURES_COPY.cardRows.flatMap((r) => [r.label, r.meta]),
    ...FEATURES_COPY.points.flatMap((p) => [p.eyebrow, p.title, p.description]),
  ].join(" ");

  for (const required of ["Klien", "Brief", "Tagihan", "pembayaran", "file asli"]) {
    assert.ok(allCopy.includes(required), `features copy must include "${required}"`);
  }

  for (const forbidden of [
    /\bescrow\b/i,
    /non-escrow/i,
    /dana\s+ditahan/i,
    /\bsaldo\b/i,
    /\binvoice\b/i,
    /\bvendor\b/i,
    /\bkreator\b/i,
  ]) {
    assert.doesNotMatch(allCopy, forbidden, `features copy must not contain forbidden phrase ${forbidden}`);
  }
});

test("featuresScrollStateAt glides smoothly on scroll and respects prefers-reduced-motion", () => {
  const start = featuresScrollStateAt(0);
  assert.ok(start.cardY > 0);
  assert.ok(start.listY > 0);
  assert.ok(start.cardScale < 1);

  for (const settled of [0.48, 0.75, 1]) {
    assert.deepEqual(featuresScrollStateAt(settled), { cardY: 0, cardScale: 1, listY: 0 });
  }

  for (const p of [0, 0.3, 0.7, 1]) {
    assert.deepEqual(featuresScrollStateAt(p, true), { cardY: 0, cardScale: 1, listY: 0 });
  }
});

test("featureCardRowTransition and featurePointTransition reveal items strictly one by one", () => {
  const rowDelays = FEATURES_COPY.cardRows.map((_, i) => featureCardRowTransition(i).delay);
  for (let i = 1; i < rowDelays.length; i++) {
    assert.ok(rowDelays[i] > rowDelays[i - 1], `card row ${i} must appear strictly after row ${i - 1}`);
  }

  const pointDelays = FEATURES_COPY.points.map((_, i) => featurePointTransition(i).delay);
  for (let i = 1; i < pointDelays.length; i++) {
    assert.ok(pointDelays[i] > pointDelays[i - 1], `point ${i} must appear strictly after point ${i - 1}`);
  }

  assert.equal(featureCardRowTransition(2, true).delay, 0);
  assert.equal(featureCardRowTransition(2, true).duration, 0);
  assert.equal(featurePointTransition(2, true).delay, 0);
  assert.equal(featurePointTransition(2, true).duration, 0);
});

test("FeaturesSection uses Framer Motion scroll hooks and sits between ShowcaseSection and OutroSection", () => {
  const src = readFileSync(FEATURES_SECTION_PATH, "utf8");
  assert.match(src, /from "motion\/react"/);
  assert.match(src, /useScroll/);
  assert.match(src, /useTransform/);
  assert.match(src, /whileInView/);
  assert.match(src, /aria-labelledby="features-title"/);
  assert.match(src, /id="features-title"/);

  const heroSrc = readFileSync(SEALED_HERO_PATH, "utf8");
  const showcasePos = heroSrc.indexOf("<ShowcaseSection");
  const featuresPos = heroSrc.indexOf("<FeaturesSection");
  const outroPos = heroSrc.indexOf("<OutroSection");
  assert.ok(showcasePos > 0 && featuresPos > showcasePos && outroPos > featuresPos, "order must be Showcase -> Features -> Outro");
});
