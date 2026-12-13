import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CONTRACT_STATUS_META, resolveContractViewMode } from "./contractModel.ts";
import { contrastRatio } from "../sealed-hero/three/theme.ts";

const DIR = dirname(fileURLToPath(import.meta.url));
const SHELL = readFileSync(join(DIR, "FreelancerProjectShell.tsx"), "utf8");
const CSS = readFileSync(join(DIR, "..", "..", "app", "globals.css"), "utf8");

function extractCssBlock(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  assert.ok(match, `globals.css missing rule for ${selector}`);
  return match[1];
}

function parseRootTokens(css: string): Record<string, string> {
  const rootBlock = extractCssBlock(css, ":root");
  const tokens: Record<string, string> = {};
  for (const [, name, value] of rootBlock.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    tokens[name] = value.trim();
  }
  return tokens;
}

const ROOT_TOKENS = parseRootTokens(CSS);

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c: number): number {
  const clamped = Math.min(1, Math.max(0, c));
  return clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

function hexToOklab(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const r = srgbToLinear(parseInt(clean.slice(0, 2), 16) / 255);
  const g = srgbToLinear(parseInt(clean.slice(2, 4), 16) / 255);
  const b = srgbToLinear(parseInt(clean.slice(4, 6), 16) / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToHex([L, a, b]: [number, number, number]): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((ch) => Math.round(linearToSrgb(ch) * 255).toString(16).padStart(2, "0"));
  return `#${rgb.join("")}`;
}

function resolveColorExpr(expr: string): string {
  const trimmed = expr.trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toLowerCase();

  const varMatch = trimmed.match(/^var\((--[a-z0-9-]+)\)$/i);
  if (varMatch) {
    const val = ROOT_TOKENS[varMatch[1]];
    assert.ok(val, `missing :root token ${varMatch[1]}`);
    return resolveColorExpr(val);
  }

  const mixMatch = trimmed.match(
    /^color-mix\(in oklab,\s*(.+?)\s+(\d+(?:\.\d+)?)%,\s*(.+)\)$/i,
  );
  assert.ok(mixMatch, `unsupported CSS color expression: ${expr}`);
  const t = Number(mixMatch[2]) / 100;
  const [L1, a1, b1] = hexToOklab(resolveColorExpr(mixMatch[1]));
  const [L2, a2, b2] = hexToOklab(resolveColorExpr(mixMatch[3]));
  return oklabToHex([
    t * L1 + (1 - t) * L2,
    t * a1 + (1 - t) * a2,
    t * b1 + (1 - t) * b2,
  ]);
}

function getCssProp(block: string, prop: string): string {
  const match = block.match(new RegExp(`(?:^|[;\\s])${prop}\\s*:\\s*([^;]+);`, "i"));
  assert.ok(match, `missing CSS property ${prop}`);
  return match[1].trim();
}

test("contract status badge is non-pill, covers all ContractStatus states, and passes WCAG AA contrast", () => {
  const statusSpanMatch = SHELL.match(
    /<span\s+data-status=\{contract\.status\}\s+className="([^"]+)"/,
  );
  assert.ok(statusSpanMatch, "FreelancerProjectShell must bind data-status={contract.status}");
  assert.ok(statusSpanMatch[1].includes("project-contract-status"));
  assert.doesNotMatch(statusSpanMatch[1], /\brounded-full\b/);

  assert.equal(CONTRACT_STATUS_META.draft.label, "Draft Kontrak");
  assert.equal(CONTRACT_STATUS_META.sent.label, "Menunggu Klien");
  assert.equal(CONTRACT_STATUS_META.approved.label, "Kontrak Terkunci");
  assert.equal(resolveContractViewMode("approved").isLocked, true);
  assert.equal(resolveContractViewMode("draft").isLocked, false);

  const baseBlock = extractCssBlock(CSS, ".project-contract-status");
  const radiusMatch = baseBlock.match(/border-radius:\s*(\d+)px/);
  assert.ok(radiusMatch && Number(radiusMatch[1]) <= 8);
  assert.match(baseBlock, /border:\s*1px\s+dashed\s+var\(--stage-brief-accent\)/);

  const draftFg = resolveColorExpr(getCssProp(baseBlock, "color"));
  const draftBg = resolveColorExpr(getCssProp(baseBlock, "background-color"));
  assert.ok(
    contrastRatio(draftFg, draftBg) >= 4.5,
    `draft contrast ${contrastRatio(draftFg, draftBg).toFixed(2)} must be >= 4.5:1`,
  );

  for (const [status, expectedVars] of [
    ["sent", ["--pending-amber-bg", "--pending-amber-text", "--pending-amber-border"]],
    ["approved", ["--verified-green-bg", "--verified-green-text", "--verified-green-border"]],
  ] as const) {
    const stateBlock = extractCssBlock(CSS, `.project-contract-status[data-status="${status}"]`);
    assert.match(stateBlock, /border-style:\s*solid/);
    for (const cssVar of expectedVars) {
      assert.ok(stateBlock.includes(cssVar), `${status} missing ${cssVar}`);
    }
    const fg = resolveColorExpr(getCssProp(stateBlock, "color"));
    const bg = resolveColorExpr(getCssProp(stateBlock, "background-color"));
    assert.ok(
      contrastRatio(fg, bg) >= 4.5,
      `${status} contrast ${contrastRatio(fg, bg).toFixed(2)} must be >= 4.5:1`,
    );
  }
});

test("Paket Bukti action uses 44px target, Signature Ink non-teal palette, focus ring, and >= 4.5:1 contrast", () => {
  const linkMatch = SHELL.match(
    /<Link\s+href=\{`\/projects\/\$\{project\.id\}\/evidence`\}\s+className="([^"]+)"[\s\S]*?>([\s\S]*?)<\/Link>/,
  );
  assert.ok(linkMatch, "FreelancerProjectShell must render Paket Bukti Link");
  assert.ok(linkMatch[1].includes("project-evidence-link"));
  assert.match(linkMatch[1], /\bh-11\b/);
  assert.match(linkMatch[2], /Paket Bukti/);
  assert.doesNotMatch(linkMatch[1], /158477|11786c|4ad0be/i);

  const baseBlock = extractCssBlock(CSS, ".project-evidence-link");
  assert.match(baseBlock, /var\(--stage-contract-accent\)/);
  assert.doesNotMatch(baseBlock, /158477|11786c|4ad0be/i);

  const hoverBlock = extractCssBlock(CSS, ".project-evidence-link:hover");
  const focusBlock = extractCssBlock(CSS, ".project-evidence-link:focus-visible");
  assert.match(focusBlock, /outline:\s*2px\s+solid\s+var\(--stage-contract-accent\)/);
  assert.match(focusBlock, /outline-offset:\s*2px/);

  const fg = resolveColorExpr(getCssProp(baseBlock, "color"));
  const baseBg = resolveColorExpr(getCssProp(baseBlock, "background-color"));
  const hoverBg = resolveColorExpr(getCssProp(hoverBlock, "background-color"));
  for (const [label, bg] of [["base", baseBg], ["hover", hoverBg]] as const) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(ratio >= 4.5, `Paket Bukti ${label} contrast ${ratio.toFixed(2)} must be >= 4.5:1`);
  }
});

test("Milestone & Tagihan card defines all spine classes, avoids #4ad0be text and escrow terms, and keeps >= 4.5:1 contrast", () => {
  const sectionMatch = SHELL.match(
    /<section\s+aria-labelledby="freelancer-milestones-heading"[\s\S]*?<\/section>/,
  );
  assert.ok(sectionMatch, "FreelancerProjectShell must render freelancer-milestones-heading section");
  const section = sectionMatch[0];

  assert.doesNotMatch(
    section,
    /\b(saldo|dompet|dana ditahan|cairkan dana)\b/i,
    "Milestone & Tagihan section must not contain escrow terminology",
  );

  const blocks: Record<string, string> = {};
  for (const cls of [
    "project-spine-milestones",
    "project-spine-milestones-header",
    "project-spine-milestones-title",
    "project-spine-milestones-sub",
    "project-spine-milestones-quota",
    "project-spine-milestones-item",
    "project-spine-milestones-index",
    "project-spine-milestones-note",
    "project-spine-milestones-note-icon",
  ]) {
    assert.ok(section.includes(cls), `section missing class ${cls}`);
    const block = extractCssBlock(CSS, `.${cls}`);
    blocks[cls] = block;
    assert.doesNotMatch(block, /(?:^|[;\s])color:[^;]*#4ad0be/i);
  }

  const headerBg = resolveColorExpr(getCssProp(blocks["project-spine-milestones-header"], "background-color"));
  const itemBg = resolveColorExpr(getCssProp(blocks["project-spine-milestones-item"], "background-color"));
  const indexBg = resolveColorExpr(getCssProp(blocks["project-spine-milestones-index"], "background-color"));
  const noteBg = resolveColorExpr(getCssProp(blocks["project-spine-milestones-note"], "background-color"));

  const pairs: Array<[string, string, string]> = [
    ["title on header", resolveColorExpr(getCssProp(blocks["project-spine-milestones-title"], "color")), headerBg],
    ["sub on header", resolveColorExpr(getCssProp(blocks["project-spine-milestones-sub"], "color")), headerBg],
    ["sub on item", resolveColorExpr(getCssProp(blocks["project-spine-milestones-sub"], "color")), itemBg],
    ["quota on header", resolveColorExpr(getCssProp(blocks["project-spine-milestones-quota"], "color")), headerBg],
    ["index on indexBg", resolveColorExpr(getCssProp(blocks["project-spine-milestones-index"], "color")), indexBg],
    ["note on noteBg", resolveColorExpr(getCssProp(blocks["project-spine-milestones-note"], "color")), noteBg],
  ];

  for (const [label, fg, bg] of pairs) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(ratio >= 4.5, `${label} (${fg} on ${bg}) contrast ${ratio.toFixed(2)} must be >= 4.5:1`);
  }
});
