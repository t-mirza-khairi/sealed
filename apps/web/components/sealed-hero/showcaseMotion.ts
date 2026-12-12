import { clamp01, lerp, sg } from "./timeline.ts";

export type ShowcaseStepIconId = "brief" | "shield" | "card" | "unlock";

export type ShowcaseStepItem = {
  readonly id: string;
  readonly icon: ShowcaseStepIconId;
  readonly title: string;
  readonly description: string;
};

/** Salinan teks section pengenalan Sealed sebelum outro; bebas istilah escrow. */
export const SHOWCASE_COPY = {
  eyebrow: "KAMI MEMPERSEMBAHKAN SEALED",
  titleLines: [
    "Untuk kerja kreatif",
    "yang layak dihargai",
    "sampai tuntas.",
  ] as const,
  description:
    "Sealed memberi Freelancer cara yang lebih profesional untuk menyepakati pekerjaan, menyerahkan hasil, dan menerima pembayaran tanpa kehilangan kendali atas file asli.",
  roles: ["Desainer", "Illustrator", "Fotografer", "Video editor"] as const,
  panelBadge: "Alur proyek aman",
  steps: [
    {
      id: "agree-brief",
      icon: "brief",
      title: "Sepakati brief",
      description: "Ruang lingkup dan nilai proyek tercatat.",
    },
    {
      id: "send-sealed",
      icon: "shield",
      title: "Kirim tersegel",
      description: "Klien melihat hasil tanpa file asli.",
    },
    {
      id: "confirm-paid",
      icon: "card",
      title: "Konfirmasi lunas",
      description: "Pembayaran terhubung ke proyek.",
    },
    {
      id: "unlock-original",
      icon: "unlock",
      title: "Buka file asli",
      description: "Akses diberikan otomatis setelah lunas.",
    },
  ] as readonly ShowcaseStepItem[],
  clientNote: "Klien cukup membuka tautan proyek, tanpa membuat akun.",
} as const;

/** Parameter timing animasi muncul satu per satu (stagger) pada section showcase. */
export const SHOWCASE_ANIMATION_CONFIG = {
  ease: [0.16, 1, 0.3, 1] as const,
  eyebrowDelay: 0.04,
  titleDelay: 0.14,
  descriptionDelay: 0.24,
  roleBaseDelay: 0.34,
  roleStagger: 0.08,
  panelDelay: 0.22,
  stepBaseDelay: 0.4,
  stepStagger: 0.16,
  stepDuration: 0.56,
  iconOffsetDelay: 0.06,
  footerDelay: 1.04,
} as const;

export type ShowcaseScrollState = {
  readonly copyY: number;
  readonly panelY: number;
  readonly panelScale: number;
};

export type ShowcaseItemTransition = {
  readonly duration: number;
  readonly delay: number;
  readonly ease: readonly [number, number, number, number];
};

/**
 * Hitung gerak paralaks halus berbasis scroll (`p` 0–1 dari `useScroll` section showcase).
 * Saat `p >= 0.48` atau `reduceMotion === true`, posisi duduk tepat di desain statis (y=0, scale=1).
 */
export function showcaseScrollStateAt(p: number, reduceMotion = false): ShowcaseScrollState {
  if (reduceMotion) {
    return {
      copyY: 0,
      panelY: 0,
      panelScale: 1,
    };
  }

  const progress = clamp01(p);
  const settle = sg(progress, 0.02, 0.48);

  return {
    copyY: lerp(22, 0, settle),
    panelY: lerp(34, 0, settle),
    panelScale: lerp(0.985, 1, settle),
  };
}

/** Hitung jadwal muncul satu per satu untuk 4 langkah alur proyek di panel kanan. */
export function showcaseStepTransition(index: number, reduceMotion = false): ShowcaseItemTransition {
  if (reduceMotion) {
    return {
      duration: 0,
      delay: 0,
      ease: SHOWCASE_ANIMATION_CONFIG.ease,
    };
  }

  const safeIndex = Math.max(0, index);
  return {
    duration: SHOWCASE_ANIMATION_CONFIG.stepDuration,
    delay: Number(
      (SHOWCASE_ANIMATION_CONFIG.stepBaseDelay + safeIndex * SHOWCASE_ANIMATION_CONFIG.stepStagger).toFixed(4),
    ),
    ease: SHOWCASE_ANIMATION_CONFIG.ease,
  };
}

/** Hitung jadwal muncul satu per satu untuk chip peran kreatif di kolom kiri. */
export function showcaseRoleTransition(index: number, reduceMotion = false): ShowcaseItemTransition {
  if (reduceMotion) {
    return {
      duration: 0,
      delay: 0,
      ease: SHOWCASE_ANIMATION_CONFIG.ease,
    };
  }

  const safeIndex = Math.max(0, index);
  return {
    duration: 0.44,
    delay: Number(
      (SHOWCASE_ANIMATION_CONFIG.roleBaseDelay + safeIndex * SHOWCASE_ANIMATION_CONFIG.roleStagger).toFixed(4),
    ),
    ease: SHOWCASE_ANIMATION_CONFIG.ease,
  };
}
