import { clamp01, lerp, sg } from "./timeline.ts";

/** Baris-baris paragraf outro yang dianimasikan naik per baris (harus persis sama dengan HERO_COPY.outroBody). */
export const OUTRO_BODY_LINES = [
  "Sealed menjaga kesepakatan Freelancer dan Klien",
  "dari Brief sampai lunas, dengan seluruh Tagihan",
  "dan Pembayaran tercatat rapi dalam Paket Bukti.",
] as const;

/** Parameter ritme animasi ketik kata per kata di section outro. */
export const OUTRO_TYPING_CONFIG = {
  /** Jeda singkat setelah kartu masuk viewport agar kartu sempat terangkat sebelum ketikan mulai. */
  titleStartDelay: 0.16,
  /** Jarak waktu antar kata pada judul ("Mulai proyek pertamamu"). */
  titleWordInterval: 0.14,
  /** Jeda alami setelah judul selesai sebelum paragraf deskripsi mulai diketik. */
  bodyPauseAfterTitle: 0.16,
  /** Jarak waktu antar kata pada paragraf deskripsi. */
  bodyWordInterval: 0.08,
  /** Jeda tambahan singkat sesudah kata bertanda baca koma/titik koma agar terasa alami. */
  commaPause: 0.12,
  /** Durasi tiap kata muncul dengan clip + lift halus. */
  wordRevealDuration: 0.18,
  /** Waktu kursor ketik bertahan berkedip sesudah kata terakhir sebelum memudar. */
  caretHoldAfterLastWord: 0.72,
  /** Durasi pudar kursor ketik di akhir. */
  caretFadeDuration: 0.28,
} as const;

export type TypedWordItem = {
  /** Indeks global lintas judul + paragraf (0-based) agar kursor berpindah mulus dari judul ke isi. */
  readonly index: number;
  readonly word: string;
  /** Waktu mulai kemunculan kata dalam detik sejak kartu masuk viewport. */
  readonly delay: number;
};

export type OutroTypingTimeline = {
  readonly titleWords: readonly TypedWordItem[];
  readonly bodyWords: readonly TypedWordItem[];
  readonly totalWords: number;
  readonly lastWordDelay: number;
  readonly caretFadeStartAt: number;
  readonly caretDoneAt: number;
  readonly ctaDelay: number;
  readonly noteDelay: number;
};

export type OutroScrollState = {
  readonly cardY: number;
  readonly cardScale: number;
  readonly cardOpacity: number;
  readonly arcsY: number;
  readonly arcsScale: number;
  readonly arcsOpacity: number;
};

/** Pecah teks menjadi daftar kata non-kosong tanpa mengubah tanda baca. */
export function splitWords(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  return trimmed.split(/\s+/);
}

/**
 * Susun jadwal animasi ketik kata per kata untuk judul lalu paragraf outro secara berurutan.
 * Tombol CTA dan catatan Klien muncul sesudah judul selesai agar pengguna tidak menunggu seluruh paragraf.
 */
export function buildOutroTypingTimeline(title: string, body: string): OutroTypingTimeline {
  const rawTitle = splitWords(title);
  const rawBody = splitWords(body);

  const titleWords: TypedWordItem[] = [];
  let cursor = OUTRO_TYPING_CONFIG.titleStartDelay;
  let globalIndex = 0;

  for (const word of rawTitle) {
    titleWords.push({ index: globalIndex, word, delay: Number(cursor.toFixed(4)) });
    globalIndex += 1;
    cursor += OUTRO_TYPING_CONFIG.titleWordInterval;
  }

  const titleFinishedAt =
    titleWords.length > 0
      ? titleWords[titleWords.length - 1].delay + OUTRO_TYPING_CONFIG.wordRevealDuration
      : OUTRO_TYPING_CONFIG.titleStartDelay;

  const bodyWords: TypedWordItem[] = [];
  cursor = titleFinishedAt + OUTRO_TYPING_CONFIG.bodyPauseAfterTitle;

  for (const word of rawBody) {
    bodyWords.push({ index: globalIndex, word, delay: Number(cursor.toFixed(4)) });
    globalIndex += 1;
    const hasPausePunctuation = /[,;:]$/.test(word);
    cursor += OUTRO_TYPING_CONFIG.bodyWordInterval + (hasPausePunctuation ? OUTRO_TYPING_CONFIG.commaPause : 0);
  }

  const allWords = [...titleWords, ...bodyWords];
  const lastWordDelay = allWords.length > 0 ? allWords[allWords.length - 1].delay : 0;
  const lastWordEndAt = lastWordDelay + OUTRO_TYPING_CONFIG.wordRevealDuration;
  const caretFadeStartAt = Number((lastWordEndAt + OUTRO_TYPING_CONFIG.caretHoldAfterLastWord).toFixed(4));
  const caretDoneAt = Number((caretFadeStartAt + OUTRO_TYPING_CONFIG.caretFadeDuration).toFixed(4));

  return {
    titleWords,
    bodyWords,
    totalWords: allWords.length,
    lastWordDelay,
    caretFadeStartAt,
    caretDoneAt,
    ctaDelay: Number((titleFinishedAt + 0.08).toFixed(4)),
    noteDelay: Number((titleFinishedAt + 0.2).toFixed(4)),
  };
}

/** Hitung jumlah kata yang sudah diketik pada waktu `elapsedSeconds` sejak kartu masuk viewport. */
export function countRevealedWordsAt(timeline: OutroTypingTimeline, elapsedSeconds: number): number {
  let count = 0;
  for (const item of timeline.titleWords) {
    if (elapsedSeconds >= item.delay) count += 1;
  }
  for (const item of timeline.bodyWords) {
    if (elapsedSeconds >= item.delay) count += 1;
  }
  return count;
}

/**
 * Hitung transformasi berbasis scroll (`p` 0–1 dari `useScroll` section outro).
 * Saat `p >= 0.78` atau `reduceMotion === true`, posisi kembali persis ke desain statis (y=0, scale=1, arcsOpacity=0.45).
 */
export function outroScrollStateAt(p: number, reduceMotion = false): OutroScrollState {
  if (reduceMotion) {
    return {
      cardY: 0,
      cardScale: 1,
      cardOpacity: 1,
      arcsY: 0,
      arcsScale: 1,
      arcsOpacity: 0.45,
    };
  }

  const progress = clamp01(p);
  const cardLift = sg(progress, 0.04, 0.72);
  const cardFade = sg(progress, 0.02, 0.56);
  const arcsReveal = sg(progress, 0, 0.78);

  return {
    cardY: lerp(48, 0, cardLift),
    cardScale: lerp(0.96, 1, cardLift),
    cardOpacity: lerp(0.12, 1, cardFade),
    arcsY: lerp(40, 0, arcsReveal),
    arcsScale: lerp(0.9, 1, arcsReveal),
    arcsOpacity: lerp(0.14, 0.45, arcsReveal),
  };
}
