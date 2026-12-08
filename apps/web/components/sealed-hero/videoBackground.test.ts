import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  HERO_VIDEO_POSTER_SRC,
  HERO_VIDEO_SRC,
  resolveHeroVideoState,
} from "./videoBackground.ts";

const PUBLIC_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "public");

test("resolveHeroVideoState keeps identical deterministic output before hydration regardless of reduceMotion", () => {
  const ssrState = resolveHeroVideoState({
    hydrated: false,
    reduceMotion: null,
    userPaused: null,
    inView: true,
    pageVisible: true,
    videoError: false,
  });

  const clientFirstRenderNoPref = resolveHeroVideoState({
    hydrated: false,
    reduceMotion: false,
    userPaused: null,
    inView: true,
    pageVisible: true,
    videoError: false,
  });

  const clientFirstRenderReduce = resolveHeroVideoState({
    hydrated: false,
    reduceMotion: true,
    userPaused: null,
    inView: true,
    pageVisible: true,
    videoError: false,
  });

  const expected = {
    showVideo: true,
    preload: "none",
    shouldPlay: false,
    ariaLabel: "Putar video latar",
    shortLabel: "Putar latar",
  };
  assert.deepEqual(ssrState, expected);
  assert.deepEqual(clientFirstRenderNoPref, expected);
  assert.deepEqual(clientFirstRenderReduce, expected);
});

test("resolveHeroVideoState stays paused with preload=none when hydrated but reduceMotion is still null", () => {
  const state = resolveHeroVideoState({
    hydrated: true,
    reduceMotion: null,
    userPaused: null,
    inView: true,
    pageVisible: true,
    videoError: false,
  });

  assert.deepEqual(state, {
    showVideo: true,
    preload: "none",
    shouldPlay: false,
    ariaLabel: "Putar video latar",
    shortLabel: "Putar latar",
  });
});

test("resolveHeroVideoState autoplays muted video when hydrated, motion allowed, in view, and page visible", () => {
  const state = resolveHeroVideoState({
    hydrated: true,
    reduceMotion: false,
    userPaused: null,
    inView: true,
    pageVisible: true,
    videoError: false,
  });

  assert.deepEqual(state, {
    showVideo: true,
    preload: "metadata",
    shouldPlay: true,
    ariaLabel: "Jeda video latar",
    shortLabel: "Jeda latar",
  });
});

test("resolveHeroVideoState pauses when off-screen or when tab is hidden", () => {
  const offScreen = resolveHeroVideoState({
    hydrated: true,
    reduceMotion: false,
    userPaused: null,
    inView: false,
    pageVisible: true,
    videoError: false,
  });
  assert.equal(offScreen.shouldPlay, false);
  assert.equal(offScreen.showVideo, true);
  assert.equal(offScreen.ariaLabel, "Putar video latar");

  const hiddenTab = resolveHeroVideoState({
    hydrated: true,
    reduceMotion: false,
    userPaused: null,
    inView: true,
    pageVisible: false,
    videoError: false,
  });
  assert.equal(hiddenTab.shouldPlay, false);
  assert.equal(hiddenTab.showVideo, true);
  assert.equal(hiddenTab.ariaLabel, "Putar video latar");
});

test("resolveHeroVideoState respects prefers-reduced-motion by default and allows explicit opt-in", () => {
  const reducedDefault = resolveHeroVideoState({
    hydrated: true,
    reduceMotion: true,
    userPaused: null,
    inView: true,
    pageVisible: true,
    videoError: false,
  });
  assert.deepEqual(reducedDefault, {
    showVideo: true,
    preload: "none",
    shouldPlay: false,
    ariaLabel: "Putar video latar",
    shortLabel: "Putar latar",
  });

  const reducedUserPlayed = resolveHeroVideoState({
    hydrated: true,
    reduceMotion: true,
    userPaused: false,
    inView: true,
    pageVisible: true,
    videoError: false,
  });
  assert.deepEqual(reducedUserPlayed, {
    showVideo: true,
    preload: "metadata",
    shouldPlay: true,
    ariaLabel: "Jeda video latar",
    shortLabel: "Jeda latar",
  });
});

test("resolveHeroVideoState keeps manual user pause across visibility/view changes", () => {
  const paused = resolveHeroVideoState({
    hydrated: true,
    reduceMotion: false,
    userPaused: true,
    inView: true,
    pageVisible: true,
    videoError: false,
  });
  assert.equal(paused.shouldPlay, false);
  assert.equal(paused.preload, "metadata");
  assert.equal(paused.shortLabel, "Putar latar");
});

test("resolveHeroVideoState hides video and disables playback on video error", () => {
  const errored = resolveHeroVideoState({
    hydrated: true,
    reduceMotion: false,
    userPaused: false,
    inView: true,
    pageVisible: true,
    videoError: true,
  });
  assert.deepEqual(errored, {
    showVideo: false,
    preload: "none",
    shouldPlay: false,
    ariaLabel: "Putar video latar",
    shortLabel: "Putar latar",
  });
});

test("video and static WebP poster assets exist with valid headers", () => {
  const videoPath = join(PUBLIC_DIR, HERO_VIDEO_SRC.replace(/^\//, ""));
  const posterPath = join(PUBLIC_DIR, HERO_VIDEO_POSTER_SRC.replace(/^\//, ""));

  const videoBuf = readFileSync(videoPath);
  assert.ok(videoBuf.length > 100_000, `video unexpectedly small: ${videoBuf.length} bytes`);
  assert.equal(videoBuf.subarray(4, 8).toString("ascii"), "ftyp", "MP4 missing ftyp header");

  const posterBuf = readFileSync(posterPath);
  assert.ok(posterBuf.length > 10_000, `poster unexpectedly small: ${posterBuf.length} bytes`);
  assert.equal(posterBuf.subarray(0, 4).toString("ascii"), "RIFF", "poster missing RIFF header");
  assert.equal(posterBuf.subarray(8, 12).toString("ascii"), "WEBP", "poster missing WEBP header");
});
