import { STEPS } from "./timeline.ts";

export const POSTER_STAGE_WIDTH = 880;
export const POSTER_STAGE_HEIGHT = 560;
export const FONT_SYNC_TIMEOUT_MS = 1200;
export const WEBGL_FIRST_FRAME_TIMEOUT_MS = 3500;

export type CanvasReadyAction = "ready" | "fallback" | "wait";

/**
 * Tentukan apakah poster boleh disembunyikan: hanya setelah konteks WebGL dibuat,
 * minimal satu frame 3D tergambar, dan teks SDF siap (atau melewati batas tunggu font).
 * Jika WebGL tidak kunjung menggambar melewati WEBGL_FIRST_FRAME_TIMEOUT_MS, alihkan ke poster statis.
 */
export function resolveCanvasReadyAction({
  canvasCreated,
  frameRendered,
  briefReady,
  elapsedMs,
}: {
  canvasCreated: boolean;
  frameRendered: boolean;
  briefReady: boolean;
  elapsedMs: number;
}): CanvasReadyAction {
  if (canvasCreated && frameRendered && (briefReady || elapsedMs >= FONT_SYNC_TIMEOUT_MS)) {
    return "ready";
  }
  if (!frameRendered && elapsedMs >= WEBGL_FIRST_FRAME_TIMEOUT_MS) {
    return "fallback";
  }
  return "wait";
}

export type HeroDisplayMode = {
  mountCanvas: boolean;
  showPosters: boolean;
  preloadAllPosters: boolean;
};

/** Clamp index tahap ke 0..STEPS.length-1 dan kembalikan path aset WebP Light Mode statisnya. */
export function posterPath(step: number): string {
  const clamped = Math.max(0, Math.min(STEPS.length - 1, Math.trunc(step)));
  const index = String(clamped + 1).padStart(2, "0");
  return `/hero-posters/step-${index}-light.webp`;
}

/** Poster tahap 1 untuk viewport desktop: kamera desktop berbeda dari poster mobile, jadi serah-terima ke canvas tanpa lompatan. */
export function desktopPosterPath(): string {
  return "/hero-posters/step-01-desktop-light.webp";
}

/** Seluruh 12 jalur poster Light Mode (11 tahap + 1 komposisi awal desktop). */
export function allPosterPaths(): string[] {
  return [...STEPS.map((_, i) => posterPath(i)), desktopPosterPath()];
}

/** Progress p yang dipakai untuk merender poster akhir tahap ke-i (tahap 1 tepat di p=0 agar seragam dengan canvas awal). */
export function posterProgressForStep(step: number): number {
  if (step <= 0) return 0;
  const clamped = Math.min(STEPS.length - 1, Math.trunc(step));
  return STEPS[clamped].settleAt ?? STEPS[clamped + 1]?.captionAt ?? 1;
}

/** Tentukan kapan canvas three.js dipasang dan kapan jalur cadangan poster ditampilkan. */
export function resolveHeroDisplayMode({
  reduceMotion,
  webglSupported,
  canvasReady,
}: {
  reduceMotion: boolean | null;
  webglSupported: boolean | null;
  canvasReady: boolean;
}): HeroDisplayMode {
  // Tunggu cek klien (webglSupported !== null) agar hidrasi awal selalu cocok dengan SSR (1 poster tahap 1).
  const settled = webglSupported !== null;
  const fallback = settled && (reduceMotion === true || webglSupported === false);
  return {
    // Tunggu reduceMotion === false agar canvas tidak sempat di-mount sebelum preferensi klien terbaca.
    mountCanvas: settled && !fallback && reduceMotion === false && webglSupported === true,
    showPosters: !settled || fallback || !canvasReady,
    preloadAllPosters: fallback,
  };
}

/** Cek dukungan WebGL di browser dan langsung lepaskan konteks ujinya agar slot GPU tidak tertahan. */
export function detectWebGLSupport(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl");
    if (!gl) return false;
    if ("getExtension" in gl && typeof gl.getExtension === "function") {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
    return true;
  } catch {
    return false;
  }
}
