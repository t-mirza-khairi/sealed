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
  penBody: string;
  penNib: string;
  /** Tinta stempel karet (Terkunci, Lunas) di atas kertas. */
  stampInk: string;
  cork: string;
  boardWood: string;
  pinHead: string;
  envelope: string;
  envelopeFlap: string;
  envelopeInner: string;
  stapleMetal: string;
  folder: string;
  folderBack: string;
  stampHandle: string;
  stampRubber: string;
  phoneBody: string;
  phoneScreen: string;
  phoneScanAccent: string;
  hashThread: string;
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
  environmentIntensity: number;
  shadowOpacity: number;
  /** Cahaya belakang tanpa bayangan yang memisahkan tepi kertas dari meja gelap. */
  rimLightIntensity: number;
  deskGrain: string;
  deskHighlight: string;
  coffeeRing: string;
  coffeeRingOpacity: number;
  paperSheenIntensity: number;
  paperBumpScale: number;
};

/** Mode gelap hanya meredupkan ruangan (meja, cahaya, bayangan, chip UI); benda fisik tetap berwarna seperti di siang hari. */
export const HERO_THEME = {
  light: {
    deskBase: "#f5f5f7",
    paper: "#ffffff",
    paperBorder: "#d2d2d7",
    paperEdge: "#e5e5ea",
    paperEdgeDeep: "#aaaaaa",
    paperSheen: "#ffffff",
    cardInk: "#1d1d1f",
    cardMuted: "#48484d",
    signatureInk: "#0051a8",
    penBody: "#1e293b",
    penNib: "#85683d",
    stampInk: "#0051a8",
    cork: "#c4935c",
    boardWood: "#8a6440",
    pinHead: "#b3261e",
    envelope: "#dcc49c",
    envelopeFlap: "#d3b98d",
    envelopeInner: "#bd9f70",
    stapleMetal: "#7d848c",
    folder: "#bccde3",
    folderBack: "#a7bbd6",
    stampHandle: "#6e472b",
    stampRubber: "#7a2e2e",
    phoneBody: "#2c2c2e",
    phoneScreen: "#141820",
    phoneScanAccent: "#30d158",
    hashThread: "#007aff",
    thermalPaper: "#fbfbfd",
    thermalEdge: "#d2d2d7",
    thermalInk: "#1d1d1f",
    thermalMuted: "#48484d",
    shadow: "#1d1d1f",
    success: "#3b6d11",
    successDeep: "#27500a",
    successBorder: "#3b6d11",
    successPillBg: "#3b6d11",
    successPillBorder: "#27500a",
    successPillInk: "#ffffff",
    aiBg: "#ffffff",
    aiBorder: "#007aff",
    aiInk: "#0066cc",
    aiConfirmedBg: "#0062cc",
    aiConfirmedBorder: "#004c99",
    aiConfirmedInk: "#ffffff",
    ambientIntensity: 2.05,
    keyLightIntensity: 2.05,
    keyLightColor: "#ffffff",
    environmentIntensity: 0.9,
    shadowOpacity: 0.26,
    rimLightIntensity: 0,
    deskGrain: "#b8afa3",
    deskHighlight: "#ffffff",
    coffeeRing: "#7a5233",
    coffeeRingOpacity: 0.24,
    paperSheenIntensity: 0.45,
    paperBumpScale: 0.008,
  },
  dark: {
    deskBase: "#1d1d1f",
    paper: "#ffffff",
    paperBorder: "#d2d2d7",
    paperEdge: "#e5e5ea",
    paperEdgeDeep: "#aaaaaa",
    paperSheen: "#ffffff",
    cardInk: "#1d1d1f",
    cardMuted: "#48484d",
    signatureInk: "#0051a8",
    penBody: "#1e293b",
    penNib: "#85683d",
    stampInk: "#0051a8",
    cork: "#c4935c",
    boardWood: "#8a6440",
    pinHead: "#b3261e",
    envelope: "#dcc49c",
    envelopeFlap: "#d3b98d",
    envelopeInner: "#bd9f70",
    stapleMetal: "#7d848c",
    folder: "#bccde3",
    folderBack: "#a7bbd6",
    stampHandle: "#6e472b",
    stampRubber: "#7a2e2e",
    phoneBody: "#2c2c2e",
    phoneScreen: "#141820",
    phoneScanAccent: "#30d158",
    hashThread: "#0a84ff",
    thermalPaper: "#fbfbfd",
    thermalEdge: "#d2d2d7",
    thermalInk: "#1d1d1f",
    thermalMuted: "#48484d",
    shadow: "#000000",
    success: "#3b6d11",
    successDeep: "#27500a",
    successBorder: "#3b6d11",
    successPillBg: "#3b6d11",
    successPillBorder: "#27500a",
    successPillInk: "#ffffff",
    aiBg: "#2c2c2e",
    aiBorder: "#0a84ff",
    aiInk: "#64a8ff",
    aiConfirmedBg: "#0062cc",
    aiConfirmedBorder: "#004c99",
    aiConfirmedInk: "#ffffff",
    ambientIntensity: 2.0,
    keyLightIntensity: 2.3,
    keyLightColor: "#ffffff",
    environmentIntensity: 0.55,
    shadowOpacity: 0.42,
    rimLightIntensity: 0.9,
    deskGrain: "#0e0e10",
    deskHighlight: "#343230",
    coffeeRing: "#8c623d",
    coffeeRingOpacity: 0.28,
    paperSheenIntensity: 0.35,
    paperBumpScale: 0.009,
  },
} as const satisfies { light: HeroTheme; dark: HeroTheme };

export const HERO_CSS_COLOR_VARS = [
  ["deskBase", "--hero-desk-base"],
  ["deskGrain", "--hero-desk-grain"],
  ["deskHighlight", "--hero-desk-highlight"],
  ["coffeeRing", "--hero-coffee-ring"],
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
  ["hashThread", "--hero-hash-thread"],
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
