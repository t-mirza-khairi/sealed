import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { BRIEF_FOLIO_BOX, BRIEF_REST_OFFSET_Z, CARD_BOXES, WORLD_UNIT, boxSizeToThree, elementToThree, poseAt } from "../pose.ts";
import { createBriefFolioGeometry } from "./briefGeometry.ts";
import {
  DESK_SHADOW_Z,
  DESK_TOP_Z,
  STUDIO_DESK,
  createCoffeeMugGeometries,
  createDeskMatGeometries,
  createDeskWoodTexture,
  createLaptopGeometries,
  generateDeskWoodTextureData,
} from "./deskSurface.ts";

const HERO_CANVAS_PATH = join(dirname(fileURLToPath(import.meta.url)), "HeroCanvas.tsx");

function assertFiniteGeometry(geom: THREE.BufferGeometry, label: string): THREE.Box3 {
  const pos = geom.attributes.position;
  assert.ok(pos.count > 0, `${label} must have vertices`);
  for (let i = 0; i < pos.count; i++) {
    assert.ok(
      Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)),
      `${label} has non-finite vertex at ${i}`,
    );
  }
  geom.computeBoundingBox();
  return geom.boundingBox!.clone();
}

test("generateDeskWoodTextureData is deterministic, non-flat, non-opaque, tileable, and theme-sensitive", () => {
  const size = 64;
  const lightColors = { grain: STUDIO_DESK.grain, highlight: STUDIO_DESK.grainHighlight };
  const altColors = { grain: "#94a3a0", highlight: "#eef3f4" };

  const a = generateDeskWoodTextureData(size, lightColors);
  const b = generateDeskWoodTextureData(size, lightColors);
  const alt = generateDeskWoodTextureData(size, altColors);

  assert.equal(a.length, size * size * 4);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, alt);

  let minAlpha = 255;
  let maxAlpha = 0;
  let minLum = 255;
  let maxLum = 0;
  for (let i = 0; i < size * size; i++) {
    const r = a[i * 4];
    const g = a[i * 4 + 1];
    const bl = a[i * 4 + 2];
    const alpha = a[i * 4 + 3];
    assert.ok(alpha < 255, `pixel ${i} must stay translucent (alpha=${alpha})`);
    minAlpha = Math.min(minAlpha, alpha);
    maxAlpha = Math.max(maxAlpha, alpha);
    const lum = (r + g + bl) / 3;
    minLum = Math.min(minLum, lum);
    maxLum = Math.max(maxLum, lum);
  }

  assert.ok(maxAlpha - minAlpha >= 20, `wood alpha variation too flat: [${minAlpha}, ${maxAlpha}]`);
  assert.ok(maxLum - minLum >= 15, `wood RGB variation too flat: [${minLum}, ${maxLum}]`);

  let maxWrapDiff = 0;
  for (let i = 0; i < size; i++) {
    const horiz = Math.abs(a[(i * size + (size - 1)) * 4 + 3] - a[(i * size + 0) * 4 + 3]);
    const vert = Math.abs(a[((size - 1) * size + i) * 4 + 3] - a[(0 * size + i) * 4 + 3]);
    maxWrapDiff = Math.max(maxWrapDiff, horiz, vert);
  }
  assert.ok(maxWrapDiff < 40, `wood tile seam discontinuity too high: ${maxWrapDiff}`);
});

test("createDeskWoodTexture configures Three.js texture and disposes cleanly", () => {
  const wood = createDeskWoodTexture({ grain: STUDIO_DESK.grain, highlight: STUDIO_DESK.grainHighlight }, 64);

  assert.ok(wood instanceof THREE.DataTexture);
  assert.equal(wood.wrapS, THREE.RepeatWrapping);
  assert.equal(wood.wrapT, THREE.RepeatWrapping);
  assert.equal(wood.colorSpace, THREE.SRGBColorSpace);

  let woodDisposed = false;
  wood.addEventListener("dispose", () => {
    woodDisposed = true;
  });
  wood.dispose();
  assert.equal(woodDisposed, true);
});

test("STUDIO_DESK defines 24 x 9.6 horizontal room-width desk, mint matte mat, and stacked Z layers below shadow plane", () => {
  assert.equal(STUDIO_DESK.tableW, 24);
  assert.equal(STUDIO_DESK.tableH, 9.6);
  assert.equal(STUDIO_DESK.matFill, "#e2f4f1");
  assert.equal(STUDIO_DESK.matBorder, "#b4e1d9");

  const { tableZ, grainZ, backEdgeZ, backShadowZ, matBorderZ, matZ } = STUDIO_DESK.layers;
  assert.ok(tableZ < grainZ);
  assert.ok(grainZ < backEdgeZ);
  assert.ok(backEdgeZ < backShadowZ);
  assert.ok(backShadowZ < matBorderZ);
  assert.ok(matBorderZ < matZ);
  assert.ok(matZ < DESK_TOP_Z);
  assert.ok(DESK_TOP_Z < DESK_SHADOW_Z);
});

test("desk mat, open laptop, and hollow ceramic mug build deterministic finite bounded geometries", () => {
  const matA = createDeskMatGeometries();
  const matB = createDeskMatGeometries();
  assert.deepEqual(matA.matGeo.attributes.position.array, matB.matGeo.attributes.position.array);
  const matBox = assertFiniteGeometry(matA.matGeo, "deskMat");
  const borderBox = assertFiniteGeometry(matA.matBorderGeo, "deskMatBorder");
  assert.ok(Math.abs(matBox.max.x - matBox.min.x - STUDIO_DESK.matW) < 1e-4);
  assert.ok(Math.abs(matBox.max.y - matBox.min.y - STUDIO_DESK.matH) < 1e-4);
  assert.ok(borderBox.max.x > matBox.max.x && borderBox.max.y > matBox.max.y);

  const laptopA = createLaptopGeometries();
  const laptopB = createLaptopGeometries();
  assert.deepEqual(laptopA.baseGeo.attributes.position.array, laptopB.baseGeo.attributes.position.array);
  assert.deepEqual(laptopA.lidGeo.attributes.position.array, laptopB.lidGeo.attributes.position.array);
  const baseBox = assertFiniteGeometry(laptopA.baseGeo, "laptopBase");
  const lidBox = assertFiniteGeometry(laptopA.lidGeo, "laptopLid");
  assert.ok(baseBox.max.x - baseBox.min.x >= STUDIO_DESK.laptop.baseW);
  assert.ok(lidBox.min.y >= -0.02 && lidBox.max.y >= STUDIO_DESK.laptop.lidH);

  const mugA = createCoffeeMugGeometries();
  const mugB = createCoffeeMugGeometries();
  assert.deepEqual(mugA.cupGeo.attributes.position.array, mugB.cupGeo.attributes.position.array);
  assert.deepEqual(mugA.saucerGeo.attributes.position.array, mugB.saucerGeo.attributes.position.array);
  const cupBox = assertFiniteGeometry(mugA.cupGeo, "coffeeCup");
  const saucerBox = assertFiniteGeometry(mugA.saucerGeo, "coffeeSaucer");
  // Cangkir dan tatakan berdiri dari z >= 0 menghadap +Z di atas meja horizontal.
  assert.ok(saucerBox.min.z >= -1e-6 && saucerBox.max.z > 0.05);
  assert.ok(cupBox.min.z >= 0.02 && cupBox.max.z >= STUDIO_DESK.mug.cupHeight - 1e-4);
  assert.ok(Math.abs(saucerBox.max.x - STUDIO_DESK.mug.saucerRadius) < 1e-3);

  for (const g of [
    matA.matGeo,
    matA.matBorderGeo,
    matB.matGeo,
    matB.matBorderGeo,
    laptopA.baseGeo,
    laptopA.lidGeo,
    laptopB.baseGeo,
    laptopB.lidGeo,
    mugA.cupGeo,
    mugA.saucerGeo,
    mugB.cupGeo,
    mugB.saucerGeo,
  ]) {
    g.dispose();
  }
});

test("resting Brief folio sits inside the desk mat and clears both the left laptop and right coffee mug", () => {
  const brief0 = elementToThree(poseAt(0, "desktop").brief, CARD_BOXES.brief);
  const [folioW, folioH] = boxSizeToThree(BRIEF_FOLIO_BOX);
  const briefMinX = brief0.position[0] - folioW / 2;
  const briefMaxX = brief0.position[0] + folioW / 2;
  const briefMinY = brief0.position[1] - folioH / 2;
  const briefMaxY = brief0.position[1] + folioH / 2;

  // Kartu Brief (dengan alas folio) duduk utuh di dalam desk mat mint matte pada p = 0.
  const matMinX = STUDIO_DESK.matX - STUDIO_DESK.matW / 2;
  const matMaxX = STUDIO_DESK.matX + STUDIO_DESK.matW / 2;
  const matMinY = STUDIO_DESK.matY - STUDIO_DESK.matH / 2;
  const matMaxY = STUDIO_DESK.matY + STUDIO_DESK.matH / 2;
  assert.ok(briefMinX > matMinX && briefMaxX < matMaxX, `Brief X [${briefMinX}, ${briefMaxX}] outside mat`);
  assert.ok(briefMinY > matMinY && briefMaxY < matMaxY, `Brief Y [${briefMinY}, ${briefMaxY}] outside mat`);

  // Punggung folio menapak rapat tepat di atas bidang bayangan & DESK_TOP_Z saat p = 0 tanpa tenggelam ke meja.
  const [cardW, cardH] = boxSizeToThree(CARD_BOXES.brief);
  const folioGeo = createBriefFolioGeometry(cardW, cardH);
  folioGeo.computeBoundingBox();
  const folioBackWorldZ = folioGeo.boundingBox!.min.z + BRIEF_REST_OFFSET_Z;
  folioGeo.dispose();
  assert.ok(
    folioBackWorldZ > DESK_SHADOW_Z && folioBackWorldZ - DESK_TOP_Z < 0.01,
    `resting folio back z=${folioBackWorldZ} should sit cleanly above DESK_SHADOW_Z=${DESK_SHADOW_Z} and DESK_TOP_Z=${DESK_TOP_Z}`,
  );

  // Clearance laptop kiri terhadap tepi kiri folio Brief.
  const { pos: [lx], rotZ, scale: ls, baseW, baseD } = STUDIO_DESK.laptop;
  const laptopHalfExtentX = (baseW / 2) * ls * Math.abs(Math.cos(rotZ)) + (baseD / 2) * ls * Math.abs(Math.sin(rotZ));
  const laptopRightX = lx + laptopHalfExtentX;
  assert.ok(
    briefMinX - laptopRightX >= 0.4,
    `laptop too close to Brief folio: gap=${(briefMinX - laptopRightX).toFixed(3)}`,
  );

  // Clearance cangkir kopi kanan terhadap tepi kanan folio Brief.
  const { pos: [mx], scale: ms, saucerRadius } = STUDIO_DESK.mug;
  const mugLeftX = mx - saucerRadius * ms;
  assert.ok(
    mugLeftX - briefMaxX >= 0.4,
    `coffee mug too close to Brief folio: gap=${(mugLeftX - briefMaxX).toFixed(3)}`,
  );

  // Pastikan prop sudut masih berada di atas permukaan meja (`24 × 9.6`).
  const tableMinY = STUDIO_DESK.backEdgeY - STUDIO_DESK.tableH;
  assert.ok(STUDIO_DESK.laptop.pos[1] < STUDIO_DESK.backEdgeY && STUDIO_DESK.laptop.pos[1] > tableMinY);
  assert.ok(STUDIO_DESK.mug.pos[1] < STUDIO_DESK.backEdgeY && STUDIO_DESK.mug.pos[1] > tableMinY);
  assert.ok(Math.abs(lx) + laptopHalfExtentX < STUDIO_DESK.tableW / 2);
  assert.ok(Math.abs(mx) + saucerRadius * ms < STUDIO_DESK.tableW / 2);
  assert.ok(briefMaxY - briefMinY > 150 * WORLD_UNIT);
});

test("HeroCanvas keeps DeskSurface3D and shadow plane outside StoryStageLiftGroup and hides corner props on mobile", () => {
  const src = readFileSync(HERO_CANVAS_PATH, "utf8");
  const deskIdx = src.indexOf("<DeskSurface3D");
  const shadowIdx = src.indexOf("<shadowMaterial");
  const liftOpenIdx = src.indexOf("<StoryStageLiftGroup");
  const liftCloseIdx = src.indexOf("</StoryStageLiftGroup>");
  const briefIdx = src.indexOf("<BriefCard3D");
  const evidenceIdx = src.indexOf("<EvidenceCard3D");

  assert.ok(deskIdx > 0 && shadowIdx > 0 && liftOpenIdx > 0 && liftCloseIdx > liftOpenIdx);
  assert.ok(deskIdx < liftOpenIdx, "DeskSurface3D must render outside StoryStageLiftGroup");
  assert.ok(shadowIdx < liftOpenIdx, "shadow catcher plane must render outside StoryStageLiftGroup");
  assert.ok(briefIdx > liftOpenIdx && briefIdx < liftCloseIdx, "BriefCard3D must sit inside StoryStageLiftGroup");
  assert.ok(evidenceIdx > liftOpenIdx && evidenceIdx < liftCloseIdx, "EvidenceCard3D must sit inside StoryStageLiftGroup");
  assert.match(src, /showDesktopProps\s*=\s*variant\s*===\s*"desktop"/);
  assert.match(src, /<DeskSurface3D\s+showProps=\{showDesktopProps\}\s*\/>/);
});
