import { test } from "node:test";
import assert from "node:assert/strict";
import {
  NOTCH_DEPTH,
  TASKBAR_HEIGHT,
  buildCurvedTaskbarPath,
  computeTabCenterX,
} from "./mobileTaskbarPath.ts";

test("computeTabCenterX computes tab center across 3, 4, and 5 tabs and clamps out-of-range indices", () => {
  assert.equal(computeTabCenterX(400, 4, 0), 50);
  assert.equal(computeTabCenterX(400, 4, 1), 150);
  assert.equal(computeTabCenterX(400, 4, 3), 350);
  assert.equal(computeTabCenterX(360, 5, 0), 36);
  assert.equal(computeTabCenterX(360, 5, 2), 180);
  assert.equal(computeTabCenterX(360, 5, 4), 324);

  assert.equal(computeTabCenterX(300, 3, -2), 50);
  assert.equal(computeTabCenterX(300, 3, 9), 250);
  assert.equal(computeTabCenterX(300, 0, 0), 150);
});

test("buildCurvedTaskbarPath creates closed SVG notch path even near left or right edge", () => {
  const pathLeft = buildCurvedTaskbarPath(360, 36);
  assert.ok(pathLeft.startsWith("M -60 0 "));
  assert.ok(pathLeft.includes(`L -10 0 C 10 0 12 ${NOTCH_DEPTH} 36 ${NOTCH_DEPTH}`));
  assert.ok(pathLeft.includes(`L 420 0 L 420 ${TASKBAR_HEIGHT} L -60 ${TASKBAR_HEIGHT} Z`));

  const pathMid = buildCurvedTaskbarPath(400, 200);
  assert.ok(pathMid.includes(`C 174 0 176 ${NOTCH_DEPTH} 200 ${NOTCH_DEPTH}`));
  assert.ok(pathMid.includes(`C 224 ${NOTCH_DEPTH} 226 0 246 0`));
});
