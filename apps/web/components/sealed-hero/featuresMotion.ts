import { clamp01, lerp, sg } from "./timeline.ts";

export type FeatureStatusRow = {
  readonly id: string;
  readonly label: string;
  readonly meta: string;
  readonly highlighted?: boolean;
};

export type FeaturePointItem = {
  readonly number: string;
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
};

/** Salinan teks section Fitur Unggulan sebelum outro; bebas istilah escrow. */
export const FEATURES_COPY = {
  eyebrow: "FITUR UNGGULAN",
  titleLine1: "Satu alur dari sepakat sampai",
  titleLine2: "lunas.",
  cardBadge: "Proyek aktif",
  cardClient: "Kopi Senja",
  cardProject: "Logo Kedai Kopi",
  cardStatus: "Menunggu pembayaran",
  cardTotalLabel: "Total tagihan",
  cardTotalValue: "Rp1.200.000",
  cardRows: [
    {
      id: "brief-approved",
      label: "Brief disetujui",
      meta: "12 Mei",
    },
    {
      id: "work-submitted",
      label: "Hasil kerja dikirim",
      meta: "18 Mei",
    },
    {
      id: "original-sealed",
      label: "File asli tersegel",
      meta: "Rp1.200.000",
      highlighted: true,
    },
  ] as readonly FeatureStatusRow[],
  points: [
    {
      number: "01",
      eyebrow: "MULAI DENGAN JELAS",
      title: "Brief yang disepakati",
      description:
        "Ruang lingkup, tenggat, nilai proyek, dan jumlah revisi dirangkum dalam satu halaman yang mudah dipahami Klien.",
    },
    {
      number: "02",
      eyebrow: "SERAHKAN DENGAN AMAN",
      title: "File tetap tersegel",
      description:
        "Klien dapat melihat pratinjau, tetapi file asli baru bisa diunduh setelah pembayaran dinyatakan lunas.",
    },
    {
      number: "03",
      eyebrow: "TAGIH TANPA CANGGUNG",
      title: "Tagihan terhubung ke proyek",
      description:
        "Status pembayaran selalu mengikuti proyeknya. Tidak perlu lagi mencocokkan transfer dengan percakapan lama.",
    },
  ] as readonly FeaturePointItem[],
} as const;

/** Parameter timing animasi scroll muncul satu-satu di section Fitur Unggulan. */
export const FEATURES_ANIMATION_CONFIG = {
  ease: [0.16, 1, 0.3, 1] as const,
  eyebrowDelay: 0.04,
  titleDelay: 0.12,
  cardDelay: 0.18,
  rowBaseDelay: 0.36,
  rowStagger: 0.14,
  rowDuration: 0.52,
  totalDelay: 0.8,
  pointBaseDelay: 0.26,
  pointStagger: 0.16,
  pointDuration: 0.58,
} as const;

export type FeaturesScrollState = {
  readonly cardY: number;
  readonly cardScale: number;
  readonly listY: number;
};

export type FeaturesItemTransition = {
  readonly duration: number;
  readonly delay: number;
  readonly ease: readonly [number, number, number, number];
};

/**
 * Hitung paralaks halus berbasis scroll (`p` 0–1 dari `useScroll` section Fitur Unggulan).
 * Saat `p >= 0.48` atau `reduceMotion === true`, posisi duduk tepat di desain statis.
 */
export function featuresScrollStateAt(p: number, reduceMotion = false): FeaturesScrollState {
  if (reduceMotion) {
    return {
      cardY: 0,
      cardScale: 1,
      listY: 0,
    };
  }

  const progress = clamp01(p);
  const settle = sg(progress, 0.02, 0.48);

  return {
    cardY: lerp(32, 0, settle),
    cardScale: lerp(0.985, 1, settle),
    listY: lerp(22, 0, settle),
  };
}

/** Jadwal muncul satu per satu baris status di kartu proyek kiri. */
export function featureCardRowTransition(index: number, reduceMotion = false): FeaturesItemTransition {
  if (reduceMotion) {
    return { duration: 0, delay: 0, ease: FEATURES_ANIMATION_CONFIG.ease };
  }
  const safeIndex = Math.max(0, index);
  return {
    duration: FEATURES_ANIMATION_CONFIG.rowDuration,
    delay: Number((FEATURES_ANIMATION_CONFIG.rowBaseDelay + safeIndex * FEATURES_ANIMATION_CONFIG.rowStagger).toFixed(4)),
    ease: FEATURES_ANIMATION_CONFIG.ease,
  };
}

/** Jadwal muncul satu per satu poin 01–03 di kolom kanan. */
export function featurePointTransition(index: number, reduceMotion = false): FeaturesItemTransition {
  if (reduceMotion) {
    return { duration: 0, delay: 0, ease: FEATURES_ANIMATION_CONFIG.ease };
  }
  const safeIndex = Math.max(0, index);
  return {
    duration: FEATURES_ANIMATION_CONFIG.pointDuration,
    delay: Number(
      (FEATURES_ANIMATION_CONFIG.pointBaseDelay + safeIndex * FEATURES_ANIMATION_CONFIG.pointStagger).toFixed(4),
    ),
    ease: FEATURES_ANIMATION_CONFIG.ease,
  };
}
