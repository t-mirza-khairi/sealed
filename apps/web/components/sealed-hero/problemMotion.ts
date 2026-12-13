import { clamp01, lerp, sg } from "./timeline.ts";

export type ProblemCardIconId = "lock" | "refresh" | "check";

export type ProblemCardItem = {
  readonly id: string;
  readonly icon: ProblemCardIconId;
  readonly title: string;
  readonly description: string;
};

/** Salinan teks bagian masalah sebelum outro; istilah domain mengikuti GLOSSARY.md dan bebas frasa escrow. */
export const PROBLEM_COPY = {
  eyebrow: "MASALAH YANG KAMI SELESAIKAN",
  titleLine1: "Kerja sudah selesai. Kepastian",
  titleLine2: "belum tentu.",
  cards: [
    {
      id: "file-before-paid",
      icon: "lock",
      title: "File dikirim sebelum lunas",
      description:
        "Hasil kerja berpindah tangan saat pembayaran belum jelas. Posisi Freelancer jadi lemah ketika penagihan tertunda.",
    },
    {
      id: "endless-revisions",
      icon: "refresh",
      title: "Revisi tidak pernah benar-benar selesai",
      description:
        "Permintaan tambahan tersebar di banyak chat, tanpa batas ruang lingkup yang disepakati bersama.",
    },
    {
      id: "scattered-evidence",
      icon: "check",
      title: "Bukti proyek tercecer",
      description:
        "Brief, persetujuan, tagihan, dan pembayaran tersimpan di tempat berbeda ketika justru paling dibutuhkan.",
    },
  ] as readonly ProblemCardItem[],
  quote:
    "Banyak proyek bermasalah bukan karena kualitas pekerjaan, tetapi karena kesepakatan dan penyerahan tidak tercatat dengan rapi.",
} as const;

/** Parameter kurva dan ritme animasi scroll Framer Motion pada section masalah. */
export const PROBLEM_ANIMATION_CONFIG = {
  ease: [0.16, 1, 0.3, 1] as const,
  eyebrowDuration: 0.55,
  titleDuration: 0.68,
  titleDelay: 0.08,
  cardDuration: 0.68,
  cardBaseDelay: 0.16,
  cardStagger: 0.12,
  iconOffsetDelay: 0.08,
  quoteDuration: 0.65,
  quoteDelay: 0.44,
} as const;

export type ProblemScrollState = {
  readonly contentY: number;
  readonly contentScale: number;
};

export type ProblemCardTransition = {
  readonly duration: number;
  readonly delay: number;
  readonly ease: readonly [number, number, number, number];
};

/**
 * Hitung pergeseran halus berbasis scroll (`p` 0–1 dari `useScroll` section masalah).
 * Saat `p >= 0.48` atau `reduceMotion === true`, posisi duduk tepat di desain statis (y=0, scale=1).
 */
export function problemScrollStateAt(p: number, reduceMotion = false): ProblemScrollState {
  if (reduceMotion) {
    return {
      contentY: 0,
      contentScale: 1,
    };
  }

  const progress = clamp01(p);
  const settle = sg(progress, 0.02, 0.48);

  return {
    contentY: lerp(28, 0, settle),
    contentScale: lerp(0.985, 1, settle),
  };
}

/** Hitung konfigurasi transisi staggered tiap kartu masalah. */
export function problemCardTransition(index: number, reduceMotion = false): ProblemCardTransition {
  if (reduceMotion) {
    return {
      duration: 0,
      delay: 0,
      ease: PROBLEM_ANIMATION_CONFIG.ease,
    };
  }

  const safeIndex = Math.max(0, index);
  return {
    duration: PROBLEM_ANIMATION_CONFIG.cardDuration,
    delay: Number((PROBLEM_ANIMATION_CONFIG.cardBaseDelay + safeIndex * PROBLEM_ANIMATION_CONFIG.cardStagger).toFixed(4)),
    ease: PROBLEM_ANIMATION_CONFIG.ease,
  };
}
