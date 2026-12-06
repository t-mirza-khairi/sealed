import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { poseAt, stageScaleForViewport } from "./pose.ts";
import { STEPS } from "./timeline.ts";
import {
  POSTER_STAGE_HEIGHT,
  POSTER_STAGE_WIDTH,
  POSTER_THEMES,
  desktopPosterPath,
  detectWebGLSupport,
  posterPath,
  posterProgressForStep,
  resolveHeroDisplayMode,
} from "./posters.ts";

test("posterPath generates 11 light and dark WebP paths and clamps step indices", () => {
  assert.deepEqual(POSTER_THEMES, ["light", "dark"]);
  assert.equal(posterPath(0, "light"), "/hero-posters/step-01-light.webp");
  assert.equal(posterPath(10, "dark"), "/hero-posters/step-11-dark.webp");
  assert.equal(posterPath(-5, "light"), "/hero-posters/step-01-light.webp");
  assert.equal(posterPath(99, "dark"), "/hero-posters/step-11-dark.webp");

  const paths = STEPS.flatMap((_, i) => POSTER_THEMES.map((theme) => posterPath(i, theme)));
  assert.equal(new Set(paths).size, 22);
});

test("posterProgressForStep starts at p=0 and yields settled poses without fragments or early openPill", () => {
  assert.equal(posterProgressForStep(0), 0);
  assert.equal(posterProgressForStep(-1), 0);
  assert.equal(stageScaleForViewport(POSTER_STAGE_WIDTH, POSTER_STAGE_HEIGHT), 1);

  for (let i = 0; i < STEPS.length; i++) {
    const p = posterProgressForStep(i);
    assert.ok(p >= 0 && p <= 1, `step ${i} progress out of bounds: ${p}`);
    const pose = poseAt(p, "mobile");
    for (const frag of pose.seal.fragments) {
      assert.equal(frag.opacity, 0, `step ${i} poster must not contain flying wax fragments`);
    }
    if (pose.openPill.opacity > 0) {
      assert.equal(pose.invoiceStamp.opacity, 1, `step ${i} openPill visible before Lunas`);
    }
  }

  const p0 = poseAt(posterProgressForStep(0), "mobile");
  assert.equal(p0.brief.opacity, 1);
  for (const o of p0.offers) assert.equal(o.opacity, 0);
});

test("resolveHeroDisplayMode handles SSR, loading, ready, reduced-motion, and no-WebGL states", () => {
  assert.deepEqual(resolveHeroDisplayMode({ reduceMotion: null, webglSupported: null, canvasReady: false }), {
    mountCanvas: false,
    showPosters: true,
    preloadAllPosters: false,
  });

  assert.deepEqual(resolveHeroDisplayMode({ reduceMotion: false, webglSupported: true, canvasReady: false }), {
    mountCanvas: true,
    showPosters: true,
    preloadAllPosters: false,
  });

  assert.deepEqual(resolveHeroDisplayMode({ reduceMotion: false, webglSupported: true, canvasReady: true }), {
    mountCanvas: true,
    showPosters: false,
    preloadAllPosters: false,
  });

  // Sebelum useEffect klien selesai (webglSupported === null), hidrasi harus tetap cocok dengan SSR.
  assert.deepEqual(resolveHeroDisplayMode({ reduceMotion: true, webglSupported: null, canvasReady: false }), {
    mountCanvas: false,
    showPosters: true,
    preloadAllPosters: false,
  });

  for (const webglSupported of [false, true] as const) {
    assert.deepEqual(resolveHeroDisplayMode({ reduceMotion: true, webglSupported, canvasReady: false }), {
      mountCanvas: false,
      showPosters: true,
      preloadAllPosters: true,
    });
  }

  assert.deepEqual(resolveHeroDisplayMode({ reduceMotion: false, webglSupported: false, canvasReady: false }), {
    mountCanvas: false,
    showPosters: true,
    preloadAllPosters: true,
  });
});

test("detectWebGLSupport safely returns false when document is unavailable", () => {
  assert.equal(detectWebGLSupport(), false);
});

const PUBLIC_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "public");

test("all 22 static WebP poster assets exist and have valid RIFF/WEBP headers", () => {
  for (let i = 0; i < STEPS.length; i++) {
    for (const theme of POSTER_THEMES) {
      const rel = posterPath(i, theme).replace(/^\//, "");
      const buf = readFileSync(join(PUBLIC_DIR, rel));
      assert.ok(buf.length > 1000, `${rel} is unexpectedly small (${buf.length} bytes)`);
      assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", `${rel} missing RIFF header`);
      assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", `${rel} missing WEBP signature`);
      assert.equal(buf.subarray(12, 16).toString("ascii"), "VP8X", `${rel} missing VP8X alpha header`);
      assert.ok((buf[20] & 0x10) !== 0, `${rel} missing WebP alpha channel flag`);
    }
  }
});

test("posters from the contract stage on show full signatures and no pen or stamper; last poster has full hashChain", () => {
  const contractStep = STEPS.findIndex((s) => s.caption.startsWith("Kontrak"));
  assert.ok(contractStep > 0, "contract step not found in STEPS");
  for (let i = contractStep; i < STEPS.length; i++) {
    const pose = poseAt(posterProgressForStep(i), "mobile");
    assert.equal(pose.contractSignature.freelancer, 1, `step ${i} freelancer signature incomplete`);
    assert.equal(pose.contractSignature.client, 1, `step ${i} client signature incomplete`);
    assert.equal(pose.contractSignature.pen.opacity, 0, `step ${i} poster must not show the pen`);
    assert.equal(pose.contractStamper.opacity, 0, `step ${i} poster must not show the contract stamper`);
    assert.equal(pose.invoiceStamper.opacity, 0, `step ${i} poster must not show the Lunas stamper`);
  }
  assert.deepEqual(poseAt(posterProgressForStep(STEPS.length - 1), "mobile").hashChain, [1, 1]);
});

test("desktopPosterPath points at the stage-1 desktop poster per theme and the asset has an alpha channel", () => {
  assert.equal(desktopPosterPath("light"), "/hero-posters/step-01-desktop-light.webp");
  assert.equal(desktopPosterPath("dark"), "/hero-posters/step-01-desktop-dark.webp");
  for (const theme of POSTER_THEMES) {
    const buf = readFileSync(join(PUBLIC_DIR, desktopPosterPath(theme).replace(/^\//, "")));
    assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF");
    assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP");
    assert.equal(buf.subarray(12, 16).toString("ascii"), "VP8X");
    assert.ok((buf[20] & 0x10) !== 0, `${theme} desktop poster missing alpha flag`);
  }
});
