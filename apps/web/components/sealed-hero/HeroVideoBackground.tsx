"use client";

import { useEffect, useRef, useState } from "react";
import { motion, type MotionValue, useTransform } from "motion/react";
import styles from "./hero.module.css";
import { HERO_VIDEO_POSTER_SRC, HERO_VIDEO_SRC } from "./videoBackground";

/** Latar video meja kerja penuh-layar dengan poster WebP segera tampil dan scrim kontras di atasnya. */
export default function HeroVideoBackground({
  p,
  wash,
  shouldPlay,
  preload,
  showVideo,
  onVideoError,
  onAutoplayBlocked,
}: {
  p: MotionValue<number>;
  wash: MotionValue<string>;
  shouldPlay: boolean;
  preload: "none" | "metadata";
  showVideo: boolean;
  onVideoError: () => void;
  onAutoplayBlocked: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoReady, setVideoReady] = useState(false);
  const onAutoplayBlockedRef = useRef(onAutoplayBlocked);
  onAutoplayBlockedRef.current = onAutoplayBlocked;
  const focusDim = useTransform(p, [0, 0.08], [0, 0.16]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !showVideo) return;
    // Setel properti DOM secara imperatif karena atribut muted React tidak selalu terbawa saat hidrasi SSR.
    el.muted = true;
    el.defaultMuted = true;
    if (el.readyState >= 2) {
      setVideoReady(true);
    }
    if (shouldPlay) {
      el.play()?.catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (typeof err === "object" && err !== null && "name" in err && (err as { name?: string }).name === "AbortError") {
          return;
        }
        onAutoplayBlockedRef.current();
      });
    } else {
      el.pause();
    }
  }, [shouldPlay, showVideo]);

  return (
    <div aria-hidden className={styles.videoBackdrop}>
      <img
        src={HERO_VIDEO_POSTER_SRC}
        alt=""
        width={1280}
        height={720}
        decoding="async"
        fetchPriority="high"
        className={styles.videoMedia}
      />
      {showVideo && (
        <video
          ref={videoRef}
          src={HERO_VIDEO_SRC}
          poster={HERO_VIDEO_POSTER_SRC}
          muted
          loop
          playsInline
          disablePictureInPicture
          disableRemotePlayback
          aria-hidden="true"
          tabIndex={-1}
          preload={preload}
          onLoadedData={() => setVideoReady(true)}
          onCanPlay={() => setVideoReady(true)}
          onError={onVideoError}
          className={`${styles.videoMedia} transition-opacity duration-500 motion-reduce:transition-none ${
            videoReady ? "opacity-100" : "opacity-0"
          }`}
        />
      )}
      <div className={`pointer-events-none absolute inset-0 ${styles.videoScrim}`} />
      <div className={`pointer-events-none absolute inset-0 ${styles.videoVignette}`} />
      <motion.div className="pointer-events-none absolute inset-0 bg-[#0e0d0c]" style={{ opacity: focusDim }} />
      <motion.div className="pointer-events-none absolute inset-0" style={{ background: wash, opacity: 0.14 }} />
    </div>
  );
}
