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

const CSS_PATH = join(dirname(fileURLToPath(import.meta.url)), "..", "hero.module.css");

function parseCssHexTokens(block: string): Record<string, string> {
  const tokens: Record<string, string> = {};
  const re = /(--hero-[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(block)) !== null) {
    tokens[match[1]] = match[2].toLowerCase();
  }
  return tokens;
}

function readHeroCssTokens(): { light: Record<string, string>; dark: Record<string, string> } {
  const css = readFileSync(CSS_PATH, "utf8");
  const darkMarker = "@media (prefers-color-scheme: dark)";
  const darkIdx = css.indexOf(darkMarker);
  assert.ok(darkIdx > 0, "hero.module.css must define dark mode media query");
  const lightSection = css.slice(0, darkIdx);
  const darkSection = css.slice(darkIdx);
  return {
    light: parseCssHexTokens(lightSection),
    dark: parseCssHexTokens(darkSection),
  };
}

test("HERO_THEME light and dark hex tokens match hero.module.css", () => {
  const cssTokens = readHeroCssTokens();
  for (const mode of ["light", "dark"] as const) {
    const theme = HERO_THEME[mode];
    const css = cssTokens[mode];
    for (const [key, cssVar] of HERO_CSS_COLOR_VARS) {
      if (key === "paperSheen") continue; // paperSheen di CSS memakai rgba(...), bukan hex
      assert.equal(
        String(theme[key]).toLowerCase(),
        css[cssVar],
        `${mode}.${key} must match ${cssVar} in hero.module.css`,
      );
    }
  }
});

test("cardInk and cardMuted keep WCAG AA >= 4.5:1 against paper in light and dark modes", () => {
  for (const mode of ["light", "dark"] as const) {
    const theme = HERO_THEME[mode];
    const inkRatio = contrastRatio(theme.cardInk, theme.paper);
    const mutedRatio = contrastRatio(theme.cardMuted, theme.paper);
    assert.ok(inkRatio >= 4.5, `${mode} cardInk contrast ${inkRatio.toFixed(2)} < 4.5`);
    assert.ok(mutedRatio >= 4.5, `${mode} cardMuted contrast ${mutedRatio.toFixed(2)} < 4.5`);
  }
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

  for (const mode of ["light", "dark"] as const) {
    const theme = HERO_THEME[mode];
    const inkLum = relativeLuminance(theme.cardInk);
    const mutedLum = relativeLuminance(theme.cardMuted);

    for (const normal of normals) {
      const paperLum = litPaperLuminance(theme, normal, KEY_LIGHT_THREE);
      const inkContrast = contrastFromLuminance(inkLum, paperLum);
      const mutedContrast = contrastFromLuminance(mutedLum, paperLum);
      assert.ok(
        inkContrast >= 4.5,
        `${mode} lit cardInk contrast ${inkContrast.toFixed(2)} < 4.5 for normal=${normal.join(",")}`,
      );
      assert.ok(
        mutedContrast >= 4.5,
        `${mode} lit cardMuted contrast ${mutedContrast.toFixed(2)} < 4.5 for normal=${normal.join(",")}`,
      );
    }
  }
});

test("success keeps WCAG AA >= 4.5:1 against paper and lit paper across stage 2-3 card tilt", () => {
  const angles = [0, 7, 14].map((deg) => (deg * Math.PI) / 180);
  const normals = angles.map((ay) => [Math.sin(ay), 0, Math.cos(ay)] as const);

  for (const mode of ["light", "dark"] as const) {
    const theme = HERO_THEME[mode];
    const unlit = contrastRatio(theme.success, theme.paper);
    assert.ok(unlit >= 4.5, `${mode} success unlit contrast ${unlit.toFixed(2)} < 4.5`);

    const successLum = relativeLuminance(theme.success);
    for (const normal of normals) {
      const paperLum = litPaperLuminance(theme, normal, KEY_LIGHT_THREE);
      const litContrast = contrastFromLuminance(successLum, paperLum);
      assert.ok(
        litContrast >= 4.5,
        `${mode} lit success contrast ${litContrast.toFixed(2)} < 4.5 for normal=${normal.join(",")}`,
      );
    }
  }
});

test("AI chip inks, open pill ink, and Kopi Senja preview ink keep WCAG AA >= 4.5:1", () => {
  for (const mode of ["light", "dark"] as const) {
    const theme = HERO_THEME[mode];
    const aiRatio = contrastRatio(theme.aiInk, theme.aiBg);
    const confirmedRatio = contrastRatio(theme.aiConfirmedInk, theme.aiConfirmedBg);
    const pillRatio = contrastRatio(theme.successPillInk, theme.successPillBg);
    assert.ok(aiRatio >= 4.5, `${mode} aiInk contrast ${aiRatio.toFixed(2)} < 4.5`);
    assert.ok(confirmedRatio >= 4.5, `${mode} aiConfirmedInk contrast ${confirmedRatio.toFixed(2)} < 4.5`);
    assert.ok(pillRatio >= 4.5, `${mode} successPillInk contrast ${pillRatio.toFixed(2)} < 4.5`);
  }

  const previewTitleRatio = contrastRatio(PREVIEW_ART.ink, PREVIEW_ART.bg);
  assert.ok(previewTitleRatio >= 4.5, `Kopi Senja preview title contrast ${previewTitleRatio.toFixed(2)} < 4.5`);
});

test("stamper handle and rubber tokens are valid hex colors distinct from each other and papers", () => {
  for (const mode of ["light", "dark"] as const) {
    const theme = HERO_THEME[mode];
    for (const key of ["stampHandle", "stampRubber"] as const) {
      assert.match(theme[key], /^#[0-9a-f]{6}$/i, `${mode}.${key} must be a 6-digit hex color`);
      assert.notEqual(theme[key].toLowerCase(), theme.paper.toLowerCase());
      assert.notEqual(theme[key].toLowerCase(), theme.thermalPaper.toLowerCase());
    }
    assert.notEqual(theme.stampHandle.toLowerCase(), theme.stampRubber.toLowerCase());
  }
});

test("QRIS phone body, screen, and scan accent tokens are valid distinct hex colors with high scan contrast", () => {
  for (const mode of ["light", "dark"] as const) {
    const theme = HERO_THEME[mode];
    for (const key of ["phoneBody", "phoneScreen", "phoneScanAccent"] as const) {
      assert.match(theme[key], /^#[0-9a-f]{6}$/i, `${mode}.${key} must be a 6-digit hex color`);
      assert.notEqual(theme[key].toLowerCase(), theme.thermalPaper.toLowerCase());
    }
    assert.notEqual(theme.phoneBody.toLowerCase(), theme.phoneScreen.toLowerCase());
    assert.notEqual(theme.phoneScreen.toLowerCase(), theme.phoneScanAccent.toLowerCase());
    const scanContrast = contrastRatio(theme.phoneScanAccent, theme.phoneScreen);
    assert.ok(scanContrast >= 4.5, `${mode} phoneScanAccent contrast ${scanContrast.toFixed(2)} < 4.5`);
  }
});

test("HERO_THEME defines positive environmentIntensity that is lower in dark mode", () => {
  const light = HERO_THEME.light.environmentIntensity;
  const dark = HERO_THEME.dark.environmentIntensity;
  assert.ok(Number.isFinite(light) && light > 0 && light <= 1.5, `light environmentIntensity=${light}`);
  assert.ok(Number.isFinite(dark) && dark > 0 && dark <= 1.5, `dark environmentIntensity=${dark}`);
  assert.ok(dark < light, `dark (${dark}) must be lower than light (${light})`);
  assert.equal(readHeroTheme(null, false).environmentIntensity, light);
  assert.equal(readHeroTheme(null, true).environmentIntensity, dark);
});

test("hashThread tokens are valid hex colors in light and dark modes", () => {
  for (const mode of ["light", "dark"] as const) {
    assert.match(HERO_THEME[mode].hashThread, /^#[0-9a-f]{6}$/);
  }
});

test("dark desk tokens stay dark while paper remains white, and coffeeRing tokens stay subtle", () => {
  const light = HERO_THEME.light;
  const dark = HERO_THEME.dark;

  for (const key of ["deskBase", "deskGrain", "deskHighlight"] as const) {
    const darkLum = relativeLuminance(dark[key]);
    const lightLum = relativeLuminance(light[key]);
    assert.ok(darkLum < 0.05, `dark.${key} luminance ${darkLum.toFixed(4)} >= 0.05`);
    assert.ok(darkLum < lightLum, `dark.${key} must be darker than light.${key}`);
  }

  assert.equal(dark.paper.toLowerCase(), "#ffffff");
  assert.ok(
    relativeLuminance(dark.paper) > relativeLuminance(dark.deskBase) + 0.8,
    "dark.paper must stay much lighter than dark.deskBase",
  );

  for (const mode of ["light", "dark"] as const) {
    assert.match(HERO_THEME[mode].coffeeRing, /^#[0-9a-fA-F]{6}$/);
    const opacity = HERO_THEME[mode].coffeeRingOpacity;
    assert.ok(opacity > 0 && opacity <= 0.5, `${mode}.coffeeRingOpacity out of (0, 0.5]: ${opacity}`);
  }
});
