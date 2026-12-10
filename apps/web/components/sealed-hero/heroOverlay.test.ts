import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { HERO_COPY, INTRO_SCROLL_THRESHOLD, heroOverlayStateAt } from "./heroOverlay.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const SEALED_HERO_PATH = join(HERE, "SealedHero.tsx");
const HERO_CSS_PATH = join(HERE, "hero.module.css");
const HERO_PROTOTYPE_DIR = join(HERE, "..", "..", "app", "prototype", "hero");

test("heroOverlayStateAt switches focus cleanly between intro and HUD with zero ghost-focus overlap", () => {
  const start = heroOverlayStateAt(0);
  assert.equal(start.scrolledPastIntro, false);
  assert.equal(start.introInert, false);
  assert.equal(start.hudInert, true);
  assert.equal(start.introOpacity, 1);
  assert.equal(start.hudOpacity, 0);
  assert.equal(start.desktopCardX, 0);
  assert.equal(start.mobileIntroY, 0);

  for (let i = 0; i <= 200; i++) {
    const p = i / 200;
    const state = heroOverlayStateAt(p);
    assert.notEqual(
      state.introInert,
      state.hudInert,
      `introInert and hudInert must stay mutually exclusive at p=${p}`,
    );
    assert.equal(state.introInert, p > INTRO_SCROLL_THRESHOLD);
  }

  const settled = heroOverlayStateAt(0.08);
  assert.equal(settled.scrolledPastIntro, true);
  assert.equal(settled.introInert, true);
  assert.equal(settled.hudInert, false);
  assert.equal(settled.introOpacity, 0);
  assert.equal(settled.hudOpacity, 1);
  assert.equal(settled.hudY, 0);
  assert.equal(settled.desktopCardX, -56);
});

test("heroOverlayStateAt disables slide transforms under prefers-reduced-motion", () => {
  for (const p of [0, 0.02, 0.042, 0.043, 0.1, 0.5, 1]) {
    const state = heroOverlayStateAt(p, true);
    assert.equal(state.desktopCardX, 0);
    assert.equal(state.mobileIntroY, 0);
    assert.equal(state.hudY, 0);
    assert.equal(state.introOpacity, state.scrolledPastIntro ? 0 : 1);
    assert.equal(state.hudOpacity, state.scrolledPastIntro ? 1 : 0);
  }
});

test("hero and outro copy use GLOSSARY domain terms, client no-account note, and zero escrow language", () => {
  const allCopy = Object.values(HERO_COPY).join(" ");

  for (const required of ["Freelancer", "Klien", "Brief", "Tagihan", "Pembayaran", "Paket Bukti", "link proyek"]) {
    assert.ok(allCopy.includes(required), `hero/outro copy must include GLOSSARY term "${required}"`);
  }

  assert.match(HERO_COPY.clientNoteShort, /Klien tak perlu .*akun/i);
  assert.match(HERO_COPY.outroClientNote, /Klien tak perlu .*akun/i);

  for (const forbidden of [
    /\bescrow\b/i,
    /non-escrow/i,
    /dana\s+ditahan/i,
    /\bsaldo\b/i,
    /\binvoice\b/i,
    /audit\s+log/i,
    /pemegang\s+link/i,
    /\bvendor\b/i,
    /\bkreator\b/i,
  ]) {
    assert.doesNotMatch(allCopy, forbidden, `hero/outro copy must not contain forbidden phrase ${forbidden}`);
  }
});

test("production SealedHero uses Variant B a11y hooks, >=46px pill CTAs, and has no hero prototype left", () => {
  assert.equal(existsSync(HERO_PROTOTYPE_DIR), false, "apps/web/app/prototype/hero must be removed");

  const heroSrc = readFileSync(SEALED_HERO_PATH, "utf8");
  const cssSrc = readFileSync(HERO_CSS_PATH, "utf8");

  assert.match(heroSrc, /aria-live="polite"/);
  assert.match(heroSrc, /tabular-nums/);
  assert.match(heroSrc, /min-w-\[4\.2ch\]/);
  assert.match(heroSrc, /inert=\{scrolledPastIntro \? true : undefined\}/);
  assert.match(heroSrc, /inert=\{!scrolledPastIntro \? true : undefined\}/);
  assert.doesNotMatch(heroSrc, /PrototypeSwitcher|prototype\/hero|Variant[ABC]/);

  assert.match(cssSrc, /\.btnPrimaryPill[\s\S]*?min-height:\s*46px\s*;/);
  assert.match(cssSrc, /\.btnSecondaryPill[\s\S]*?min-height:\s*46px\s*;/);
  assert.match(cssSrc, /\.heroExitMask/);
  assert.match(cssSrc, /\.outroEntryMask/);
  assert.match(cssSrc, /\.topStudioCanopy/);
  assert.match(heroSrc, /outroEntryMask/);
});
