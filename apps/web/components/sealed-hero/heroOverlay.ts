import { clamp01, sg } from "./timeline.ts";

/** Ambang progress scroll saat kartu intro meluncur keluar dan HUD atas + rail tahap mengambil alih fokus. */
export const INTRO_SCROLL_THRESHOLD = 0.042;

export type HeroOverlayState = {
  /** True setelah pengunjung melewati intro (p > 0.042); memindahkan akses fokus dari intro ke HUD & rail. */
  readonly scrolledPastIntro: boolean;
  /** True saat kartu intro desktop & kanopi mobile harus inert + aria-hidden agar bebas ghost keyboard focus. */
  readonly introInert: boolean;
  /** True saat HUD atas & rail tahap harus inert + aria-hidden sebelum pengunjung menggulir cerita. */
  readonly hudInert: boolean;
  readonly introOpacity: number;
  readonly desktopCardX: number;
  readonly mobileIntroY: number;
  readonly hudOpacity: number;
  readonly hudY: number;
};

/** Salinan teks hero & outro Varian B (Split Galeri): seluruh istilah mengikuti GLOSSARY.md dan bebas frasa escrow. */
export const HERO_COPY = {
  title: "File asli tetap tersegel sampai pembayaran lunas",
  desktopSubtitle:
    "Freelancer tak perlu menyerahkan file sebelum dibayar, dan setiap kesepakatan dengan Klien tercatat sebagai bukti.",
  mobileSubtitle:
    "Freelancer tak perlu menyerahkan file sebelum dibayar; setiap kesepakatan tercatat sebagai bukti.",
  clientNoteShort: "Klien tak perlu buat akun — cukup buka link proyek.",
  desktopScrollHint: "Scroll untuk mengangkat Brief dari meja",
  mobileScrollHint: "Scroll untuk mengangkat Brief",
  outroTitle: "Mulai proyek pertamamu",
  outroBody:
    "Sealed menjaga kesepakatan Freelancer dan Klien dari Brief sampai lunas, dengan seluruh Tagihan dan Pembayaran tercatat rapi dalam Paket Bukti.",
  outroClientNote:
    "Klien tak perlu membuat akun — cukup buka link proyek yang dikirim Freelancer.",
} as const;

/**
 * Hitung status visibilitas, gerak, dan aksesibilitas fokus (`inert` + `aria-hidden`)
 * antara kartu intro/kanopi mobile dan HUD/rail pada progress scroll `p`.
 */
export function heroOverlayStateAt(p: number, reduceMotion = false): HeroOverlayState {
  const progress = clamp01(p);
  const scrolledPastIntro = progress > INTRO_SCROLL_THRESHOLD;

  if (reduceMotion) {
    return {
      scrolledPastIntro,
      introInert: scrolledPastIntro,
      hudInert: !scrolledPastIntro,
      introOpacity: scrolledPastIntro ? 0 : 1,
      desktopCardX: 0,
      mobileIntroY: 0,
      hudOpacity: scrolledPastIntro ? 1 : 0,
      hudY: 0,
    };
  }

  return {
    scrolledPastIntro,
    introInert: scrolledPastIntro,
    hudInert: !scrolledPastIntro,
    introOpacity: 1 - sg(progress, 0.005, 0.048),
    desktopCardX: -56 * sg(progress, 0.005, 0.055) + 0,
    mobileIntroY: -22 * sg(progress, 0.005, 0.05) + 0,
    hudOpacity: sg(progress, 0.032, 0.062),
    hudY: -12 * (1 - sg(progress, 0.032, 0.062)) + 0,
  };
}
