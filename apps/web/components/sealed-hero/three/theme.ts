import type { Vec3 } from "../pose.ts";

export type HeroTheme = {
  deskBase: string;
  paper: string;
  paperBorder: string;
  paperEdge: string;
  paperEdgeDeep: string;
  paperSheen: string;
  cardInk: string;
  cardMuted: string;
  signatureInk: string;
  cork: string;
  boardWood: string;
  pinHead: string;
  envelope: string;
  envelopeFlap: string;
  envelopeInner: string;
  stapleMetal: string;
  stampHandle: string;
  stampRubber: string;
  thermalPaper: string;
  thermalEdge: string;
  thermalInk: string;
  thermalMuted: string;
  shadow: string;
  success: string;
  successDeep: string;
  successBorder: string;
  successPillBg: string;
  successPillBorder: string;
  successPillInk: string;
  aiBg: string;
  aiBorder: string;
  aiInk: string;
  aiConfirmedBg: string;
  aiConfirmedBorder: string;
  aiConfirmedInk: string;
  ambientIntensity: number;
  keyLightIntensity: number;
  keyLightColor: string;
  shadowOpacity: number;
  paperSheenIntensity: number;
  paperBumpScale: number;
};

export const HERO_THEME = {
  light: {
    deskBase: "#e8e2d8",
    paper: "#fcfbf8",
    paperBorder: "#d9d1c5",
    paperEdge: "#ddd5c9",
    paperEdgeDeep: "#c4bab0",
    paperSheen: "#fffdf8",
    cardInk: "#1c1917",
    cardMuted: "#575049",
    signatureInk: "#1e3a8a",
    cork: "#c4935c",
    boardWood: "#8a6440",
    pinHead: "#b3261e",
    envelope: "#dcc49c",
    envelopeFlap: "#d3b98d",
    envelopeInner: "#bd9f70",
    stapleMetal: "#7d848c",
    stampHandle: "#6e472b",
    stampRubber: "#7a2e2e",
    thermalPaper: "#f6f9fd",
    thermalEdge: "#d3dde8",
    thermalInk: "#1b2027",
    thermalMuted: "#48515e",
    shadow: "#2b2219",
    success: "#3b6d11",
    successDeep: "#27500a",
    successBorder: "#3b6d11",
    successPillBg: "#eaf3de",
    successPillBorder: "#97c459",
    successPillInk: "#27500a",
    aiBg: "#fcfbf8",
    aiBorder: "#7f77dd",
    aiInk: "#534ab7",
    aiConfirmedBg: "#eeedfe",
    aiConfirmedBorder: "#afa9ec",
    aiConfirmedInk: "#3c3489",
    ambientIntensity: 2.05,
    keyLightIntensity: 2.05,
    keyLightColor: "#fffaf0",
    shadowOpacity: 0.26,
    paperSheenIntensity: 0.45,
    paperBumpScale: 0.008,
  },
  dark: {
    deskBase: "#141210",
    paper: "#24201c",
    paperBorder: "#403932",
    paperEdge: "#1a1714",
    paperEdgeDeep: "#0e0c0a",
    paperSheen: "#ffeed6",
    cardInk: "#f5f0e8",
    cardMuted: "#c2b8ac",
    signatureInk: "#a9bdf5",
    cork: "#6e4f33",
    boardWood: "#4a3626",
    pinHead: "#f0776c",
    envelope: "#55452f",
    envelopeFlap: "#4b3d2a",
    envelopeInner: "#665339",
    stapleMetal: "#b4bac2",
    stampHandle: "#8f6342",
    stampRubber: "#a84a48",
    thermalPaper: "#2a303a",
    thermalEdge: "#465160",
    thermalInk: "#eef4fb",
    thermalMuted: "#bcc8d6",
    shadow: "#000000",
    success: "#8ec657",
    successDeep: "#a6d972",
    successBorder: "#7cb342",
    successPillBg: "#1e2f14",
    successPillBorder: "#5a8c2e",
    successPillInk: "#bce38b",
    aiBg: "#24201c",
    aiBorder: "#9b94ea",
    aiInk: "#c4bff8",
    aiConfirmedBg: "#2b2754",
    aiConfirmedBorder: "#7f77dd",
    aiConfirmedInk: "#ddd9fc",
    ambientIntensity: 1.55,
    keyLightIntensity: 2.45,
    keyLightColor: "#ffead0",
    shadowOpacity: 0.58,
    paperSheenIntensity: 0.35,
    paperBumpScale: 0.009,
  },
} as const satisfies { light: HeroTheme; dark: HeroTheme };

export const HERO_CSS_COLOR_VARS = [
  ["deskBase", "--hero-desk-base"],
  ["paper", "--hero-paper"],
  ["paperBorder", "--hero-paper-border"],
  ["paperEdge", "--hero-paper-edge"],
  ["paperEdgeDeep", "--hero-paper-edge-deep"],
  ["paperSheen", "--hero-paper-sheen"],
  ["cardInk", "--hero-card-ink"],
  ["cardMuted", "--hero-card-muted"],
  ["envelope", "--hero-envelope"],
  ["envelopeFlap", "--hero-envelope-flap"],
  ["envelopeInner", "--hero-envelope-inner"],
  ["shadow", "--hero-shadow-color"],
  ["thermalPaper", "--hero-thermal-paper"],
  ["thermalEdge", "--hero-thermal-edge"],
  ["thermalInk", "--hero-thermal-ink"],
  ["thermalMuted", "--hero-thermal-muted"],
  ["success", "--hero-success"],
  ["successDeep", "--hero-success-deep"],
  ["successBorder", "--hero-success-border"],
  ["successPillBg", "--hero-success-pill-bg"],
  ["successPillBorder", "--hero-success-pill-border"],
  ["successPillInk", "--hero-success-pill-ink"],
  ["aiBg", "--hero-ai-bg"],
  ["aiBorder", "--hero-ai-border"],
  ["aiInk", "--hero-ai-ink"],
  ["aiConfirmedBg", "--hero-ai-confirmed-bg"],
  ["aiConfirmedBorder", "--hero-ai-confirmed-border"],
  ["aiConfirmedInk", "--hero-ai-confirmed-ink"],
] as const;

function parseCssColorToHex(value: string): string | null {
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  const rgb = trimmed.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (!rgb) return null;
  const hex = [rgb[1], rgb[2], rgb[3]]
    .map((n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, "0"))
    .join("");
  return `#${hex}`;
}

/** Baca token `--hero-*` langsung dari `.hero` agar JS dan CSS selalu serempak, dengan fallback ke `HERO_THEME`. */
export function readHeroTheme(el: HTMLElement | null, dark: boolean): HeroTheme {
  const base: HeroTheme = { ...HERO_THEME[dark ? "dark" : "light"] };
  if (!el || typeof getComputedStyle !== "function") return base;
  const cs = getComputedStyle(el);
  for (const [key, cssVar] of HERO_CSS_COLOR_VARS) {
    const parsed = parseCssColorToHex(cs.getPropertyValue(cssVar));
    if (parsed) base[key] = parsed;
  }
  return base;
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function parseHexLinear(hex: string): readonly [number, number, number] {
  const clean = hex.replace("#", "");
  const r = srgbToLinear(parseInt(clean.slice(0, 2), 16) / 255);
  const g = srgbToLinear(parseInt(clean.slice(2, 4), 16) / 255);
  const b = srgbToLinear(parseInt(clean.slice(4, 6), 16) / 255);
  return [r, g, b];
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexLinear(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastFromLuminance(l1: number, l2: number): number {
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function contrastRatio(fgHex: string, bgHex: string): number {
  return contrastFromLuminance(relativeLuminance(fgHex), relativeLuminance(bgHex));
}

function neutralToneMap(r: number, g: number, b: number): readonly [number, number, number] {
  const startCompression = 0.8 - 0.04;
  const desaturation = 0.15;
  const x = Math.min(r, g, b);
  const offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  let cr = Math.max(0, r - offset);
  let cg = Math.max(0, g - offset);
  let cb = Math.max(0, b - offset);
  const peak = Math.max(cr, cg, cb);
  if (peak < startCompression) return [cr, cg, cb];
  const d = 1 - startCompression;
  const newPeak = 1 - (d * d) / (peak + d - startCompression);
  const scale = newPeak / peak;
  cr *= scale;
  cg *= scale;
  cb *= scale;
  const desat = 1 - 1 / (desaturation * (peak - newPeak) + 1);
  return [
    cr + (newPeak - cr) * desat,
    cg + (newPeak - cg) * desat,
    cb + (newPeak - cb) * desat,
  ];
}

/** Estimasi luminansi kertas yang diterangi ambient + directional light melalui NeutralToneMapping. */
export function litPaperLuminance(theme: HeroTheme, normal: Vec3, lightDir: Vec3, surface = theme.paper): number {
  const [ar, ag, ab] = parseHexLinear(surface);
  const [lr, lg, lb] = parseHexLinear(theme.keyLightColor);
  const dotNL = Math.max(0, normal[0] * lightDir[0] + normal[1] * lightDir[1] + normal[2] * lightDir[2]);
  const r = (ar * (theme.ambientIntensity + theme.keyLightIntensity * lr * dotNL)) / Math.PI;
  const g = (ag * (theme.ambientIntensity + theme.keyLightIntensity * lg * dotNL)) / Math.PI;
  const b = (ab * (theme.ambientIntensity + theme.keyLightIntensity * lb * dotNL)) / Math.PI;
  const [tr, tg, tb] = neutralToneMap(r, g, b);
  return 0.2126 * tr + 0.7152 * tg + 0.0722 * tb;
}
