"use client";

import styles from "./hero.module.css";
import { POSTER_STAGE_HEIGHT, POSTER_STAGE_WIDTH, desktopPosterPath, posterPath } from "./posters";
import { STEPS } from "./timeline";

const STEP_INDICES = Array.from({ length: STEPS.length }, (_, i) => i);

/** Jalur cadangan statis: tampil sebelum canvas siap (tahap 1), tanpa WebGL, atau saat reduced-motion (crossfade). */
export default function HeroPosters({
  step,
  preloadAll,
}: {
  step: number;
  preloadAll: boolean;
}) {
  const indices = preloadAll ? STEP_INDICES : [0];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
      <div className={styles.posterFrame}>
        {indices.map((i) => {
          const active = i === step;
          return (
            <picture
              key={i}
              className={`absolute inset-0 block transition-opacity duration-300 ease-out ${
                active ? "opacity-100" : "opacity-0"
              }`}
            >
              {/* Jalur canvas: poster tahap 1 desktop memakai kamera desktop agar tidak melompat saat canvas siap. */}
              {i === 0 && !preloadAll && (
                <>
                  <source srcSet={desktopPosterPath("dark")} media="(min-width: 768px) and (prefers-color-scheme: dark)" />
                  <source srcSet={desktopPosterPath("light")} media="(min-width: 768px)" />
                </>
              )}
              <source srcSet={posterPath(i, "dark")} media="(prefers-color-scheme: dark)" />
              <img
                src={posterPath(i, "light")}
                alt=""
                width={POSTER_STAGE_WIDTH}
                height={POSTER_STAGE_HEIGHT}
                decoding="async"
                fetchPriority={i === 0 ? "high" : "auto"}
                className="block size-full select-none"
              />
            </picture>
          );
        })}
      </div>
    </div>
  );
}
