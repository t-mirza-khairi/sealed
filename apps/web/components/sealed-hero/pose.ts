import {
  CONTRACT_SIGNATURE_LAYOUT,
  createSignaturePoints,
  sampleSignaturePoint,
} from "./three/signaturePath.ts";
import { CONTRACT_CONTENT } from "./three/stageCopy.ts";
import { RANGES as R, STEPS, at, clamp01, lerp, sg, stepAt, type Range } from "./timeline.ts";

const K = 1 / Math.sqrt(3);
/** Arah key light tunggal dari kiri atas (vektor satuan menuju sumber cahaya). */
export const KEY_LIGHT = { x: -K, y: -K, z: K } as const;
const LIGHT_DIR = { x: -KEY_LIGHT.x / KEY_LIGHT.z, y: -KEY_LIGHT.y / KEY_LIGHT.z } as const;

export type PoseVariant = "desktop" | "mobile" | "reduced";

export type CardBox = {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
};

export const CARD_BOXES = {
  // Lembar kartu Brief; alas folio di belakangnya adalah `BRIEF_FOLIO_BOX`.
  brief: { left: 45, top: -26, width: 210, height: 168 },
  offers: [
    // Badan amplop; slip dan tutupnya menjulur ke atas (lihat `three/envelope.ts`).
    { left: -138, top: 230, width: 146, height: 96 },
    { left: 77, top: 230, width: 146, height: 96 },
    { left: 292, top: 230, width: 146, height: 96 },
  ],
  // Rasio A4 (1:1,414); pusat tetap di (150, 145) seperti kotak lama.
  contract: { left: 40, top: -10, width: 220, height: 311 },
  // Rasio A4; kotak ini ≈ posisi diamnya di desktop saat ter-staples ke Kontrak (lihat `stapledOn`).
  addendum: { left: -253, top: 49, width: 200, height: 283 },
  preview: { left: 0, top: 0, width: 300, height: 300 },
  // Struk memanjang ke bawah dari tepi atas 70, di bawah chip label di preview;
  // lebar 190 masih memuat satu baris rincian Tagihan.
  invoice: { left: 260, top: 70, width: 190, height: 330 },
  // Map dokumen bertab, di bawah nama file Preview (lihat `three/folder.ts`).
  evidence: { left: 50, top: 298, width: 200, height: 104 },
} as const satisfies {
  brief: CardBox;
  offers: readonly [CardBox, CardBox, CardBox];
  contract: CardBox;
  addendum: CardBox;
  preview: CardBox;
  invoice: CardBox;
  evidence: CardBox;
};

const BRIEF_FOLIO_MARGIN = 7;

/** Jejak luar alas folio Brief: lembar Brief ditambah margin folio rata, sepusat dengan `CARD_BOXES.brief`. */
export const BRIEF_FOLIO_BOX: CardBox = {
  left: CARD_BOXES.brief.left - BRIEF_FOLIO_MARGIN,
  top: CARD_BOXES.brief.top - BRIEF_FOLIO_MARGIN,
  width: CARD_BOXES.brief.width + 2 * BRIEF_FOLIO_MARGIN,
  height: CARD_BOXES.brief.height + 2 * BRIEF_FOLIO_MARGIN,
};

/** Pusat staples logam relatif pusat lembar Addendum (px): pojok kiri atas, di atas lembar Kontrak. */
export const ADDENDUM_STAPLE = { x: -62, y: -127 } as const;
/** Pusat Addendum di bidang lokal Kontrak (px); `z` cukup untuk melewati lengkung tepi bawah Kontrak. */
const ADDENDUM_ON_CONTRACT = { x: -36, y: 62, z: 10 } as const;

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
  perspectiveOriginX: number;
  perspectiveOriginY: number;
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

export type ContractSignaturePose = {
  freelancer: number;
  client: number;
  pen: ElementPose;
};

export type InvoicePhonePose = {
  pose: ElementPose;
  scanProgress: number;
  scanLineOpacity: number;
};
export type HashChainPose = readonly [contractToAddendum: number, addendumToReceipt: number];

export type ScenePose = {
  camera: CameraPose;
  hint: { opacity: number };
  brief: ElementPose;
  offers: readonly [OfferPose, OfferPose, OfferPose];
  contract: ElementPose;
  contractStamp: ElementPose;
  contractSignature: ContractSignaturePose;
  contractStamper: ElementPose;
  addendum: ElementPose & { approvedOpacity: number };
  preview: ElementPose;
  watermark: { opacity: number; blur: number };
  openPill: ElementPose;
  pin: ElementPose;
  aiChip: ElementPose;
  confirmedChip: ElementPose;
  seal: SealPose;
  /** Shading per sisi: >0 lebih gelap, <0 lebih terang dari kartu yang menghadap lurus ke depan. */
  invoice: ElementPose & { frontShade: number; backShade: number };
  invoicePhone: InvoicePhonePose;
  invoiceStamp: ElementPose;
  invoiceStamper: ElementPose;
  evidence: ElementPose;
  hashChain: HashChainPose;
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

function offerPose(p: number, picked: boolean, x = 0): OfferPose {
  const i = at(p, R.offers.in);
  const pick = picked ? at(p, R.offers.pick) : 0;
  const out = at(p, picked ? R.offers.pickedOut : R.offers.othersOut);
  return {
    ...element({
      x,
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

/** Fraksi rentang karet stempel: 0→CONTACT turun, CONTACT→LIFT menekan, LIFT→1 terangkat keluar. */
const STAMPER_CONTACT = 0.4;
const STAMPER_LIFT = 0.56;
const STAMPER_INK_TRANSFER = 0.08;

/** Titik progress p tepat saat karet stempel menyentuh kertas. */
export const stamperContactAt = ([a, b]: Range): number => a + (b - a) * STAMPER_CONTACT;

/** 1 tepat saat stempel menghantam, turun halus ke 0 di tepi jendela. */
const impactAt = (p: number, hitAt: number) => 1 - sg(Math.abs(p - hitAt), 0, IMPACT_WINDOW);

const OVERSHOOT = 7.5; // puncak ~1.05 di u = 0.8, turunan 0 di u = 0 dan u = 1

function overshootAt(p: number, [a, b]: Range): number {
  const u = clamp01((p - a) / (b - a));
  return u * u * (3 - 2 * u) + OVERSHOOT * u * u * u * (1 - u) * (1 - u);
}

function tiltAt(p: number, [a, b]: Range, maxDeg: number): number {
  const u = clamp01((p - a) / (b - a));
  if (u <= 0 || u >= 1) return 0; // hindari -0 di ujung rentang
  return 16 * u * u * (1 - u) * (1 - u) * maxDeg;
}

/** Turunnya kartu (px) akibat hantaman: 2px tepat saat stempel mendarat, memantul sedikit ke atas, lalu diam. */
function dipAt(p: number, hitAt: number): number {
  const u = (p - hitAt) / IMPACT_WINDOW;
  if (u < 0 || u >= 1) return 0;
  return 2 * Math.cos(1.5 * Math.PI * u) * (1 - u);
}

/** Pose karet stempel 3D: turun dari kanan atas ke kertas (z=0), menekan, lalu terangkat keluar bingkai. */
function stamperPose(p: number, [a, b]: Range, restRotateZ: number): ElementPose {
  if (p <= a) {
    return element({
      x: 24,
      y: -48,
      z: 170,
      rotateX: -12,
      rotateY: 8,
      rotateZ: restRotateZ + 10,
      opacity: 0,
      shadow: shadowFromZ(170, 0),
    });
  }
  if (p >= b) {
    return element({
      x: 36,
      y: -72,
      z: 210,
      rotateX: -16,
      rotateY: 12,
      rotateZ: restRotateZ + 14,
      opacity: 0,
      shadow: shadowFromZ(210, 0),
    });
  }
  const contactAt = stamperContactAt([a, b]);
  const liftAt = a + (b - a) * STAMPER_LIFT;
  const u = (p - a) / (b - a);
  if (p < contactAt) {
    const d = (p - a) / (contactAt - a);
    const e = d * d;
    const z = lerp(170, 0, e);
    const opacity = sg(u, 0, 0.12);
    return element({
      x: lerp(24, 0, e),
      y: lerp(-48, 0, e),
      z,
      rotateX: lerp(-12, 0, e),
      rotateY: lerp(8, 0, e),
      rotateZ: lerp(restRotateZ + 10, restRotateZ, e),
      opacity,
      shadow: shadowFromZ(z, opacity),
    });
  }
  if (p <= liftAt) {
    return element({
      rotateZ: restRotateZ,
      opacity: 1,
      shadow: shadowFromZ(0, 1),
    });
  }
  const liftT = (p - liftAt) / (b - liftAt);
  const e = liftT * liftT * (3 - 2 * liftT);
  const z = lerp(0, 210, e);
  const opacity = 1 - sg(u, 0.84, 1);
  return element({
    x: lerp(0, 36, e),
    y: lerp(0, -72, e),
    z,
    rotateX: lerp(0, -16, e),
    rotateY: lerp(0, 12, e),
    rotateZ: lerp(restRotateZ, restRotateZ + 14, e),
    opacity,
    shadow: shadowFromZ(z, opacity),
  });
}

/** Hitung pose tinta, karet stempel, dan dip kartu yang tersinkron saat karet menyentuh kertas. */
function stampPairPose(p: number, range: Range, restRotateZ: number) {
  const contactAt = stamperContactAt(range);
  const inkEnd = contactAt + (range[1] - range[0]) * STAMPER_INK_TRANSFER;
  const hit = impactAt(p, contactAt);
  return {
    dip: dipAt(p, contactAt),
    stamp: element({
      rotateZ: restRotateZ,
      scale: 1,
      opacity: sg(p, contactAt, inkEnd),
      blur: 1.5 * hit,
    }),
    stamper: stamperPose(p, range, restRotateZ),
  };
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

/**
 * Selisih pencahayaan Lambert satu sisi kartu setelah rotateY dibanding saat menghadap lurus, terhadap KEY_LIGHT.
 * Normal sisi depan setelah rotateY(θ) di CSS: (sin θ, 0, cos θ); sisi belakang kebalikannya.
 */
function faceShade(rotateYDeg: number, side: 1 | -1): number {
  const t = (rotateYDeg * Math.PI) / 180;
  const lit = side * (KEY_LIGHT.x * Math.sin(t) + KEY_LIGHT.z * Math.cos(t));
  return Math.round((KEY_LIGHT.z - lit) * 1000) / 1000 + 0; // + 0 membuang -0
}

const firstThird = ([a, b]: Range): Range => [a, a + (b - a) / 3];

/** Pose Addendum yang menempel di depan lembar Kontrak: ikut posisi, putar Y, dan skala Kontrak. */
function stapledOn(contract: ElementPose) {
  const { contract: c, addendum: a } = CARD_BOXES;
  const t = (contract.rotateY * Math.PI) / 180;
  const o = ADDENDUM_ON_CONTRACT;
  const s = contract.scale;
  return {
    x: c.left + c.width / 2 + contract.x + s * (o.x * Math.cos(t) + o.z * Math.sin(t)) - (a.left + a.width / 2),
    y: c.top + c.height / 2 + contract.y + s * o.y - (a.top + a.height / 2),
    z: contract.z + s * (o.z * Math.cos(t) - o.x * Math.sin(t)),
    rotateY: contract.rotateY,
    scale: s,
  };
}

/** Satu bidikan kamera desktop: titik fokus di adegan (px, relatif pusat), dorongan ke depan, dan sudut pandang. */
type Shot = { fx: number; fy: number; z: number; rotateX: number; rotateY: number };

/**
 * Bidikan desktop per tahap, sejajar `STEPS`: kamera membingkai benda yang sedang bercerita.
 * Kamera bergerak selama gerak tahap (captionAt → restAt) lalu diam sampai tahap berikutnya.
 */
export const DESKTOP_SHOTS: readonly Shot[] = [
  { fx: 0, fy: -80, z: 120, rotateX: 16, rotateY: -22 }, // kartu Brief di atas folio
  { fx: 0, fy: 120, z: -40, rotateX: 20, rotateY: -8 }, // tiga amplop Penawaran
  { fx: 0, fy: -5, z: 110, rotateX: 10, rotateY: -16 }, // Kontrak dan stempel Terkunci
  { fx: -30, fy: 0, z: 40, rotateX: 12, rotateY: -12 }, // Preview tersegel
  { fx: 0, fy: -10, z: 200, rotateX: 8, rotateY: -8 }, // pin Permintaan
  { fx: 70, fy: -80, z: 230, rotateX: 6, rotateY: -14 }, // chip label AI
  { fx: 60, fy: -70, z: 210, rotateX: 8, rotateY: -10 }, // label dikonfirmasi
  { fx: -170, fy: 40, z: 90, rotateX: 8, rotateY: 12 }, // Addendum
  { fx: 120, fy: 50, z: 70, rotateX: 8, rotateY: -16 }, // struk Pembayaran dan stempel Lunas
  { fx: 20, fy: 30, z: 80, rotateX: 8, rotateY: -8 }, // segel pecah, file asli terbuka
  { fx: 0, fy: 130, z: 190, rotateX: 22, rotateY: -6 }, // map Paket Bukti
];

function desktopCamera(p: number): CameraPose {
  const i = stepAt(p);
  const from = DESKTOP_SHOTS[Math.max(0, i - 1)];
  const to = DESKTOP_SHOTS[i];
  const t = i === 0 ? 1 : sg(p, STEPS[i].captionAt, STEPS[i].restAt);
  const shot = mix(from, to, t);
  return {
    x: -shot.fx + 0, // + 0 membuang -0
    y: -shot.fy + 0,
    z: shot.z,
    rotateX: shot.rotateX,
    rotateY: shot.rotateY,
    perspectiveOriginX: 50,
    perspectiveOriginY: 50,
  };
}

/** Preview mundur memberi panggung ke map Paket Bukti. */
const TUCK: Range = R.evidence.tuck;

/**
 * Finale ala kartu melayang: dokumen dulu menyebar mengorbit map di kedalaman berbeda (ORBIT),
 * lalu masuk satu per satu lewat lintasan melengkung (rentang `tuck` per dokumen).
 */
const ORBIT: Range = [0.9, 0.94];
type FolderGather = {
  tuck: Range;
  /** Slot orbit relatif ke pusat map (px), kedalaman, dan kemiringannya. */
  slot: { dx: number; dy: number; z: number; rotateY: number; rotateZ: number };
};
export const GATHER = {
  bundle: { tuck: [0.935, 0.962], slot: { dx: -230, dy: -120, z: -60, rotateY: 18, rotateZ: -8 } },
  invoice: { tuck: [0.948, 0.975], slot: { dx: 220, dy: -105, z: 130, rotateY: -20, rotateZ: 9 } },
} as const satisfies Record<string, FolderGather>;
const GATHER_ARC = 80;
const GATHER_SCALE = 0.62;
/** Layar sempit: orbit yang sama tapi lebih rapat agar tetap di atas headline. */
const MOBILE_ORBIT = { dx: 0.42, dy: 0.55, z: 0.6 } as const;

/** Paruh akhir rentang: dokumen memudar setelah separuh jalan masuk ke map. */
const secondHalf = ([a, b]: Range): Range => [(a + b) / 2, b];

function tuckIntoFolder<T extends ElementPose>(
  e: T,
  box: CardBox,
  p: number,
  mobile: boolean,
  { tuck, slot: baseSlot }: FolderGather,
): T {
  let slot: FolderGather["slot"] = baseSlot;
  const fade = 1 - at(p, secondHalf(tuck));
  if (mobile) slot = { ...slot, dx: slot.dx * MOBILE_ORBIT.dx, dy: slot.dy * MOBILE_ORBIT.dy, z: slot.z * MOBILE_ORBIT.z };
  const o = at(p, ORBIT);
  if (o <= 0) return e;
  const g = at(p, tuck);
  const f = CARD_BOXES.evidence;
  const cx = f.left + f.width / 2 - (box.left + box.width / 2);
  const cy = f.top + f.height / 2 - (box.top + box.height / 2);
  // Tahap 1: ke slot orbit di sekitar map.
  const ox = lerp(e.x, cx + slot.dx, o);
  const oy = lerp(e.y, cy + slot.dy, o);
  const oz = lerp(e.z, slot.z, o);
  const orbitScale = lerp(e.scale, GATHER_SCALE, o);
  // Tahap 2: menukik ke map, naik dulu (busur z) lalu masuk dengan sedikit mantul pada skala.
  const z = lerp(oz, 40, g) + Math.sin(Math.PI * g) * GATHER_ARC;
  const opacity = e.opacity * fade;
  return {
    ...e,
    x: lerp(ox, cx, g),
    y: lerp(oy, cy, g),
    z,
    rotateY: lerp(lerp(e.rotateY, slot.rotateY, o), 0, g),
    rotateZ: lerp(lerp(e.rotateZ, slot.rotateZ, o), 0, g) + tiltAt(p, tuck, -slot.rotateZ * 1.5),
    scale: lerp(orbitScale, 0.4, overshootAt(p, tuck)),
    opacity,
    shadow: { ...shadowForZ(z), opacity: shadowForZ(z).opacity * opacity },
  };
}

/** Hitung pose seluruh elemen adegan pada progress p (0–1). */
export function poseAt(p: number, variant: PoseVariant = "desktop"): ScenePose {
  return variant === "reduced" ? reducedPoseAt(p) : motionPoseAt(p, variant === "mobile");
}

const hidden = <T extends ElementPose>(e: T): T => ({ ...e, opacity: 0, shadow: { ...e.shadow, opacity: 0 } });

/** Nol-kan setiap `blur` (DoF, hantaman, watermark), kecuali kelembutan bayangan. */
function withoutBlur<T>(v: T): T {
  if (Array.isArray(v)) return v.map(withoutBlur) as T;
  if (v === null || typeof v !== "object") return v;
  return Object.fromEntries(
    Object.entries(v).map(([k, x]) => [k, k === "blur" ? 0 : k === "shadow" ? x : withoutBlur(x)]),
  ) as T;
}

const CONTRACT_SIG_POINTS = CONTRACT_CONTENT.signatures.map((s) =>
  createSignaturePoints(
    s.seed,
    CONTRACT_SIGNATURE_LAYOUT.width,
    CONTRACT_SIGNATURE_LAYOUT.height,
    CONTRACT_SIGNATURE_LAYOUT.stroke,
  ),
);

function signatureTipCss(index: 0 | 1, progress: number): readonly [number, number] {
  const [sx, sy] = sampleSignaturePoint(CONTRACT_SIG_POINTS[index], progress);
  return [CONTRACT_SIGNATURE_LAYOUT.columns[index] + sx, CONTRACT_SIGNATURE_LAYOUT.y - sy] as const;
}

const PEN_FADE_RANGE = 0.0035;
const PEN_LIFT_PX = 16;
const PEN_HOP_LIFT_PX = 14;

function contractSignaturePose(p: number): ContractSignaturePose {
  const [fStart, fEnd] = R.contract.signFreelancer;
  const [cStart, cEnd] = R.contract.signClient;
  const freelancer = at(p, R.contract.signFreelancer);
  const client = at(p, R.contract.signClient);
  const penIn = sg(p, fStart - PEN_FADE_RANGE, fStart);
  const penOut = sg(p, cEnd, cEnd + PEN_FADE_RANGE);
  const penOpacity = penIn * (1 - penOut);

  let x: number;
  let y: number;
  let z = 0;
  let wobble = 0;

  if (p < fStart) {
    [x, y] = signatureTipCss(0, 0);
    z = lerp(PEN_LIFT_PX, 0, penIn);
  } else if (p <= fEnd || (p >= cStart && p <= cEnd)) {
    const activeIndex: 0 | 1 = p <= fEnd ? 0 : 1;
    const activeProgress = activeIndex === 0 ? freelancer : client;
    [x, y] = signatureTipCss(activeIndex, activeProgress);
    wobble = 3 * Math.sin(activeProgress * Math.PI * 6);
  } else if (p < cStart) {
    const hop = sg(p, fEnd, cStart);
    const from = signatureTipCss(0, 1);
    const to = signatureTipCss(1, 0);
    x = lerp(from[0], to[0], hop);
    y = lerp(from[1], to[1], hop);
    z = PEN_HOP_LIFT_PX * Math.sin(Math.PI * hop);
  } else {
    [x, y] = signatureTipCss(1, 1);
    z = lerp(0, PEN_LIFT_PX, penOut);
  }

  return {
    freelancer,
    client,
    pen: element({ x, y, z, rotateX: -54, rotateZ: 26 + wobble, opacity: penOpacity }),
  };
}

/** Pose ponsel memindai QRIS: meluncur ke depan struk, menyapu QR, lalu mundur sebelum karet stempel Lunas turun. */
function invoicePhonePose(p: number): InvoicePhonePose {
  const [a, b] = R.invoice.scan;
  if (p <= a) {
    return {
      pose: element({
        x: -44,
        y: 24,
        z: 82,
        rotateX: 16,
        rotateY: 14,
        rotateZ: -10,
        opacity: 0,
        shadow: shadowFromZ(82, 0),
      }),
      scanProgress: 0,
      scanLineOpacity: 0,
    };
  }
  if (p >= b) {
    return {
      pose: element({
        x: -52,
        y: 28,
        z: 96,
        rotateX: 18,
        rotateY: 16,
        rotateZ: -12,
        opacity: 0,
        shadow: shadowFromZ(96, 0),
      }),
      scanProgress: 1,
      scanLineOpacity: 0,
    };
  }
  const u = (p - a) / (b - a);
  if (u < 0.3) {
    const e = sg(u, 0, 0.3);
    const z = lerp(82, 24, e);
    const opacity = sg(u, 0, 0.16);
    return {
      pose: element({
        x: lerp(-44, 0, e),
        y: lerp(24, 0, e),
        z,
        rotateX: lerp(16, 8, e),
        rotateY: lerp(14, -4, e),
        rotateZ: lerp(-10, -4, e),
        opacity,
        shadow: shadowFromZ(z, opacity),
      }),
      scanProgress: 0,
      scanLineOpacity: 0,
    };
  }
  if (u <= 0.72) {
    return {
      pose: element({
        x: 0,
        y: 0,
        z: 24,
        rotateX: 8,
        rotateY: -4,
        rotateZ: -4,
        opacity: 1,
        shadow: shadowFromZ(24, 1),
      }),
      scanProgress: sg(u, 0.3, 0.72),
      scanLineOpacity: sg(u, 0.3, 0.38) * (1 - sg(u, 0.64, 0.72)),
    };
  }
  const e = sg(u, 0.72, 1);
  const z = lerp(24, 96, e);
  const opacity = 1 - sg(u, 0.8, 1);
  return {
    pose: element({
      x: lerp(0, -52, e),
      y: lerp(0, 28, e),
      z,
      rotateX: lerp(8, 18, e),
      rotateY: lerp(-4, 16, e),
      rotateZ: lerp(-4, -12, e),
      opacity,
      shadow: shadowFromZ(z, opacity),
    }),
    scanProgress: 1,
    scanLineOpacity: 0,
  };
}

/** Pose akhir tahap i: pose gerak tepat saat tahap berikutnya dimulai, tanpa blur, fragmen, tanda tangan berjalan, dan karet stempel. */
function settledPose(step: number): ScenePose {
  // shortcut: reduced selalu memakai tata letak mobile agar muat di 375px; pisahkan bila desktop terasa sempit
  const s = withoutBlur(motionPoseAt(STEPS[step].settleAt ?? STEPS[step + 1]?.captionAt ?? 1, true));
  return {
    ...s,
    contractSignature: REDUCED_SIGNATURE,
    contractStamper: hidden(s.contractStamper),
    invoicePhone: REDUCED_PHONE,
    invoiceStamper: hidden(s.invoiceStamper),
    seal: { ...s.seal, fragments: s.seal.fragments.map(hidden) },
  };
}

const REDUCED_SIGNATURE: ContractSignaturePose = {
  freelancer: 1,
  client: 1,
  pen: hidden(element({})),
};

const REDUCED_PHONE: InvoicePhonePose = {
  pose: hidden(element({})),
  scanProgress: 0,
  scanLineOpacity: 0,
};

/** Lebar crossfade (dalam p) tepat sebelum caption tahap berikutnya, agar klik titik mendarat di tahap yang sudah utuh. */
const CROSSFADE = 0.02;

/** Interpolasi setiap angka di dua pose; nilai non-angka berganti di tengah. */
function mix<T>(a: T, b: T, t: number): T {
  if (typeof a === "number") return lerp(a, b as number, t) as T;
  if (Array.isArray(a)) return a.map((x, i) => mix(x, (b as unknown[])[i], t)) as T;
  if (a === null || typeof a !== "object") return t < 0.5 ? a : b;
  return Object.fromEntries(Object.entries(a).map(([k, x]) => [k, mix(x, (b as Record<string, unknown>)[k], t)])) as T;
}

const TRANSFORM_KEYS = ["x", "y", "z", "rotateX", "rotateY", "rotateZ", "scale"] as const;

/** Crossfade satu elemen tanpa menggeser: diam → fade; pindah posisi → pudar di posisi lama, muncul di posisi baru. */
function fade<T extends ElementPose>(a: T, b: T, t: number): T {
  if (a.opacity === 0) a = hidden(b);
  if (b.opacity === 0) b = hidden(a);
  if (TRANSFORM_KEYS.every((k) => a[k] === b[k])) return mix(a, b, t);
  return t < 0.5 ? mix(a, hidden(a), 2 * t) : mix(hidden(b), b, 2 * t - 1);
}

function reducedPoseAt(p: number): ScenePose {
  const i = stepAt(p);
  const a = settledPose(i);
  const next = STEPS[i + 1];
  const t = next ? sg(p, next.captionAt - CROSSFADE, next.captionAt) : 0;
  if (t <= 0) return a;
  const b = settledPose(i + 1);
  return {
    camera: t < 0.5 ? a.camera : b.camera,
    hint: mix(a.hint, b.hint, t),
    brief: fade(a.brief, b.brief, t),
    offers: [fade(a.offers[0], b.offers[0], t), fade(a.offers[1], b.offers[1], t), fade(a.offers[2], b.offers[2], t)],
    contract: fade(a.contract, b.contract, t),
    contractStamp: fade(a.contractStamp, b.contractStamp, t),
    contractSignature: REDUCED_SIGNATURE,
    contractStamper: fade(a.contractStamper, b.contractStamper, t),
    addendum: fade(a.addendum, b.addendum, t),
    preview: fade(a.preview, b.preview, t),
    watermark: mix(a.watermark, b.watermark, t),
    openPill: fade(a.openPill, b.openPill, t),
    pin: fade(a.pin, b.pin, t),
    aiChip: fade(a.aiChip, b.aiChip, t),
    confirmedChip: fade(a.confirmedChip, b.confirmedChip, t),
    seal: mix(a.seal, b.seal, t),
    invoice: fade(a.invoice, b.invoice, t),
    invoicePhone: REDUCED_PHONE,
    invoiceStamp: fade(a.invoiceStamp, b.invoiceStamp, t),
    invoiceStamper: fade(a.invoiceStamper, b.invoiceStamper, t),
    evidence: fade(a.evidence, b.evidence, t),
    hashChain: a.evidence.opacity === 0 ? b.hashChain : b.evidence.opacity === 0 ? a.hashChain : mix(a.hashChain, b.hashChain, t),
  };
}

function motionPoseAt(p: number, mobile: boolean): ScenePose {
  const progress = clamp01(p);
  const briefOut = at(p, R.brief.out);

  const contractIn = at(p, R.contract.in);
  const contractInMove = overshootAt(p, R.contract.in);
  const contractBack = at(p, R.contract.aside);
  const contractAsideMove = overshootAt(p, R.contract.aside);
  const contractSeal = stampPairPose(p, R.contract.stamper, -6);

  const addendumIn = at(p, R.addendum.in);
  const addendumMove = overshootAt(p, R.addendum.in);
  // Bundel Kontrak + Addendum keluar dari balik foto Preview agar Addendum terbaca. Desktop cukup bergeser ke kiri;
  // layar sempit tak punya ruang, jadi bundelnya maju ke depan Preview lalu mundur lagi saat Pembayaran datang.
  // Maju dan mundurnya dipadatkan di sepertiga awal rentang, agar lembar tak lama mengiris bidang foto.
  const bundleOut = mobile ? sg(p, ...firstThird(R.addendum.in)) * (1 - sg(p, ...firstThird(R.invoice.flip))) : addendumIn;
  const contract = tuckIntoFolder(element({
    x: lerp(0, mobile ? -140 : -190, contractAsideMove) + (mobile ? 20 : -90) * bundleOut,
    // Di layar sempit bundel yang maju juga naik, agar tidak memotong nama file di bawah Preview.
    y: contractSeal.dip - (mobile ? 22 : 0) * bundleOut,
    z: lerp(-80, 0, contractInMove) + lerp(0, -110, contractAsideMove) + (mobile ? 140 : 60) * bundleOut,
    rotateY: lerp(0, 14, contractAsideMove),
    rotateZ: tiltAt(p, R.contract.aside, -1.8),
    scale: lerp(0.9, 1, contractInMove) * lerp(1, 0.72, contractAsideMove),
    opacity: contractIn * lerp(1, 0.9, contractBack * (1 - bundleOut)),
  }), CARD_BOXES.contract, p, mobile, GATHER.bundle);
  const stapled = stapledOn(contract);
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
  const invoiceRotateY = lerp(180, 0, overshootAt(p, R.invoice.flip));
  const invoiceSeal = stampPairPose(p, R.invoice.stamper, -12);
  // Tagihan menyingkir ke kanan sebelum segel retak, agar retakan tidak tertutup kartu.
  const invoiceAside = at(p, R.invoice.aside);
  const evidenceIn = at(p, R.evidence.in);
  const evidenceMove = overshootAt(p, R.evidence.in);

  return {
    camera: mobile ? {
      x: 0,
      y: lerp(0, -40, at(p, R.camera.lift)),
      z: lerp(-24, 24, progress),
      rotateX: lerp(18, 6, progress),
      rotateY: lerp(-26, -6, progress),
      perspectiveOriginX: lerp(42, 54, progress),
      perspectiveOriginY: lerp(40, 54, progress),
    } : desktopCamera(p),
    hint: { opacity: 1 - at(p, R.hint.out) },
    brief: element({
      // Brief sudah di meja sejak p=0: layar pertama langsung menunjukkan isi cerita.
      z: lerp(0, -160, briefOut),
      opacity: 1 - briefOut,
    }),
    offers: [offerPose(p, false, mobile ? 62 : 0), offerPose(p, true), offerPose(p, false, mobile ? -62 : 0)],
    contract,
    contractStamp: contractSeal.stamp,
    contractSignature: contractSignaturePose(p),
    contractStamper: contractSeal.stamper,
    addendum: {
      ...element({
        ...stapled,
        // Datang dari kanan dan dari atas Kontrak, lalu menempel.
        x: stapled.x + lerp(mobile ? 55 : 100, 0, addendumMove),
        z: stapled.z + lerp(60, 0, addendumIn),
        rotateZ: tiltAt(p, R.addendum.in, -1.5),
        opacity: addendumIn * (1 - at(p, secondHalf(GATHER.bundle.tuck))),
      }),
      approvedOpacity: at(p, R.addendum.approved),
    },
    preview: element({
      // Finale: Preview mundur dan naik sedikit agar map Paket Bukti menjadi pusat bingkai.
      y: lerp(0, -50, at(p, TUCK)),
      z: lerp(-220, 0, previewIn) + lerp(0, 20, at(p, R.preview.forward)) - lerp(0, 90, at(p, TUCK)),
      scale: lerp(1, 0.82, at(p, TUCK)),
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
    invoice: {
      ...tuckIntoFolder(element({
        x: mobile ? lerp(-85, -62, invoiceAside) : lerp(0, 70, invoiceAside),
        // Layar 375px: struk diperkecil dan diangkat agar muat di antara chip label dan headline.
        y: invoiceSeal.dip - (mobile ? 33 : 0),
        z: lerp(90, 60, invoiceAside),
        rotateY: invoiceRotateY,
        scale: mobile ? 0.81 : lerp(1, 0.88, invoiceAside),
        opacity: invoiceFlip > 0 ? 1 : 0,
      }), CARD_BOXES.invoice, p, mobile, GATHER.invoice),
      frontShade: faceShade(invoiceRotateY, 1),
      backShade: faceShade(invoiceRotateY, -1),
    },
    invoiceStamp: invoiceSeal.stamp,
    invoicePhone: invoicePhonePose(p),
    invoiceStamper: invoiceSeal.stamper,
    evidence: element({
      // Layar 375px: map diperkecil dan diangkat agar muat di antara nama file Preview dan headline.
      y: lerp(60, 0, evidenceMove) - (mobile ? 18 : 0),
      z: lerp(-40, 70, evidenceMove),
      scale: mobile ? 0.84 : 1,
      opacity: evidenceIn,
    }),
    hashChain: [at(p, R.hashChain.contractToAddendum), at(p, R.hashChain.addendumToReceipt)],
  };
}

export const SCENE_SIZE = 300;
export const SCENE_PERSPECTIVE = 1100;
/** 100 CSS px = 1 unit dunia three.js. */
export const WORLD_UNIT = 0.01;
const DEG_TO_RAD = Math.PI / 180;

export type Vec3 = readonly [x: number, y: number, z: number];

export type ThreePose = {
  position: Vec3;
  rotation: Vec3;
  scale: number;
  opacity: number;
};

export type ThreeCameraPose = {
  position: Vec3;
  rotation: Vec3;
  order: "YXZ";
  perspectiveOriginX: number;
  perspectiveOriginY: number;
};

/** Konversi ukuran kotak CSS (px) ke [width, height] dalam unit dunia three.js. */
export function boxSizeToThree(box: CardBox): readonly [width: number, height: number] {
  return [box.width * WORLD_UNIT, box.height * WORLD_UNIT];
}

/** Pemetaan murni ElementPose (px, derajat, sumbu y ke bawah) ke ruang three.js (unit dunia, radian, sumbu y ke atas). */
export function elementToThree(e: ElementPose, box?: CardBox): ThreePose {
  const bx = box ? box.left + box.width / 2 - SCENE_SIZE / 2 : 0;
  const by = box ? box.top + box.height / 2 - SCENE_SIZE / 2 : 0;
  return {
    position: [(bx + e.x) * WORLD_UNIT + 0, -(by + e.y) * WORLD_UNIT + 0, e.z * WORLD_UNIT + 0],
    rotation: [-e.rotateX * DEG_TO_RAD + 0, e.rotateY * DEG_TO_RAD + 0, -e.rotateZ * DEG_TO_RAD + 0],
    scale: e.scale,
    opacity: e.opacity,
  };
}

/** Pemetaan murni CameraPose CSS ke kamera three.js (Euler YXZ, invers rotasi & translasi adegan). */
export function cameraToThree(c: CameraPose): ThreeCameraPose {
  const d = SCENE_PERSPECTIVE * WORLD_UNIT;
  const ox = (c.perspectiveOriginX / 100 - 0.5) * SCENE_SIZE * WORLD_UNIT;
  const oy = -(c.perspectiveOriginY / 100 - 0.5) * SCENE_SIZE * WORLD_UNIT;
  const rx = c.rotateX * DEG_TO_RAD;
  const ry = -c.rotateY * DEG_TO_RAD;

  const y1 = oy * Math.cos(rx) - d * Math.sin(rx);
  const z1 = oy * Math.sin(rx) + d * Math.cos(rx);
  const x2 = ox * Math.cos(ry) + z1 * Math.sin(ry);
  const z2 = -ox * Math.sin(ry) + z1 * Math.cos(ry);

  return {
    position: [x2 - c.x * WORLD_UNIT + 0, y1 + c.y * WORLD_UNIT + 0, z2 - c.z * WORLD_UNIT + 0],
    rotation: [rx + 0, ry + 0, 0],
    order: "YXZ",
    perspectiveOriginX: c.perspectiveOriginX,
    perspectiveOriginY: c.perspectiveOriginY,
  };
}

/** Skala adegan mengikuti ukuran viewport (selaras dengan .posterFrame di CSS) agar kartu muat di desktop maupun 375px. */
export function stageScaleForViewport(width: number, height: number): number {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  return w >= 768 ? Math.min(w / 880, h / 560, 1.35) : Math.min(w / 500, 1);
}

/** FOV vertikal kamera perspektif (derajat) yang menyamai CSS perspective + skala viewport. */
export function stageFovForViewport(width: number, height: number): number {
  const h = Math.max(1, height);
  const scale = stageScaleForViewport(width, h);
  return 2 * Math.atan(h / scale / (2 * SCENE_PERSPECTIVE)) * (180 / Math.PI);
}

/** Arah key light tunggal di ruang three.js (sumbu y ke atas). */
export const KEY_LIGHT_THREE: Vec3 = [KEY_LIGHT.x, -KEY_LIGHT.y, KEY_LIGHT.z];

/** Posisi directional light pada jarak tertentu searah KEY_LIGHT_THREE, dengan geseran halus saat idle. */
export function keyLightPosition(distance = 10, offset?: IdleOffset): Vec3 {
  if (!offset || (offset.lightShiftX === 0 && offset.lightShiftY === 0)) {
    return [KEY_LIGHT_THREE[0] * distance, KEY_LIGHT_THREE[1] * distance, KEY_LIGHT_THREE[2] * distance];
  }
  const dx = KEY_LIGHT_THREE[0] + offset.lightShiftX;
  const dy = KEY_LIGHT_THREE[1] + offset.lightShiftY;
  const dz = KEY_LIGHT_THREE[2];
  const len = Math.hypot(dx, dy, dz);
  return [(dx / len) * distance, (dy / len) * distance, (dz / len) * distance];
}

export type Pointer = { readonly x: number; readonly y: number };

export type ActiveCard = "brief" | "offerPicked" | "contract" | "preview" | "addendum" | "invoice" | "evidence";

export type IdleOffset = {
  readonly cameraRotateX: number;
  readonly cameraRotateY: number;
  readonly activeCardY: number;
  readonly lightShiftX: number;
  readonly lightShiftY: number;
};

export const ZERO_IDLE_OFFSET: IdleOffset = {
  cameraRotateX: 0,
  cameraRotateY: 0,
  activeCardY: 0,
  lightShiftX: 0,
  lightShiftY: 0,
};

const MAX_PARALLAX_DEG = 2;
const BREATHE_AMPLITUDE_PX = 3;
const BREATHE_PERIOD_SEC = 4;
const MAX_LIGHT_SHIFT = 0.08;

const clampSigned = (v: number) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);

/** Offset paralaks kamera dan napas kartu aktif yang terpisah dari `poseAt`; selalu nol di mobile/reduced/tanpa pointer presisi. */
export function idleOffsetAt(
  pointer: Pointer,
  timeSec: number,
  variant: PoseVariant,
  finePointer = true,
): IdleOffset {
  if (variant !== "desktop" || !finePointer) return ZERO_IDLE_OFFSET;
  const px = clampSigned(pointer.x);
  const py = clampSigned(pointer.y);
  const t = Number.isFinite(timeSec) ? timeSec : 0;
  return {
    cameraRotateX: py * MAX_PARALLAX_DEG + 0,
    cameraRotateY: -px * MAX_PARALLAX_DEG + 0,
    activeCardY: Math.sin((2 * Math.PI * t) / BREATHE_PERIOD_SEC) * BREATHE_AMPLITUDE_PX + 0,
    lightShiftX: px * MAX_LIGHT_SHIFT + 0,
    lightShiftY: -py * MAX_LIGHT_SHIFT + 0,
  };
}

/** Gabungkan offset paralaks ke pose kamera desktop tanpa mengubah `poseAt`. */
export function applyCameraIdleOffset(camera: CameraPose, offset: IdleOffset): CameraPose {
  if (offset.cameraRotateX === 0 && offset.cameraRotateY === 0) return camera;
  return {
    ...camera,
    rotateX: camera.rotateX + offset.cameraRotateX,
    rotateY: camera.rotateY + offset.cameraRotateY,
  };
}

/** Kartu utama yang sedang disorot cerita pada progress `p`. */
export function activeCardAt(p: number): ActiveCard {
  if (p < R.offers.in[0]) return "brief";
  if (p < R.contract.in[0]) return "offerPicked";
  if (p < R.preview.in[0]) return "contract";
  if (p < R.addendum.in[0]) return "preview";
  if (p < R.invoice.flip[0]) return "addendum";
  if (p < R.seal.crack[0]) return "invoice";
  if (p < R.evidence.in[0]) return "preview";
  return "evidence";
}

/** Gerak paralaks & napas hanya aktif di desktop, pointer presisi, hero terlihat, dan tab terbuka. */
export function isIdleActive({
  variant,
  finePointer,
  inView,
  pageVisible,
}: {
  variant: PoseVariant;
  finePointer: boolean;
  inView: boolean;
  pageVisible: boolean;
}): boolean {
  return variant === "desktop" && finePointer && inView && pageVisible;
}

/** Offset Z awal kartu Brief agar punggung folio (-0.052) menapak tepat di atas bidang bayangan & meja (`DESK_SHADOW_Z = -0.06`) tanpa tenggelam saat p = 0. */
export const BRIEF_REST_OFFSET_Z = -0.007;

/** Transformasi angkat khusus grup item cerita (Brief -> Paket Bukti) di atas meja studio horizontal. */
export type StoryStageLift = {
  /** 0 saat menempel diam di meja (p = 0), naik ke 1 saat item cerita terangkat penuh (p >= 0.065). */
  readonly lift: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly offsetZ: number;
  /** 0 -> 0.70 rad (desktop) / 0.64 rad (mobile) agar item cerita menegak menghadap pembaca. */
  readonly rotateXRad: number;
  readonly rotateZRad: number;
  /** True hanya saat panggung masih diam menempel di meja (p < 0.003). */
  readonly isRestingOnDesk: boolean;
};

/** Bidikan duduk kamera awal di atas meja studio horizontal pada p = 0. */
export const DESK_REST_SHOT = {
  desktop: { x: 185, y: 122, z: -25, rotateX: 52, rotateY: 0, perspectiveOriginX: 52, perspectiveOriginY: 52 },
  mobile: { x: 0, y: 145, z: 10, rotateX: 48, rotateY: 0, perspectiveOriginX: 50, perspectiveOriginY: 50 },
} as const satisfies Record<"desktop" | "mobile", CameraPose>;

/**
 * Kurva angkat khusus panggung item cerita (Brief -> Paket Bukti).
 * Meja studio & prop sudut berada di luar grup ini sehingga selalu diam menapak horizontal.
 */
export function storyStageLiftAt(p: number, variant: PoseVariant = "desktop"): StoryStageLift {
  const progress = clamp01(p);
  const u = sg(progress, 0.002, 0.065);
  const isRestingOnDesk = progress < 0.003;
  const isMobile = variant !== "desktop";

  const offersLift = sg(progress, 0.07, 0.13) * (1 - sg(progress, 0.18, 0.24));
  const midStageLift = sg(progress, 0.16, 0.25);
  const evidenceLift = sg(progress, 0.89, 0.96);

  const stageYOffset = offersLift * 0.55 + midStageLift * 0.35 + evidenceLift * 0.85;
  const stageZBoost = offersLift * 0.22 + midStageLift * 0.36 + evidenceLift * 0.3;

  const targetRotX = isMobile ? 0.64 : 0.7;
  const baseLiftY = isMobile ? -0.92 : -1.02;
  const baseLiftZ = isMobile ? 0.95 : 1.04;

  return {
    lift: u,
    offsetX: 0,
    offsetY: lerp(0, baseLiftY, u) + stageYOffset + 0,
    offsetZ: lerp(BRIEF_REST_OFFSET_Z, baseLiftZ, u) + stageZBoost + 0,
    rotateXRad: lerp(0, targetRotX, u) + 0,
    rotateZRad: 0,
    isRestingOnDesk,
  };
}

function mixCameraPose(a: CameraPose, b: CameraPose, t: number): CameraPose {
  return {
    x: lerp(a.x, b.x, t) + 0,
    y: lerp(a.y, b.y, t) + 0,
    z: lerp(a.z, b.z, t) + 0,
    rotateX: lerp(a.rotateX, b.rotateX, t) + 0,
    rotateY: lerp(a.rotateY, b.rotateY, t) + 0,
    perspectiveOriginX: lerp(a.perspectiveOriginX, b.perspectiveOriginX, t) + 0,
    perspectiveOriginY: lerp(a.perspectiveOriginY, b.perspectiveOriginY, t) + 0,
  };
}

function horizontalDesktopCamera(p: number): CameraPose {
  const i = stepAt(p);
  const from = DESKTOP_SHOTS[Math.max(0, i - 1)];
  const to = DESKTOP_SHOTS[i];
  const t = i === 0 ? 1 : sg(p, STEPS[i].captionAt, STEPS[i].restAt);

  const fx = lerp(from.fx, to.fx, t);
  const fy = lerp(from.fy, to.fy, t);
  const dz = lerp(from.z, to.z, t);
  const drx = lerp(from.rotateX, to.rotateX, t);
  const dry = lerp(from.rotateY, to.rotateY, t);

  return {
    x: -fx * 0.85 + 0,
    y: 175 - fy * 0.92 + 0,
    z: 75 + (dz - 100) * 0.52 + 0,
    rotateX: 50 + (drx - 12) * 0.25 + 0,
    rotateY: Math.max(-5, Math.min(5, dry * 0.24)) + 0,
    perspectiveOriginX: 50,
    perspectiveOriginY: 52,
  };
}

function horizontalMobileCamera(p: number): CameraPose {
  const i = stepAt(p);
  const from = DESKTOP_SHOTS[Math.max(0, i - 1)];
  const to = DESKTOP_SHOTS[i];
  const t = i === 0 ? 1 : sg(p, STEPS[i].captionAt, STEPS[i].restAt);
  const dz = lerp(from.z, to.z, t);

  return {
    x: 0,
    y: 145 - lerp(0, 22, sg(p, 0.88, 1)) + 0,
    z: 10 + (dz - 80) * 0.32 + 0,
    rotateX: lerp(48, 46, p) + 0,
    rotateY: lerp(0, -2.5, sg(p, 0.06, 0.5)) * (1 - sg(p, 0.85, 1)) + 0,
    perspectiveOriginX: 50,
    perspectiveOriginY: 50,
  };
}

/**
 * Koreografi kamera 11 tahap di atas meja studio horizontal:
 * - Pada p = 0: bidikan `DESK_REST_SHOT` datar di atas meja.
 * - Pada p = 0 -> 0.065: bertransisi mulus ke koreografi 11 tahap (pan Addendum/QRIS, dolly zoom Pin & AI chip, orbit lembut)
 *   sambil menjaga `rotateX` desktop di 48°–54° dan `rotateY` di ±5° (mobile 48°->46°, x=0).
 */
export function studioCameraAt(p: number, variant: PoseVariant = "desktop"): CameraPose {
  const progress = clamp01(p);
  const isMobile = variant !== "desktop";
  const storyCam = isMobile ? horizontalMobileCamera(progress) : horizontalDesktopCamera(progress);
  const t = sg(progress, 0.002, 0.065);
  if (t >= 1) return storyCam;
  const restShot = isMobile ? DESK_REST_SHOT.mobile : DESK_REST_SHOT.desktop;
  return mixCameraPose(restShot, storyCam, t);
}

/**
 * Redam paralaks kursor di panggung meja studio:
 * - Mati total (ZERO_IDLE_OFFSET) saat kartu masih diam di atas meja (`isRestingOnDesk`).
 * - Aktif lembut (0.45x X, 0.55x Y) setelah panggung cerita terangkat.
 */
export function studioIdleCameraOffset(offset: IdleOffset, lift: StoryStageLift): IdleOffset {
  if (lift.isRestingOnDesk) return ZERO_IDLE_OFFSET;
  return {
    ...offset,
    cameraRotateX: offset.cameraRotateX * 0.45 + 0,
    cameraRotateY: offset.cameraRotateY * 0.55 + 0,
  };
}
