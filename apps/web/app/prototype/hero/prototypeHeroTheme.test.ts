import { test } from "node:test";
import assert from "node:assert/strict";
import { cameraToThree, type PoseVariant } from "../../../components/sealed-hero/pose.ts";
import { contrastRatio } from "../../../components/sealed-hero/three/theme.ts";
import { STEPS } from "../../../components/sealed-hero/timeline.ts";
import {
  PROTOTYPE_TEAL_THEME,
  storyStageLiftAt,
  variantCameraAt,
  type HeroVariantId,
} from "./prototypeHeroTheme.ts";

const VARIANTS: readonly HeroVariantId[] = ["A", "B", "C"];
const POSE_VARIANTS: readonly PoseVariant[] = ["desktop", "mobile", "reduced"];
const LIFT_SAMPLES = [-0.1, 0, 0.002, 0.003, 0.03, 0.065, 0.1, 0.2, 0.5, 0.9, 1, 1.2];

test("storyStageLiftAt stays finite and transitions cleanly from resting desk to lifted stage", () => {
  for (const variantId of VARIANTS) {
    for (const poseVariant of POSE_VARIANTS) {
      for (const p of LIFT_SAMPLES) {
        const res = storyStageLiftAt(p, poseVariant, variantId);
        for (const v of [res.lift, res.offsetX, res.offsetY, res.offsetZ, res.rotateXRad, res.rotateZRad]) {
          assert.ok(Number.isFinite(v), `non-finite lift value at p=${p} (${variantId}/${poseVariant}): ${v}`);
        }
        if (p === 0) {
          assert.equal(res.isRestingOnDesk, true, `expected resting at p=0 (${variantId}/${poseVariant})`);
          assert.equal(res.lift, 0, `expected lift=0 at p=0 (${variantId}/${poseVariant})`);
          assert.equal(res.rotateXRad, 0, `expected rotateXRad=0 at p=0 (${variantId}/${poseVariant})`);
        }
        if (p >= 0.003) {
          assert.equal(res.isRestingOnDesk, false, `expected lifted at p=${p} (${variantId}/${poseVariant})`);
        }
        if (p >= 0.065) {
          assert.equal(res.lift, 1, `expected lift=1 at p=${p} (${variantId}/${poseVariant})`);
          assert.ok(res.rotateXRad > 0, `expected rotateXRad > 0 at p=${p} (${variantId}/${poseVariant})`);
        }
      }
    }
  }
});

test("variantCameraAt and cameraToThree stay finite and keep the desk horizontal across all 11 steps", () => {
  const stepPoints = [...new Set(STEPS.flatMap((s) => [s.captionAt, s.restAt]))];
  assert.equal(STEPS.length, 11);
  assert.ok(stepPoints.includes(0));

  for (const variantId of VARIANTS) {
    for (const poseVariant of POSE_VARIANTS) {
      for (const p of stepPoints) {
        const cam = variantCameraAt(p, poseVariant, variantId);
        for (const v of [
          cam.x,
          cam.y,
          cam.z,
          cam.rotateX,
          cam.rotateY,
          cam.perspectiveOriginX,
          cam.perspectiveOriginY,
        ]) {
          assert.ok(Number.isFinite(v), `non-finite CameraPose value at p=${p} (${variantId}/${poseVariant}): ${v}`);
        }

        assert.ok(
          cam.rotateX >= 45 && cam.rotateX <= 56,
          `rotateX out of [45, 56] at p=${p} (${variantId}/${poseVariant}): ${cam.rotateX}`,
        );
        assert.ok(
          cam.rotateY >= -5 && cam.rotateY <= 5,
          `rotateY out of [-5, 5] at p=${p} (${variantId}/${poseVariant}): ${cam.rotateY}`,
        );
        if (p === 0) {
          assert.equal(cam.rotateY, 0, `expected flat desk rotateY=0 at p=0 (${variantId}/${poseVariant})`);
        }

        const threeCam = cameraToThree(cam);
        for (const v of [
          ...threeCam.position,
          ...threeCam.rotation,
          threeCam.perspectiveOriginX,
          threeCam.perspectiveOriginY,
        ]) {
          assert.ok(Number.isFinite(v), `non-finite ThreeCameraPose value at p=${p} (${variantId}/${poseVariant}): ${v}`);
        }
      }
    }
  }
});

test("PROTOTYPE_TEAL_THEME AI chip inks keep WCAG AA >= 4.5:1 contrast", () => {
  const aiRatio = contrastRatio(PROTOTYPE_TEAL_THEME.aiInk, PROTOTYPE_TEAL_THEME.aiBg);
  const confirmedRatio = contrastRatio(PROTOTYPE_TEAL_THEME.aiConfirmedInk, PROTOTYPE_TEAL_THEME.aiConfirmedBg);
  assert.ok(aiRatio >= 4.5, `PROTOTYPE_TEAL_THEME aiInk contrast ${aiRatio.toFixed(2)} < 4.5`);
  assert.ok(confirmedRatio >= 4.5, `PROTOTYPE_TEAL_THEME aiConfirmedInk contrast ${confirmedRatio.toFixed(2)} < 4.5`);
});
