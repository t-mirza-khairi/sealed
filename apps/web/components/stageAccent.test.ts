import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  STAGE_ACCENTS,
  STAGE_KEYS,
  getBillingStageTone,
  type StageKey,
} from "./stageAccent.ts";
import { contrastRatio } from "./sealed-hero/three/theme.ts";

const APP_DIR = dirname(fileURLToPath(import.meta.url));
const GLOBALS_CSS_PATH = join(APP_DIR, "..", "app", "globals.css");
const DESIGN_MD_PATH = join(APP_DIR, "..", "..", "..", "DESIGN.md");

const INK_PRIMARY = "#1d1d1f";
const INK_MUTED = "#6e6e73";

test("STAGE_ACCENTS defines all 6 workflow stages with non-empty text labels and palette hexes", () => {
  const expected: StageKey[] = [
    "brief",
    "offer",
    "contract",
    "preview",
    "billing",
    "evidence",
  ];
  assert.deepEqual(STAGE_KEYS, expected);

  for (const key of expected) {
    const stage = STAGE_ACCENTS[key];
    assert.ok(stage.label.trim().length > 0, `${key} must have a visible text label`);
    assert.match(stage.accentHex, /^#[0-9a-f]{6}$/);
    assert.ok(stage.accentBorderClass.length > 0);
  }

  assert.equal(STAGE_ACCENTS.brief.accentHex, "#c4935c");
  assert.equal(STAGE_ACCENTS.offer.accentHex, "#dcc49c");
  assert.equal(STAGE_ACCENTS.contract.accentHex, "#0051a8");
  assert.equal(STAGE_ACCENTS.preview.accentHex, "#11786c");
  assert.equal(STAGE_ACCENTS.evidence.accentHex, "#bccde3");
});

test("stage header tints keep >= 4.5:1 WCAG AA contrast for primary, muted, and stage inks", () => {
  const briefTint = STAGE_ACCENTS.brief.tintHex;
  const contractTint = STAGE_ACCENTS.contract.tintHex;
  const evidenceTint = STAGE_ACCENTS.evidence.tintHex;

  assert.ok(briefTint && contractTint && evidenceTint);

  for (const [name, bg] of [
    ["brief", briefTint],
    ["contract", contractTint],
    ["evidence", evidenceTint],
  ] as const) {
    assert.ok(
      contrastRatio(INK_PRIMARY, bg) >= 4.5,
      `${name} tint ${bg} must keep >= 4.5:1 for ink-primary`,
    );
    assert.ok(
      contrastRatio(INK_MUTED, bg) >= 4.5,
      `${name} tint ${bg} must keep >= 4.5:1 for ink-muted (got ${contrastRatio(INK_MUTED, bg).toFixed(2)})`,
    );
  }

  assert.ok(
    contrastRatio(STAGE_ACCENTS.contract.accentHex, contractTint) >= 4.5,
    "signature-ink must keep >= 4.5:1 against contract tint",
  );
  assert.ok(
    contrastRatio(STAGE_ACCENTS.preview.accentHex, "#ffffff") >= 4.5,
    "ai-ink must keep >= 4.5:1 against paper-white",
  );
});

test("getBillingStageTone distinguishes none, unpaid (pending-amber), and paid (verified-green)", () => {
  const none = getBillingStageTone("none");
  const unpaid = getBillingStageTone("unpaid");
  const paid = getBillingStageTone("paid");

  assert.equal(none.statusLabel, "Belum terbit");
  assert.doesNotMatch(none.badgeClass, /pending-amber|verified-green/);

  assert.match(unpaid.badgeClass, /pending-amber/);
  assert.match(unpaid.accentBorderClass, /pending-amber/);
  assert.equal(unpaid.statusLabel, "Belum lunas");

  assert.match(paid.badgeClass, /verified-green/);
  assert.match(paid.accentBorderClass, /verified-green/);
  assert.equal(paid.statusLabel, "Lunas");
});

test("globals.css and DESIGN.md declare all stage tokens and measured contrast notes", () => {
  const globalsCss = readFileSync(GLOBALS_CSS_PATH, "utf8");
  const designMd = readFileSync(DESIGN_MD_PATH, "utf8");

  const requiredVars = [
    "--stage-brief-accent",
    "--stage-brief-tint",
    "--stage-offer-border",
    "--stage-contract-accent",
    "--stage-contract-tint",
    "--stage-preview-accent",
    "--stage-evidence-accent",
    "--stage-evidence-tint",
    "--verified-green-bg",
    "--verified-green-text",
    "--verified-green-border",
  ];

  for (const cssVar of requiredVars) {
    assert.ok(globalsCss.includes(cssVar), `globals.css missing ${cssVar}`);
    assert.ok(
      globalsCss.includes(`--color-${cssVar.slice(2)}`),
      `globals.css @theme missing --color-${cssVar.slice(2)}`,
    );
  }

  assert.ok(designMd.includes(STAGE_ACCENTS.brief.tintHex!), "DESIGN.md missing brief tint hex");
  assert.ok(
    designMd.includes(STAGE_ACCENTS.contract.tintHex!),
    "DESIGN.md missing contract tint hex",
  );
  assert.ok(
    designMd.includes(STAGE_ACCENTS.evidence.tintHex!),
    "DESIGN.md missing evidence tint hex",
  );
  assert.match(designMd, /4,5[0-9]:1|4\.5[0-9]:1|4,58:1|4,59:1|4,68:1/);
});

test("globals.css uses explicit dashboard module classes instead of implicit ARIA attribute selectors", () => {
  const globalsCss = readFileSync(GLOBALS_CSS_PATH, "utf8");

  assert.doesNotMatch(globalsCss, /aria-label="Ringkasan angka utama"/);
  assert.doesNotMatch(globalsCss, /aria-labelledby="card-/);
  assert.doesNotMatch(globalsCss, /\.dashboard-type h2\s*\{[^}]*!important/);
  assert.doesNotMatch(globalsCss, /background-color:\s*#4ad0be\s*!important/);

  for (const cls of [
    ".dashboard-kpi-strip",
    ".dashboard-kpi-card",
    ".dashboard-kpi-bar-fill",
    ".dashboard-projects-panel",
    ".dashboard-card",
    ".dashboard-card-calm",
    ".dashboard-card-title",
  ]) {
    assert.ok(globalsCss.includes(cls), `globals.css missing explicit class ${cls}`);
  }
});
