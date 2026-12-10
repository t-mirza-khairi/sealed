import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { HERO_COPY } from "./heroOverlay.ts";
import {
  OUTRO_BODY_LINES,
  OUTRO_TYPING_CONFIG,
  buildOutroTypingTimeline,
  countRevealedWordsAt,
  outroScrollStateAt,
  splitWords,
} from "./outroMotion.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTRO_SECTION_PATH = join(HERE, "OutroSection.tsx");
const SEALED_HERO_PATH = join(HERE, "SealedHero.tsx");
const HERO_CSS_PATH = join(HERE, "hero.module.css");

test("splitWords preserves exact Indonesian outro title and body words", () => {
  assert.deepEqual(splitWords(HERO_COPY.outroTitle), ["Mulai", "proyek", "pertamamu"]);

  const bodyWords = splitWords(HERO_COPY.outroBody);
  assert.equal(bodyWords[0], "Sealed");
  assert.equal(bodyWords[bodyWords.length - 1], "Bukti.");
  assert.equal(bodyWords.join(" "), HERO_COPY.outroBody);
  assert.deepEqual(splitWords("   "), []);
});

test("buildOutroTypingTimeline sequences title then body word-by-word with comma pause and early CTA reveal", () => {
  const timeline = buildOutroTypingTimeline(HERO_COPY.outroTitle, HERO_COPY.outroBody);
  const allWords = [...timeline.titleWords, ...timeline.bodyWords];

  assert.equal(timeline.titleWords.length, 3);
  assert.equal(timeline.bodyWords.length, splitWords(HERO_COPY.outroBody).length);
  assert.equal(timeline.totalWords, allWords.length);

  for (let i = 0; i < allWords.length; i++) {
    assert.equal(allWords[i].index, i);
    if (i > 0) {
      assert.ok(allWords[i].delay > allWords[i - 1].delay, `word ${i} must appear strictly after word ${i - 1}`);
    }
  }

  const lastTitle = timeline.titleWords[timeline.titleWords.length - 1];
  const firstBody = timeline.bodyWords[0];
  assert.ok(
    firstBody.delay >= lastTitle.delay + OUTRO_TYPING_CONFIG.wordRevealDuration + OUTRO_TYPING_CONFIG.bodyPauseAfterTitle - 1e-4,
    "body typing must begin after title finishes plus pause",
  );

  const commaIndex = timeline.bodyWords.findIndex((item) => item.word === "lunas,");
  assert.ok(commaIndex > 0 && commaIndex < timeline.bodyWords.length - 1);
  const commaGap = timeline.bodyWords[commaIndex + 1].delay - timeline.bodyWords[commaIndex].delay;
  assert.ok(
    commaGap >= OUTRO_TYPING_CONFIG.bodyWordInterval + OUTRO_TYPING_CONFIG.commaPause - 1e-4,
    "comma word must add natural pause before the next word",
  );

  assert.ok(timeline.ctaDelay < timeline.lastWordDelay, "CTA buttons should appear before full paragraph ends");
  assert.ok(timeline.noteDelay > timeline.ctaDelay);
  assert.ok(timeline.caretDoneAt > timeline.caretFadeStartAt);
  assert.ok(timeline.caretFadeStartAt > timeline.lastWordDelay);
});

test("countRevealedWordsAt tracks revealed word count monotonically from 0 to totalWords", () => {
  const timeline = buildOutroTypingTimeline(HERO_COPY.outroTitle, HERO_COPY.outroBody);

  assert.equal(countRevealedWordsAt(timeline, 0), 0);
  assert.equal(countRevealedWordsAt(timeline, timeline.titleWords[0].delay), 1);
  assert.equal(countRevealedWordsAt(timeline, timeline.titleWords[2].delay), 3);
  assert.equal(countRevealedWordsAt(timeline, timeline.bodyWords[0].delay), 4);
  assert.equal(countRevealedWordsAt(timeline, timeline.lastWordDelay), timeline.totalWords);
  assert.equal(countRevealedWordsAt(timeline, timeline.caretDoneAt + 1), timeline.totalWords);
});

test("outroScrollStateAt animates smoothly on scroll and settles at original design values", () => {
  const start = outroScrollStateAt(0);
  assert.ok(start.cardY > 0);
  assert.ok(start.cardScale < 1);
  assert.ok(start.cardOpacity < 1);
  assert.ok(start.arcsScale < 1);
  assert.ok(start.arcsOpacity < 0.45);

  const mid = outroScrollStateAt(0.4);
  assert.ok(mid.cardY < start.cardY && mid.cardY > 0);
  assert.ok(mid.cardOpacity > start.cardOpacity && mid.cardOpacity < 1);

  for (const settledP of [0.78, 0.9, 1]) {
    const rest = outroScrollStateAt(settledP);
    assert.equal(rest.cardY, 0);
    assert.equal(rest.cardScale, 1);
    assert.equal(rest.cardOpacity, 1);
    assert.equal(rest.arcsY, 0);
    assert.equal(rest.arcsScale, 1);
    assert.equal(rest.arcsOpacity, 0.45);
  }
});

test("outroScrollStateAt returns static design rest state under prefers-reduced-motion", () => {
  for (const p of [0, 0.25, 0.5, 0.75, 1]) {
    const state = outroScrollStateAt(p, true);
    assert.deepEqual(state, {
      cardY: 0,
      cardScale: 1,
      cardOpacity: 1,
      arcsY: 0,
      arcsScale: 1,
      arcsOpacity: 0.45,
    });
  }
});

test("OutroSection preserves accessible full text and Framer Motion scroll hooks", () => {
  const src = readFileSync(OUTRO_SECTION_PATH, "utf8");
  assert.match(src, /from "motion\/react"/);
  assert.match(src, /useScroll/);
  assert.match(src, /useInView/);
  assert.match(src, /aria-labelledby="outro-title"/);
  assert.match(src, /id="outro-title"/);
  assert.match(src, /className="sr-only select-none"/);
  assert.match(src, /aria-hidden="true"/);
  assert.match(src, /\bOUTRO_BODY_LINES\b/);
});

test("OUTRO_BODY_LINES matches HERO_COPY.outroBody verbatim so visual lines never drift from screen-reader copy", () => {
  assert.ok(OUTRO_BODY_LINES.length >= 2);
  for (const line of OUTRO_BODY_LINES) {
    assert.ok(line.trim().length > 0, "outro line must not be blank");
    assert.equal(line, line.trim(), "outro line must not have leading/trailing whitespace");
  }
  assert.equal(OUTRO_BODY_LINES.join(" "), HERO_COPY.outroBody);
});

test("hero.module.css disables outro lift/glide animations under prefers-reduced-motion and SealedHero uses vellum card", () => {
  const css = readFileSync(HERO_CSS_PATH, "utf8");
  assert.match(css, /\.introVellumCard\s*\{/);
  assert.match(css, /\.outroLiftActive\s*\{[\s\S]*outroEditorialLift/);
  assert.match(css, /\.outroLineActive\s*\{[\s\S]*outroLineGlideUp/);

  const reducedBlock = css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*)\}\s*$/);
  assert.ok(reducedBlock, "hero.module.css must declare @media (prefers-reduced-motion: reduce)");
  for (const cls of [".outroLiftPending", ".outroLiftActive", ".outroLinePending", ".outroLineActive"]) {
    assert.ok(reducedBlock[1].includes(cls), `reduced-motion block missing ${cls}`);
  }
  assert.match(reducedBlock[1], /animation:\s*none;/);
  assert.match(reducedBlock[1], /opacity:\s*1;/);
  assert.match(reducedBlock[1], /transform:\s*none;/);
  assert.match(reducedBlock[1], /filter:\s*none;/);

  const heroSrc = readFileSync(SEALED_HERO_PATH, "utf8");
  assert.match(heroSrc, /styles\.introVellumCard/);
  assert.match(heroSrc, /id="hero-title"/);
  assert.match(heroSrc, /href="\/register"/);
  assert.match(heroSrc, /href="\/login"/);
});
