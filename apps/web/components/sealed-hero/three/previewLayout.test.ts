import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CARD_BOXES,
  KEY_LIGHT_THREE,
  SCENE_PERSPECTIVE,
  SCENE_SIZE,
  WORLD_UNIT,
  boxSizeToThree,
  cameraToThree,
  elementToThree,
  poseAt,
  type CameraPose,
  type CardBox,
  type ElementPose,
} from "../pose.ts";
import { RANGES } from "../timeline.ts";
import { PAPER_FINISH, paperCurlZ } from "./paperMaterial.ts";
import {
  AI_CHIP_BOX,
  CONFIRMED_CHIP_BOX,
  PIN_SPOT,
  PREVIEW_ART,
  PREVIEW_PRINT,
  generateSoftDiscTextureData,
  pinShadowToThree,
  previewFrontZ,
  watermarkToThree,
} from "./previewLayout.ts";
import { SEAL_SIZE, SEAL_SPOT } from "./waxSealGeometry.ts";

const MOBILE_VIEWPORT_WIDTH = 375;
const MOBILE_SCALE = 0.75;

function projectCornerThreeX(cx: number, cy: number, box: CardBox, el: ElementPose, cam: CameraPose): number {
  const pose = elementToThree(el, box);
  const c = cameraToThree(cam);
  let x = (cx - box.width / 2) * WORLD_UNIT * pose.scale;
  let y = -(cy - box.height / 2) * WORLD_UNIT * pose.scale;
  let z = 0;

  const [rx, ry, rz] = pose.rotation;
  [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
  [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
  [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];

  x += pose.position[0] - c.position[0];
  y += pose.position[1] - c.position[1];
  z += pose.position[2] - c.position[2];

  const [crx, cry] = c.rotation;
  [x, z] = [x * Math.cos(-cry) + z * Math.sin(-cry), -x * Math.sin(-cry) + z * Math.cos(-cry)];
  [y, z] = [y * Math.cos(-crx) - z * Math.sin(-crx), y * Math.sin(-crx) + z * Math.cos(-crx)];

  const d = SCENE_PERSPECTIVE * WORLD_UNIT;
  const ox = (c.perspectiveOriginX / 100 - 0.5) * SCENE_SIZE * WORLD_UNIT;
  const screenWorldX = ox + (x * d) / -z;
  return MOBILE_VIEWPORT_WIDTH / 2 + MOBILE_SCALE * (screenWorldX / WORLD_UNIT);
}

test("watermarkToThree stays visible through stages 4-9 and fades with blur inside watermark.fade", () => {
  const beforePreview = poseAt(0.25);
  assert.equal(watermarkToThree(beforePreview.watermark, beforePreview.preview.opacity).visible, false);

  for (const p of [0.37, 0.49, 0.79]) {
    const s = poseAt(p);
    const wm = watermarkToThree(s.watermark, s.preview.opacity);
    assert.equal(wm.visible, true, `watermark must be visible at p=${p}`);
    assert.ok(Math.abs(wm.fillOpacity - 0.28) < 1e-6, `fillOpacity at p=${p}: ${wm.fillOpacity}`);
    assert.equal(wm.outlineBlur, 0);
    assert.equal(wm.outlineOpacity, 0);
  }

  const fading = poseAt(0.85);
  const wmFade = watermarkToThree(fading.watermark, fading.preview.opacity);
  assert.equal(wmFade.visible, true);
  assert.ok(wmFade.fillOpacity > 0 && wmFade.fillOpacity < 0.28);
  assert.ok(wmFade.outlineBlur > 0);
  assert.ok(wmFade.outlineOpacity > 0);

  for (const p of [RANGES.watermark.fade[1], 1]) {
    const s = poseAt(p);
    const wmDone = watermarkToThree(s.watermark, s.preview.opacity);
    assert.equal(wmDone.visible, false, `watermark must hide at p=${p}`);
    assert.equal(wmDone.opacity, 0);
  }
});

test("pinShadowToThree shrinks, tightens opposite KEY_LIGHT_THREE, and sharpens as pin drops", () => {
  const [a, b] = RANGES.pin.drop;
  const samples = [0.05, 0.25, 0.5, 0.65].map((t) => {
    const s = poseAt(a + (b - a) * t);
    return pinShadowToThree(s.pin.shadow, s.preview.opacity);
  });

  for (let i = 0; i < samples.length; i++) {
    const sh = samples[i];
    assert.equal(sh.visible, true);
    assert.ok(sh.offset[0] > 0 && sh.offset[1] < 0, "shadow offset points down-right opposite top-left KEY_LIGHT_THREE");
    assert.ok(Math.sign(sh.offset[0]) === -Math.sign(KEY_LIGHT_THREE[0]));
    assert.ok(Math.sign(sh.offset[1]) === -Math.sign(KEY_LIGHT_THREE[1]));
    if (i > 0) {
      const prev = samples[i - 1];
      assert.ok(sh.scale < prev.scale, `shadow scale must shrink at step ${i}`);
      assert.ok(Math.hypot(...sh.offset) < Math.hypot(...prev.offset), `shadow offset must shorten at step ${i}`);
      assert.ok(sh.opacity > prev.opacity, `shadow opacity must darken as pin nears card at step ${i}`);
    }
  }

  assert.ok(samples[0].scale > 2.0, `expected wide high shadow scale, got ${samples[0].scale}`);
  assert.ok(samples[3].scale < 1.2, `expected tight landed shadow scale, got ${samples[3].scale}`);

  const beforeDrop = poseAt(0.37);
  assert.equal(pinShadowToThree(beforeDrop.pin.shadow, beforeDrop.preview.opacity).visible, false);
  const afterOut = poseAt(RANGES.pin.out[1]);
  const done = pinShadowToThree(afterOut.pin.shadow, afterOut.preview.opacity);
  assert.equal(done.visible, false);
  assert.equal(done.opacity, 0);
});

test("AI chip and confirmed chip switch cleanly across RANGES.confirmedChip.in", () => {
  for (const p of [0.47, 0.49]) {
    const s = poseAt(p);
    assert.equal(s.aiChip.opacity, 1);
    assert.equal(s.confirmedChip.opacity, 0);
  }

  const mid = poseAt(0.51);
  assert.ok(mid.aiChip.opacity > 0 && mid.aiChip.opacity < 1);
  assert.ok(mid.confirmedChip.opacity > 0 && mid.confirmedChip.opacity < 1);

  for (const p of [0.53, 0.6]) {
    const s = poseAt(p);
    assert.equal(s.aiChip.opacity, 0);
    assert.equal(s.confirmedChip.opacity, 1);
  }

  const out = poseAt(RANGES.confirmedChip.out[1]);
  assert.equal(out.aiChip.opacity, 0);
  assert.equal(out.confirmedChip.opacity, 0);
});

test("stage 4-7 Preview, Permintaan pin, and AI chips fit inside 375px viewport on mobile and reduced", () => {
  const checkpoints = [0.3, 0.37, 0.38, 0.43, 0.47, 0.49, 0.53, 0.54];
  const pinBox: CardBox = {
    left: PIN_SPOT.leftPct * SCENE_SIZE - 9,
    top: PIN_SPOT.topPct * SCENE_SIZE - 9,
    width: 18,
    height: 18,
  };

  for (const variant of ["mobile", "reduced"] as const) {
    for (const p of checkpoints) {
      const s = poseAt(p, variant);
      const targets: ReadonlyArray<readonly [string, CardBox, ElementPose]> = [
        ["preview", CARD_BOXES.preview, s.preview],
        ["pin", pinBox, { ...s.pin, z: s.preview.z + s.pin.z }],
        ["aiChip", AI_CHIP_BOX, { ...s.aiChip, z: s.preview.z + s.aiChip.z }],
        ["confirmedChip", CONFIRMED_CHIP_BOX, { ...s.confirmedChip, z: s.preview.z + s.confirmedChip.z }],
      ];

      for (const [name, box, el] of targets) {
        if (el.opacity <= 0) continue;
        for (const [cx, cy] of [
          [0, 0],
          [box.width, 0],
          [0, box.height],
          [box.width, box.height],
        ]) {
          const x = projectCornerThreeX(cx, cy, box, el, s.camera);
          assert.ok(
            x >= 0 && x <= MOBILE_VIEWPORT_WIDTH,
            `${variant} ${name} overflows 375px at p=${p}: x=${x.toFixed(1)}`,
          );
        }
      }
    }
  }
});

test("generateSoftDiscTextureData is deterministic with soft radial alpha falloff", () => {
  const size = 32;
  const a = generateSoftDiscTextureData(size);
  const b = generateSoftDiscTextureData(size);
  assert.equal(a.length, size * size * 4);
  assert.deepEqual(a, b);

  const alphaAt = (x: number, y: number) => a[(y * size + x) * 4 + 3];
  const center = alphaAt(size / 2, size / 2);
  const mid = alphaAt(Math.round(size * 0.72), size / 2);
  const corner = alphaAt(0, 0);

  assert.ok(center >= 245, `center alpha too low: ${center}`);
  assert.equal(corner, 0);
  assert.ok(mid > corner && mid < center, `mid alpha should fall between corner and center: ${mid}`);
});

test("Preview is a photo print: even white border, wider bottom margin, picture flat above the curl", () => {
  const [w, h] = boxSizeToThree(CARD_BOXES.preview);
  const artTop = PREVIEW_ART.centerY + PREVIEW_ART.height / 2;
  const artBottom = PREVIEW_ART.centerY - PREVIEW_ART.height / 2;
  const side = (w - PREVIEW_ART.width) / 2;
  const top = h / 2 - artTop;
  const bottom = artBottom + h / 2;
  assert.ok(side > 0.1 && Math.abs(side - top) < 1e-9, `border side ${side} top ${top}`);
  assert.ok(bottom > top * 2, `bottom margin ${bottom} vs top ${top}`);

  // Watermark, pin, dan segel menempel di gambar, jadi bagian itu harus rata.
  for (const x of [-w / 2, 0, w / 2]) assert.equal(paperCurlZ(x, artBottom, w, h, PREVIEW_PRINT.curl), 0);
  assert.ok(PIN_SPOT.y < artTop && PIN_SPOT.y > artBottom);
  assert.ok(SEAL_SPOT.y + SEAL_SIZE / 2 < artTop && SEAL_SPOT.y - SEAL_SIZE / 2 > artBottom);
  assert.ok(paperCurlZ(w / 2, -h / 2, w, h, PREVIEW_PRINT.curl) > 0, "bottom edge of the print lifts");
  // Keterangan di margin bawah ikut diangkat ke permukaan yang melengkung.
  assert.ok(previewFrontZ(PREVIEW_PRINT.captionX, PREVIEW_PRINT.captionY) > previewFrontZ(0, 0));
});

test("photo paper finish is slicker than matte paper", () => {
  const { matte, photo } = PAPER_FINISH;
  assert.ok(photo.roughness < matte.roughness);
  assert.ok(photo.bumpFactor < matte.bumpFactor);
  assert.ok(photo.clearcoat > matte.clearcoat);
  assert.ok(photo.clearcoatRoughness < matte.clearcoatRoughness);
  assert.equal(photo.fiber, false);
  assert.equal(matte.fiber, true);
});
