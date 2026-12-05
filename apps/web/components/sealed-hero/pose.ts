import { RANGES as R, at, clamp01, lerp, sg, type Range } from "./timeline.ts";

const K = 1 / Math.sqrt(3);
/** Arah key light tunggal dari kiri atas (vektor satuan menuju sumber cahaya). */
export const KEY_LIGHT = { x: -K, y: -K, z: K } as const;
const LIGHT_DIR = { x: -KEY_LIGHT.x / KEY_LIGHT.z, y: -KEY_LIGHT.y / KEY_LIGHT.z } as const;
const CAMERA_BASE_TILT_X = 12;
const MAX_SHEEN_SHIFT_PCT = 28;

export type PoseVariant = "desktop" | "mobile" | "reduced";

export type ShadowPose = {
  offsetX: number;
  offsetY: number;
  blur: number;
  spread: number;
  opacity: number;
  contactOpacity: number;
};

export type ElementPose = {
  x: number;
  y: number;
  z: number;
  rotateX: number;
  rotateY: number;
  rotateZ: number;
  scale: number;
  opacity: number;
  blur: number;
  shadow: ShadowPose;
};

export type OfferPose = ElementPose & { ringOpacity: number };

export type CameraPose = {
  x: number;
  y: number;
  z: number;
  rotateX: number;
  rotateY: number;
};

export type SealState = "intact" | "cracking" | "shattering" | "broken";

export type SealPose = {
  state: SealState;
  crack: number;
  open: number;
  opacity: number;
  lockOpacity: number;
  residueOpacity: number;
  shadow: ShadowPose;
  fragments: readonly ElementPose[];
};

export type ScenePose = {
  camera: CameraPose;
  hint: { opacity: number };
  brief: ElementPose;
  offers: readonly [OfferPose, OfferPose, OfferPose];
  contract: ElementPose;
  contractStamp: ElementPose;
  addendum: ElementPose & { approvedOpacity: number };
  preview: ElementPose;
  watermark: { opacity: number; blur: number };
  openPill: ElementPose;
  pin: ElementPose;
  aiChip: ElementPose;
  confirmedChip: ElementPose;
  seal: SealPose;
  invoice: ElementPose;
  invoiceStamp: ElementPose;
  evidence: ElementPose;
};

/** Bayangan berlapis kartu yang dihitung dari z dan arah KEY_LIGHT, plus contact shadow saat menyentuh meja (z ≈ 0). */
function shadowForZ(z: number): ShadowPose {
  const h = Math.max(0, z);
  const shift = 2.5 + h * 0.2;
  return {
    offsetX: shift * LIGHT_DIR.x,
    offsetY: shift * LIGHT_DIR.y,
    blur: 6 + h * 0.26,
    spread: h * 0.08,
    opacity: 0.24 / (1 + h / 120),
    contactOpacity: clamp01(1 - Math.abs(z) / 24),
  };
}

/** Blur depth-of-field palsu 1–3px hanya untuk benda jauh di belakang fokus (z < -80). */
function dofBlurForZ(z: number): number {
  return z < -80 ? lerp(1, 3, clamp01((-80 - z) / 80)) : 0;
}

function element(overrides: Partial<ElementPose>): ElementPose {
  const z = overrides.z ?? 0;
  return {
    x: 0,
    y: 0,
    z,
    rotateX: 0,
    rotateY: 0,
    rotateZ: 0,
    scale: 1,
    opacity: 1,
    blur: dofBlurForZ(z),
    shadow: shadowForZ(z),
    ...overrides,
  };
}

/** Bayangan jatuh dari ketinggian z: makin tinggi makin jauh dari cahaya, lebar, kabur, dan tipis. */
function shadowFromZ(z: number, visible: number): ShadowPose {
  const h = Math.max(0, z);
  return {
    offsetX: LIGHT_DIR.x * h * 0.25,
    offsetY: LIGHT_DIR.y * h * 0.25,
    blur: 1 + h * 0.08,
    spread: h * 0.05,
    opacity: visible * lerp(0.45, 0.12, clamp01(h / 260)),
    contactOpacity: clamp01(1 - Math.abs(z) / 24),
  };
}

function offerPose(p: number, picked: boolean): OfferPose {
  const i = at(p, R.offers.in);
  const pick = picked ? at(p, R.offers.pick) : 0;
  const out = at(p, picked ? R.offers.pickedOut : R.offers.othersOut);
  return {
    ...element({
      y: lerp(70, 0, i),
      z: picked ? lerp(0, 30, pick) - lerp(0, 120, out) : 0,
      scale: picked ? lerp(1, 1.08, pick) : 1,
      opacity: i * (1 - out),
    }),
    ringOpacity: pick,
  };
}

type ShardMotion = { vx: number; vy: number; vz: number; rx: number; ry: number; rz: number };

const SEAL_GRAVITY = 130;
const SEAL_SHARDS: readonly ShardMotion[] = [
  { vx: 26, vy: -30, vz: 44, rx: 145, ry: -110, rz: 48 },   // 0: atas
  { vx: 76, vy: -8, vz: 34, rx: -95, ry: 165, rz: 62 },    // 1: kanan atas
  { vx: 54, vy: 28, vz: 28, rx: -130, ry: 120, rz: 74 },   // 2: kanan bawah
  { vx: -46, vy: 32, vz: 38, rx: 120, ry: -135, rz: -68 }, // 3: kiri bawah
  { vx: -74, vy: -6, vz: 30, rx: -105, ry: -160, rz: -56 },// 4: kiri
  { vx: -38, vy: -26, vz: 48, rx: 155, ry: 105, rz: -44 }, // 5: kiri atas
];

function waxShadow(z: number, opacity: number): ShadowPose {
  const h = Math.max(0, 4 + z);
  return {
    offsetX: -KEY_LIGHT.x * h * 0.45,
    offsetY: -KEY_LIGHT.y * h * 0.45,
    blur: 2 + h * 0.25,
    spread: 0,
    opacity: opacity * Math.max(0.08, 0.42 - h * 0.005),
    contactOpacity: 0,
  };
}

function sealFragments(shattered: boolean, u: number): readonly ElementPose[] {
  if (!shattered) return SEAL_SHARDS.map(() => element({ opacity: 0 }));

  const fragOpacity = 1 - sg(u, 0.25, 1);

  return SEAL_SHARDS.map((s) => {
    const z = s.vz * (u - 0.35 * u * u);
    return element({
      x: s.vx * u,
      y: s.vy * u + 0.5 * SEAL_GRAVITY * u * u,
      z,
      rotateX: s.rx * u,
      rotateY: s.ry * u,
      rotateZ: s.rz * u,
      scale: lerp(1, 0.84, u),
      opacity: fragOpacity,
      shadow: waxShadow(z, fragOpacity),
    });
  });
}

/** Lebar jendela hantaman stempel (dalam p) di kedua sisi momen hantaman. */
const IMPACT_WINDOW = 0.012;

/** 1 tepat saat stempel menghantam (akhir rentangnya), turun halus ke 0 di tepi jendela. */
const impactAt = (p: number, [, hitAt]: Range) => 1 - sg(Math.abs(p - hitAt), 0, IMPACT_WINDOW);

/** Turunnya kartu (px) akibat hantaman: 2px tepat saat stempel mendarat, memantul sedikit ke atas, lalu diam. */
function dipAt(p: number, [, hitAt]: Range): number {
  const u = (p - hitAt) / IMPACT_WINDOW;
  if (u < 0 || u >= 1) return 0;
  return 2 * Math.cos(1.5 * Math.PI * u) * (1 - u);
}

const PIN_REST_Z = 6;
// Bagian rentang drop: jatuh sampai PIN_LAND, pantulan sampai PIN_SETTLE, lalu diam.
const PIN_LAND = 0.65;
const PIN_SETTLE = 0.9;

/** Jatuh dipercepat gravitasi, lalu dua pantulan teredam yang selesai sebelum ujung rentang. */
function pinZ(p: number): number {
  const [a, b] = R.pin.drop;
  const u = clamp01((p - a) / (b - a));
  if (u < PIN_LAND) return lerp(260, PIN_REST_Z, (u / PIN_LAND) ** 2);
  const v = clamp01((u - PIN_LAND) / (PIN_SETTLE - PIN_LAND));
  return PIN_REST_Z + 12 * Math.abs(Math.sin(2 * Math.PI * v)) * (1 - v) ** 2;
}

function pinPose(p: number): ElementPose {
  const z = pinZ(p);
  const opacity = Math.min(clamp01(at(p, R.pin.drop) * 4), 1 - at(p, R.pin.out));
  return element({ z, rotateZ: -45, opacity, shadow: shadowFromZ(z, opacity) });
}

/** Hitung pose seluruh elemen adegan pada progress p (0–1). */
export function poseAt(p: number, variant: PoseVariant = "desktop"): ScenePose {
  // shortcut: varian mobile dan reduced mengikuti desktop sampai #36 dan #42
  void variant;

  const briefIn = at(p, R.brief.in);
  const briefOut = at(p, R.brief.out);

  const contractIn = at(p, R.contract.in);
  const contractBack = at(p, R.contract.aside);
  const contractStamp = at(p, R.contract.stamp);
  const contractHit = impactAt(p, R.contract.stamp);
  const contractDip = dipAt(p, R.contract.stamp);

  const addendumIn = at(p, R.addendum.in);
  const previewIn = at(p, R.preview.in);
  const openPillIn = at(p, R.openPill.in);
  const aiIn = at(p, R.aiChip.in);
  const confirmedIn = at(p, R.confirmedChip.in);

  const crack = at(p, R.seal.crack);
  const open = at(p, R.seal.open);
  const lockOut = at(p, R.seal.lockOut);
  const sealState: SealState =
    open >= 1 ? "broken" : crack >= 1 ? "shattering" : p >= R.seal.crack[0] ? "cracking" : "intact";
  const shattered = p >= R.seal.crack[1];
  const shatter = clamp01((p - R.seal.crack[1]) / (R.seal.open[1] - R.seal.crack[1]));
  const sealOpacity = shattered ? 0 : 1;
  const residueOpacity = shattered ? Math.min(1, shatter * 3) : 0;

  const invoiceFlip = at(p, R.invoice.flip);
  const invoiceStamp = at(p, R.invoice.stamp);
  const invoiceHit = impactAt(p, R.invoice.stamp);
  const invoiceDip = dipAt(p, R.invoice.stamp);
  const evidenceIn = at(p, R.evidence.in);

  return {
    camera: {
      x: 0,
      y: lerp(0, -40, at(p, R.camera.lift)),
      z: 0,
      rotateX: lerp(18, 6, p),
      rotateY: lerp(-26, -6, p),
    },
    hint: { opacity: 1 - at(p, R.hint.out) },
    brief: element({
      y: lerp(30, 0, briefIn),
      z: lerp(-120, 0, briefIn) + lerp(0, -160, briefOut),
      opacity: briefIn * (1 - briefOut),
    }),
    offers: [offerPose(p, false), offerPose(p, true), offerPose(p, false)],
    contract: element({
      x: lerp(0, -190, contractBack),
      y: contractDip,
      z: lerp(-80, 0, contractIn) + lerp(0, -110, contractBack),
      rotateY: lerp(0, 14, contractBack),
      scale: lerp(0.9, 1, contractIn) * lerp(1, 0.72, contractBack),
      opacity: contractIn * lerp(1, 0.9, contractBack),
    }),
    contractStamp: element({
      rotateZ: -6,
      scale: lerp(1.8, 1, contractStamp),
      opacity: contractStamp,
      blur: 1.5 * contractHit,
    }),
    addendum: {
      ...element({
        x: lerp(100, 0, addendumIn),
        z: -50,
        opacity: addendumIn,
      }),
      approvedOpacity: at(p, R.addendum.approved),
    },
    preview: element({
      z: lerp(-220, 0, previewIn) + lerp(0, 20, at(p, R.preview.forward)),
      opacity: previewIn,
    }),
    watermark: {
      opacity: lerp(0.28, 0, at(p, R.watermark.fade)),
      blur: lerp(0, 3, at(p, R.watermark.fade)),
    },
    openPill: element({
      y: lerp(10, 0, openPillIn),
      z: 60,
      opacity: openPillIn * (1 - at(p, R.openPill.out)),
    }),
    pin: pinPose(p),
    aiChip: element({
      z: lerp(70, 30, aiIn),
      scale: lerp(0.6, 1, aiIn),
      opacity: aiIn * (1 - confirmedIn),
    }),
    confirmedChip: element({
      z: 30,
      scale: lerp(1.15, 1, confirmedIn),
      opacity: confirmedIn * (1 - at(p, R.confirmedChip.out)),
    }),
    seal: {
      state: sealState,
      crack,
      open,
      opacity: sealOpacity,
      lockOpacity: 1 - lockOut,
      residueOpacity,
      shadow: waxShadow(0, sealOpacity),
      fragments: sealFragments(shattered, shatter),
    },
    invoice: element({
      y: invoiceDip,
      z: 90,
      rotateY: lerp(180, 0, invoiceFlip),
      opacity: invoiceFlip > 0 ? 1 : 0,
    }),
    invoiceStamp: element({
      rotateZ: -12,
      scale: lerp(2, 1, invoiceStamp),
      opacity: invoiceStamp,
      blur: 1.5 * invoiceHit,
    }),
    evidence: element({
      y: lerp(60, 0, evidenceIn),
      z: lerp(-40, 70, evidenceIn),
      opacity: evidenceIn,
    }),
  };
}

export function toTransform(e: ElementPose): string {
  return `translate3d(${e.x}px, ${e.y}px, ${e.z}px) rotateX(${e.rotateX}deg) rotateY(${e.rotateY}deg) rotateZ(${e.rotateZ}deg) scale(${e.scale})`;
}

export function toDofFilter(e: ElementPose): string {
  if (e.blur <= 0) return "none";
  const contrast = lerp(1, 0.86, clamp01(e.blur / 3));
  return `blur(${e.blur.toFixed(2)}px) contrast(${contrast.toFixed(2)})`;
}

export function toShadowTransform(s: ShadowPose): string {
  return `translate3d(${s.offsetX.toFixed(1)}px, ${s.offsetY.toFixed(1)}px, -4px) scale(${(1 + s.spread / 120).toFixed(3)})`;
}

export function toShadowFilter(s: ShadowPose): string {
  return `blur(${s.blur.toFixed(1)}px)`;
}

export function toSheenTransform(e: ElementPose, c: CameraPose): string {
  const rx = c.rotateX + e.rotateX;
  const ry = c.rotateY + e.rotateY;
  const normRy = ((((ry + 180) % 360) + 360) % 360) - 180;
  // Geser kilap relatif terhadap kemiringan rata-rata kamera (12°) dan batasi agar tepi gradien tetap di dalam kartu.
  const tx = Math.max(-MAX_SHEEN_SHIFT_PCT, Math.min(MAX_SHEEN_SHIFT_PCT, normRy * 0.6));
  const ty = Math.max(-MAX_SHEEN_SHIFT_PCT, Math.min(MAX_SHEEN_SHIFT_PCT, (rx - CAMERA_BASE_TILT_X) * 0.8));
  return `translate3d(${tx.toFixed(1)}%, ${ty.toFixed(1)}%, 0)`;
}

export function cameraTransform(c: CameraPose): string {
  return `rotateX(${c.rotateX}deg) rotateY(${c.rotateY}deg) translate3d(${c.x}px, ${c.y}px, ${c.z}px)`;
}
