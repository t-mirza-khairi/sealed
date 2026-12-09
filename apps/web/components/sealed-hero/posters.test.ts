import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { poseAt, stageScaleForViewport } from "./pose.ts";
import { STEPS } from "./timeline.ts";
import {
  POSTER_STAGE_HEIGHT,
  POSTER_STAGE_WIDTH,
  allPosterPaths,
  desktopPosterPath,
  detectWebGLSupport,
  posterPath,
  posterProgressForStep,
  resolveHeroDisplayMode,
} from "./posters.ts";

test("posterPath and desktopPosterPath generate exactly 12 light WebP paths and clamp step indices", () => {
  assert.equal(posterPath(0), "/hero-posters/step-01-light.webp");
  assert.equal(posterPath(10), "/hero-posters/step-11-light.webp");
  assert.equal(posterPath(-5), "/hero-posters/step-01-light.webp");
  assert.equal(posterPath(99), "/hero-posters/step-11-light.webp");
  assert.equal(desktopPosterPath(), "/hero-posters/step-01-desktop-light.webp");

  const paths = allPosterPaths();
  assert.equal(paths.length, 12);
  assert.equal(new Set(paths).size, 12);
  for (const p of paths) {
    assert.ok(p.endsWith("-light.webp"), `unexpected non-light poster path: ${p}`);
  }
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

test("only the 12 static light WebP poster assets exist and all have valid RIFF/WEBP alpha headers", () => {
  const expectedFiles = allPosterPaths().map((p) => p.replace(/^\/hero-posters\//, "")).sort();
  const actualFiles = readdirSync(join(PUBLIC_DIR, "hero-posters")).sort();
  assert.deepEqual(actualFiles, expectedFiles);

  for (const relPath of allPosterPaths()) {
    const rel = relPath.replace(/^\//, "");
    const buf = readFileSync(join(PUBLIC_DIR, rel));
    assert.ok(buf.length > 1000, `${rel} is unexpectedly small (${buf.length} bytes)`);
    assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", `${rel} missing RIFF header`);
    assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", `${rel} missing WEBP signature`);
    assert.equal(buf.subarray(12, 16).toString("ascii"), "VP8X", `${rel} missing VP8X alpha header`);
    assert.ok((buf[20] & 0x10) !== 0, `${rel} missing WebP alpha channel flag`);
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
