import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { KEY_LIGHT_THREE } from "../pose.ts";
import { PREVIEW_ART } from "./previewLayout.ts";
import {
  HERO_CSS_COLOR_VARS,
  HERO_THEME,
  contrastFromLuminance,
  contrastRatio,
  litPaperLuminance,
  readHeroTheme,
  relativeLuminance,
} from "./theme.ts";

const HERO_CSS_PATH = join(dirname(fileURLToPath(import.meta.url)), "..", "hero.module.css");
const GLOBALS_CSS_PATH = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "app", "globals.css");

function parseCssHexTokens(css: string, prefix: string): Record<string, string> {
  const tokens: Record<string, string> = {};
  const re = new RegExp(`(--${prefix}-[a-z0-9-]+)\\s*:\\s*(#[0-9a-fA-F]{6})\\s*;`, "g");
  let match: RegExpExecArray | null;
  while ((match = re.exec(css)) !== null) {
    tokens[match[1]] = match[2].toLowerCase();
  }
  return tokens;
}

test("globals.css and hero.module.css lock Light Mode with no dark media query or video background styles", () => {
  const globalsCss = readFileSync(GLOBALS_CSS_PATH, "utf8");
  const heroCss = readFileSync(HERO_CSS_PATH, "utf8");

  assert.doesNotMatch(globalsCss, /prefers-color-scheme\s*:\s*dark/i);
  assert.doesNotMatch(heroCss, /prefers-color-scheme\s*:\s*dark/i);
  assert.match(globalsCss, /color-scheme\s*:\s*light\s*;/);
  assert.match(heroCss, /color-scheme\s*:\s*light\s*;/);
  assert.doesNotMatch(heroCss, /\.videoStage|\.videoBackdrop|\.videoMedia|\.videoScrim|\.videoVignette|\.outroScrim/);

  const pageTokens = parseCssHexTokens(globalsCss, "page");
  assert.equal(pageTokens["--page-bg"], "#f5f5f7");
  assert.equal(pageTokens["--page-ink"], "#1d1d1f");
});

test("HERO_THEME Light Mode hex tokens match hero.module.css and teal palette", () => {
  const heroCss = readFileSync(HERO_CSS_PATH, "utf8");
  const css = parseCssHexTokens(heroCss, "hero");

  for (const [key, cssVar] of HERO_CSS_COLOR_VARS) {
    if (key === "paperSheen") continue; // paperSheen di CSS memakai rgba(...), bukan hex
    assert.equal(
      String(HERO_THEME[key]).toLowerCase(),
      css[cssVar],
      `HERO_THEME.${key} must match ${cssVar} in hero.module.css`,
    );
  }

  assert.equal(css["--hero-desk-base"], "#f5f5f7");
  assert.equal(css["--hero-paper"], "#ffffff");
  assert.equal(css["--hero-ink"], "#1d1d1f");
  assert.equal(css["--hero-accent"], "#4ad0be");
  assert.equal(css["--hero-cta-bg"], "#158477");
  assert.equal(css["--hero-cta-bg-hover"], "#11786c");
  assert.equal(css["--hero-cta-ink"], "#ffffff");
  assert.equal(css["--hero-ai-border"], "#4ad0be");
  assert.equal(css["--hero-ai-ink"], "#11786c");
  assert.equal(css["--hero-ai-confirmed-bg"], "#158477");
  assert.equal(css["--hero-hash-thread"], "#158477");
});

test("cardInk and cardMuted keep WCAG AA >= 4.5:1 against paper", () => {
  const inkRatio = contrastRatio(HERO_THEME.cardInk, HERO_THEME.paper);
  const mutedRatio = contrastRatio(HERO_THEME.cardMuted, HERO_THEME.paper);
  assert.ok(inkRatio >= 4.5, `cardInk contrast ${inkRatio.toFixed(2)} < 4.5`);
  assert.ok(mutedRatio >= 4.5, `cardMuted contrast ${mutedRatio.toFixed(2)} < 4.5`);
});

test("cardInk and cardMuted keep >= 4.5:1 against worst-case lit paper across +-30 deg tilt", () => {
  const rad30 = (30 * Math.PI) / 180;
  // Vektor normal yang dimiringkan hingga +-30° pada sumbu X dan Y.
  const normals: Array<readonly [number, number, number]> = [];
  for (const ax of [-rad30, 0, rad30]) {
    for (const ay of [-rad30, 0, rad30]) {
      const nx = Math.sin(ay) * Math.cos(ax);
      const ny = -Math.sin(ax);
      const nz = Math.cos(ay) * Math.cos(ax);
      normals.push([nx, ny, nz]);
    }
  }

  const inkLum = relativeLuminance(HERO_THEME.cardInk);
  const mutedLum = relativeLuminance(HERO_THEME.cardMuted);

  for (const normal of normals) {
    const paperLum = litPaperLuminance(HERO_THEME, normal, KEY_LIGHT_THREE);
    const inkContrast = contrastFromLuminance(inkLum, paperLum);
    const mutedContrast = contrastFromLuminance(mutedLum, paperLum);
    assert.ok(
      inkContrast >= 4.5,
      `lit cardInk contrast ${inkContrast.toFixed(2)} < 4.5 for normal=${normal.join(",")}`,
    );
    assert.ok(
      mutedContrast >= 4.5,
      `lit cardMuted contrast ${mutedContrast.toFixed(2)} < 4.5 for normal=${normal.join(",")}`,
    );
  }
});

test("success keeps WCAG AA >= 4.5:1 against paper and lit paper across stage 2-3 card tilt", () => {
  const angles = [0, 7, 14].map((deg) => (deg * Math.PI) / 180);
  const normals = angles.map((ay) => [Math.sin(ay), 0, Math.cos(ay)] as const);

  const unlit = contrastRatio(HERO_THEME.success, HERO_THEME.paper);
  assert.ok(unlit >= 4.5, `success unlit contrast ${unlit.toFixed(2)} < 4.5`);

  const successLum = relativeLuminance(HERO_THEME.success);
  for (const normal of normals) {
    const paperLum = litPaperLuminance(HERO_THEME, normal, KEY_LIGHT_THREE);
    const litContrast = contrastFromLuminance(successLum, paperLum);
    assert.ok(
      litContrast >= 4.5,
      `lit success contrast ${litContrast.toFixed(2)} < 4.5 for normal=${normal.join(",")}`,
    );
  }
});

test("AI chip inks, CTA #158477, open pill ink, and Kopi Senja preview ink keep WCAG AA >= 4.5:1", () => {
  const heroCss = readFileSync(HERO_CSS_PATH, "utf8");
  const css = parseCssHexTokens(heroCss, "hero");

  const aiRatio = contrastRatio(HERO_THEME.aiInk, HERO_THEME.aiBg);
  const confirmedRatio = contrastRatio(HERO_THEME.aiConfirmedInk, HERO_THEME.aiConfirmedBg);
  const pillRatio = contrastRatio(HERO_THEME.successPillInk, HERO_THEME.successPillBg);
  const ctaRatio = contrastRatio(css["--hero-cta-ink"], css["--hero-cta-bg"]);
  const ctaHoverRatio = contrastRatio(css["--hero-cta-ink"], css["--hero-cta-bg-hover"]);
  const heroMutedRatio = contrastRatio(css["--hero-ink-muted"], css["--hero-desk-base"]);

  assert.ok(aiRatio >= 4.5, `aiInk contrast ${aiRatio.toFixed(2)} < 4.5`);
  assert.ok(confirmedRatio >= 4.5, `aiConfirmedInk contrast ${confirmedRatio.toFixed(2)} < 4.5`);
  assert.ok(pillRatio >= 4.5, `successPillInk contrast ${pillRatio.toFixed(2)} < 4.5`);
  assert.ok(ctaRatio >= 4.5, `CTA #158477 contrast ${ctaRatio.toFixed(2)} < 4.5`);
  assert.ok(ctaHoverRatio >= 4.5, `CTA hover #11786c contrast ${ctaHoverRatio.toFixed(2)} < 4.5`);
  assert.ok(heroMutedRatio >= 4.5, `hero-ink-muted contrast ${heroMutedRatio.toFixed(2)} < 4.5`);

  const previewTitleRatio = contrastRatio(PREVIEW_ART.ink, PREVIEW_ART.bg);
  assert.ok(previewTitleRatio >= 4.5, `Kopi Senja preview title contrast ${previewTitleRatio.toFixed(2)} < 4.5`);
});

test("stamper handle and rubber tokens are valid hex colors distinct from each other and papers", () => {
  for (const key of ["stampHandle", "stampRubber"] as const) {
    assert.match(HERO_THEME[key], /^#[0-9a-f]{6}$/i, `${key} must be a 6-digit hex color`);
    assert.notEqual(HERO_THEME[key].toLowerCase(), HERO_THEME.paper.toLowerCase());
    assert.notEqual(HERO_THEME[key].toLowerCase(), HERO_THEME.thermalPaper.toLowerCase());
  }
  assert.notEqual(HERO_THEME.stampHandle.toLowerCase(), HERO_THEME.stampRubber.toLowerCase());
});

test("QRIS phone body, screen, and scan accent tokens are valid distinct hex colors with high scan contrast", () => {
  for (const key of ["phoneBody", "phoneScreen", "phoneScanAccent"] as const) {
    assert.match(HERO_THEME[key], /^#[0-9a-f]{6}$/i, `${key} must be a 6-digit hex color`);
    assert.notEqual(HERO_THEME[key].toLowerCase(), HERO_THEME.thermalPaper.toLowerCase());
  }
  assert.notEqual(HERO_THEME.phoneBody.toLowerCase(), HERO_THEME.phoneScreen.toLowerCase());
  assert.notEqual(HERO_THEME.phoneScreen.toLowerCase(), HERO_THEME.phoneScanAccent.toLowerCase());
  const scanContrast = contrastRatio(HERO_THEME.phoneScanAccent, HERO_THEME.phoneScreen);
  assert.ok(scanContrast >= 4.5, `phoneScanAccent contrast ${scanContrast.toFixed(2)} < 4.5`);
});

test("HERO_THEME defines Light Mode studio lighting, hashThread, and minimalist Brief folio/clip tokens", () => {
  assert.equal(HERO_THEME.ambientIntensity, 1.48);
  assert.equal(HERO_THEME.keyLightIntensity, 1.95);
  assert.equal(HERO_THEME.keyLightColor, "#fffdf9");
  assert.equal(HERO_THEME.environmentIntensity, 0.72);
  assert.equal(HERO_THEME.shadowOpacity, 0.24);
  assert.equal(readHeroTheme(null).environmentIntensity, HERO_THEME.environmentIntensity);

  assert.match(HERO_THEME.hashThread, /^#[0-9a-f]{6}$/);
  assert.equal(HERO_THEME.deskBase, "#f5f5f7");
  assert.equal(HERO_THEME.deskGrain, "#c4bab0");
  assert.equal(HERO_THEME.deskHighlight, "#ffffff");
  assert.ok(relativeLuminance(HERO_THEME.deskBase) > 0.8, "Light Mode deskBase must stay bright");
  assert.equal(HERO_THEME.paper.toLowerCase(), "#ffffff");

  assert.equal(HERO_THEME.briefFolio, "#e6ecee");
  assert.equal(HERO_THEME.briefClip, "#cfd6dc");
  assert.equal("cork" in HERO_THEME, false);
  assert.equal("boardWood" in HERO_THEME, false);
  assert.equal("pinHead" in HERO_THEME, false);
  assert.equal("coffeeRing" in HERO_THEME, false);
});
