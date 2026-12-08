export const HERO_VIDEO_SRC = "/media/hero-desk-bg.mp4";
export const HERO_VIDEO_POSTER_SRC = "/media/hero-desk-bg-poster.webp";

export type HeroVideoPlaybackInput = {
  hydrated: boolean;
  reduceMotion: boolean | null;
  userPaused: boolean | null;
  inView: boolean;
  pageVisible: boolean;
  videoError: boolean;
};

export type HeroVideoPlaybackState = {
  showVideo: boolean;
  preload: "none" | "metadata";
  shouldPlay: boolean;
  ariaLabel: string;
  shortLabel: string;
};

/** Hitung status pemutaran, preload, dan label kontrol aksesibel untuk video latar hero. */
export function resolveHeroVideoState({
  hydrated,
  reduceMotion,
  userPaused,
  inView,
  pageVisible,
  videoError,
}: HeroVideoPlaybackInput): HeroVideoPlaybackState {
  const showVideo = !videoError;
  if (!hydrated) {
    return {
      showVideo,
      preload: "none",
      shouldPlay: false,
      ariaLabel: "Putar video latar",
      shortLabel: "Putar latar",
    };
  }

  const preload: "none" | "metadata" =
    videoError || reduceMotion === null || (reduceMotion === true && userPaused !== false)
      ? "none"
      : "metadata";

  let shouldPlay = false;
  if (!videoError && inView && pageVisible) {
    if (userPaused === true) {
      shouldPlay = false;
    } else if (userPaused === false) {
      shouldPlay = true;
    } else {
      shouldPlay = reduceMotion === false;
    }
  }

  return {
    showVideo,
    preload,
    shouldPlay,
    ariaLabel: shouldPlay ? "Jeda video latar" : "Putar video latar",
    shortLabel: shouldPlay ? "Jeda latar" : "Putar latar",
  };
}
