// THROWAWAY PROTOTYPE — Tema Light Mode teal ala /login & DESIGN.md,
// kamera sinematis 11 tahap yang meluncur di atas meja horizontal (pan X/Y, dolly zoom Z, orbit halus)
// tanpa pernah mengangkat/memiringkan meja, serta kurva angkat khusus item cerita.

import { HERO_THEME, type HeroTheme } from "@/components/sealed-hero/three/theme";
import { DESKTOP_SHOTS, type CameraPose, type PoseVariant } from "@/components/sealed-hero/pose";
import { STEPS, lerp, sg, stepAt } from "@/components/sealed-hero/timeline";

export type HeroVariantId = "A" | "B" | "C";

/**
 * Tema Three.js Light Mode yang menyelaraskan aksen digital (chip Penjaga Scope, hash thread Paket Bukti)
 * ke keluarga teal /login dengan kontras WCAG AA >= 4.5:1.
 */
export const PROTOTYPE_TEAL_THEME: HeroTheme = {
  ...HERO_THEME.light,
  deskBase: "#f5f5f7",
  deskGrain: "#c4bab0",
  deskHighlight: "#ffffff",
  aiBg: "#ffffff",
  aiBorder: "#4ad0be",
  aiInk: "#11786c",
  aiConfirmedBg: "#158477",
  aiConfirmedBorder: "#0e6359",
  aiConfirmedInk: "#ffffff",
  hashThread: "#158477",
  ambientIntensity: 1.48,
  keyLightIntensity: 1.95,
  keyLightColor: "#fffdf9",
  environmentIntensity: 0.72,
  shadowOpacity: 0.24,
};

/** Z puncak alas meja 3D; tepat di bawah bidang bayangan (-0.06) agar tidak saling menimpa. */
export const PROTO_DESK_TOP_Z = -0.064;

/** Offset Z awal Brief agar punggung folio (-0.029) menempel rapat di alas meja saat p = 0. */
const BRIEF_REST_OFFSET_Z = -0.03;

export type BriefLiftTransform = {
  /** Nilai 0 saat menempel diam di meja (p = 0), naik ke 1 saat item cerita terangkat penuh (p >= 0.065). */
  lift: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  rotateXRad: number;
  rotateZRad: number;
  /** True hanya saat benar-benar diam menempel di meja. */
  isRestingOnDesk: boolean;
};

/**
 * Transformasi angkat KHUSUS panggung item cerita (Brief -> Paket Bukti).
 * Meja & prop tetap berada di luar grup ini sehingga selalu menapak horizontal di tempatnya.
 */
export function storyStageLiftAt(p: number, poseVariant: PoseVariant, variantId: HeroVariantId): BriefLiftTransform {
  const u = sg(p, 0.002, 0.065);
  const isRestingOnDesk = p < 0.003;
  const isMobile = poseVariant !== "desktop";

  const offersLift = sg(p, 0.07, 0.13) * (1 - sg(p, 0.18, 0.24));
  const midStageLift = sg(p, 0.16, 0.25);
  const evidenceLift = sg(p, 0.89, 0.96);

  const stageYOffset =
    offersLift * 0.55 +
    midStageLift * 0.35 +
    evidenceLift * 0.85;
  const stageZBoost =
    offersLift * 0.22 +
    midStageLift * 0.36 +
    evidenceLift * 0.3;

  const targetRotX = isMobile ? 0.64 : variantId === "C" ? 0.72 : 0.7;
  const baseLiftY = isMobile ? -0.92 : variantId === "C" ? -1.14 : -1.02;
  const baseLiftZ = isMobile ? 0.95 : 1.04;

  return {
    lift: u,
    offsetX: 0,
    offsetY: lerp(0, baseLiftY, u) + stageYOffset,
    offsetZ: lerp(BRIEF_REST_OFFSET_Z, baseLiftZ, u) + stageZBoost,
    rotateXRad: lerp(0, targetRotX, u),
    rotateZRad: 0,
    isRestingOnDesk,
  };
}

/** Alias status lift untuk HUD / PrototypeSwitcher. */
export function briefLiftAt(p: number, variantId: HeroVariantId): BriefLiftTransform {
  return storyStageLiftAt(p, "desktop", variantId);
}

function mixCamera(a: CameraPose, b: CameraPose, t: number): CameraPose {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
    rotateX: lerp(a.rotateX, b.rotateX, t),
    rotateY: lerp(a.rotateY, b.rotateY, t),
    perspectiveOriginX: lerp(a.perspectiveOriginX, b.perspectiveOriginX, t),
    perspectiveOriginY: lerp(a.perspectiveOriginY, b.perspectiveOriginY, t),
  };
}

/**
 * Konversi bidikan `DESKTOP_SHOTS` (11 tahap cerita) ke ruang meja horizontal:
 * - Mempertahankan seluruh koreografi pan kiri/kanan (`fx`), gerak vertikal (`fy`), dan dolly zoom (`z`)
 *   (mis. zoom-in ke Pin & Chip AI, geser kiri ke Addendum, geser kanan ke Struk QRIS, lalu Paket Bukti).
 * - Menjaga `rotateX` tetap di kisaran duduk meja horizontal (`48°–54°`) dan orbit `rotateY` halus (`±5°`),
 *   sehingga kamera terasa hidup & sinematis TANPA pernah mengangkat atau memiringkan meja jadi vertikal.
 */
function horizontalStoryCamera(p: number, variantId: HeroVariantId): CameraPose {
  const i = stepAt(p);
  const from = DESKTOP_SHOTS[Math.max(0, i - 1)];
  const to = DESKTOP_SHOTS[i];
  const t = i === 0 ? 1 : sg(p, STEPS[i].captionAt, STEPS[i].restAt);

  const fx = lerp(from.fx, to.fx, t);
  const fy = lerp(from.fy, to.fy, t);
  const dz = lerp(from.z, to.z, t);
  const drx = lerp(from.rotateX, to.rotateX, t);
  const dry = lerp(from.rotateY, to.rotateY, t);

  const baseY = variantId === "C" ? 190 : 175;
  const baseZ = variantId === "C" ? 80 : 75;

  return {
    // Pan horizontal penuh mengikuti objek aktif (Addendum kiri, Struk QRIS kanan, Chip AI kanan-atas).
    x: -fx * 0.85 + 0,
    // Pergerakan vertikal mengikuti fokus tiap tahap (menarik chip AI di atas Preview turun masuk tengah layar).
    y: baseY - fy * 0.92 + 0,
    // Dolly zoom maju-mundur: dramatis saat close-up Pin & Chip AI namun tetap menjaga chip di bawah navbar.
    z: baseZ + (dz - 100) * 0.52,
    // Tetap di sudut duduk meja horizontal (48°–54°) — hanya variasi sinematis ±3°, meja tak pernah terangkat.
    rotateX: 50 + (drx - 12) * 0.25,
    // Orbit lembut (±4–5°) untuk kedalaman paralaks 3D tanpa membuat horizon meja miring diagonal.
    rotateY: Math.max(-5, Math.min(5, dry * 0.24)),
    perspectiveOriginX: 50,
    perspectiveOriginY: variantId === "C" ? 54 : 52,
  };
}

/**
 * Kamera mobile (390px) dengan drift & dolly lembut di sudut meja horizontal (46°–50°).
 */
function horizontalMobileCamera(p: number, variantId: HeroVariantId): CameraPose {
  const baseY = variantId === "C" ? 155 : 145;
  const i = stepAt(p);
  const from = DESKTOP_SHOTS[Math.max(0, i - 1)];
  const to = DESKTOP_SHOTS[i];
  const t = i === 0 ? 1 : sg(p, STEPS[i].captionAt, STEPS[i].restAt);
  const dz = lerp(from.z, to.z, t);

  return {
    x: 0,
    y: baseY - lerp(0, 22, sg(p, 0.88, 1)),
    z: 10 + (dz - 80) * 0.32,
    rotateX: lerp(48, 46, p),
    rotateY: lerp(0, -2.5, sg(p, 0.06, 0.5)) * (1 - sg(p, 0.85, 1)),
    perspectiveOriginX: 50,
    perspectiveOriginY: variantId === "C" ? 52 : 50,
  };
}

/**
 * Kamera gabungan:
 * - Di `p = 0`: sudut duduk meja horizontal 100% datar (`rotateX: 52°`, `rotateY: 0°`).
 * - Di `p = 0 → 0.065`: transisi mulus ke `horizontalStoryCamera` (pan, dolly zoom, orbit lembut 11 tahap)
 *   sambil menjaga meja & prop tetap horizontal di bawah item cerita yang terangkat.
 */
export function variantCameraAt(p: number, poseVariant: PoseVariant, variantId: HeroVariantId): CameraPose {
  const isMobile = poseVariant !== "desktop";
  const storyCam = isMobile ? horizontalMobileCamera(p, variantId) : horizontalStoryCamera(p, variantId);
  const t = sg(p, 0.002, 0.065);
  if (t >= 1) return storyCam;

  let deskShot: CameraPose;
  if (variantId === "B") {
    deskShot = isMobile
      ? { x: 0, y: 145, z: 10, rotateX: 48, rotateY: 0, perspectiveOriginX: 50, perspectiveOriginY: 50 }
      : { x: 185, y: 122, z: -25, rotateX: 52, rotateY: 0, perspectiveOriginX: 52, perspectiveOriginY: 52 };
  } else if (variantId === "C") {
    deskShot = isMobile
      ? { x: 0, y: 155, z: 10, rotateX: 48, rotateY: 0, perspectiveOriginX: 50, perspectiveOriginY: 52 }
      : { x: 0, y: 172, z: 110, rotateX: 52, rotateY: 0, perspectiveOriginX: 50, perspectiveOriginY: 54 };
  } else {
    deskShot = isMobile
      ? { x: 0, y: 120, z: 25, rotateX: 48, rotateY: 0, perspectiveOriginX: 50, perspectiveOriginY: 50 }
      : { x: 0, y: 150, z: 95, rotateX: 52, rotateY: 0, perspectiveOriginX: 50, perspectiveOriginY: 52 };
  }

  return mixCamera(deskShot, storyCam, t);
}
