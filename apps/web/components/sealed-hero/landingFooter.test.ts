import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const FOOTER_PATH = join(HERE, "LandingFooter.tsx");
const SEALED_HERO_PATH = join(HERE, "SealedHero.tsx");

test("LandingFooter uses GLOSSARY terms, real app routes, and zero escrow or placeholder links", () => {
  const src = readFileSync(FOOTER_PATH, "utf8");

  for (const required of ["Freelancer", "Klien", "Brief", "Putaran", "Tagihan", "Pembayaran", "Paket Bukti", "Milestone"]) {
    assert.ok(src.includes(required), `footer must include GLOSSARY term "${required}"`);
  }

  for (const route of ['"/register"', '"/login"', '"/privacy"']) {
    assert.ok(src.includes(route), `footer must link to real route ${route}`);
  }

  assert.doesNotMatch(src, /href="#"/, "footer must not contain placeholder # links");

  for (const forbidden of [
    /\bescrow\b/i,
    /non-escrow/i,
    /dana\s+ditahan/i,
    /\bsaldo\b/i,
    /\binvoice\b/i,
    /\bvendor\b/i,
    /\bkreator\b/i,
  ]) {
    assert.doesNotMatch(src, forbidden, `footer must not contain forbidden phrase ${forbidden}`);
  }

  const heroSrc = readFileSync(SEALED_HERO_PATH, "utf8");
  const outroPos = heroSrc.indexOf("<OutroSection");
  const footerPos = heroSrc.indexOf("<LandingFooter");
  assert.ok(outroPos > 0 && footerPos > outroPos, "LandingFooter must render after OutroSection");
});
