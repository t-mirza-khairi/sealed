import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type * as THREE from "three";
import { BRIEF_FOLIO_BOX, BRIEF_REST_OFFSET_Z, CARD_BOXES, boxSizeToThree } from "../pose.ts";
import { BRIEF_CLIP, BRIEF_FOLIO, createBriefClipGeometry, createBriefFolioGeometry } from "./briefGeometry.ts";
import { DESK_SHADOW_Z, DESK_TOP_Z } from "./deskSurface.ts";
import { PAPER_FRONT_Z, PAPER_THICKNESS } from "./paperMaterial.ts";
import { BRIEF_CONTENT } from "./stageCopy.ts";
import { HERO_THEME, contrastRatio } from "./theme.ts";

const BRIEF_CARD_PATH = join(dirname(fileURLToPath(import.meta.url)), "BriefCard3D.tsx");

/** Deterministik, tanpa NaN; mengembalikan bounding box. */
function checkGeometry(make: () => THREE.BufferGeometry): THREE.Box3 {
  const a = make();
  const b = make();
  assert.deepEqual(a.attributes.position.array, b.attributes.position.array);
  for (const name of ["position", "normal"] as const) {
    for (const v of a.attributes[name].array) assert.ok(Number.isFinite(v), `${name} has ${v}`);
  }
  a.computeBoundingBox();
  const box = a.boundingBox!.clone();
  a.dispose();
  b.dispose();
  return box;
}

const [CARD_W, CARD_H] = boxSizeToThree(CARD_BOXES.brief);

test("minimalist Brief folio sits flush behind white paper and rests on DESK_TOP_Z without sinking", () => {
  const box = checkGeometry(() => createBriefFolioGeometry(CARD_W, CARD_H));
  const expectedHalfW = (CARD_W + BRIEF_FOLIO.margin * 2) / 2 + BRIEF_FOLIO.bevel;
  const expectedHalfH = (CARD_H + BRIEF_FOLIO.margin * 2) / 2 + BRIEF_FOLIO.bevel;

  assert.ok(Math.abs(box.min.x + expectedHalfW) < 1e-4, `min.x ${box.min.x}`);
  assert.ok(Math.abs(box.max.x - expectedHalfW) < 1e-4, `max.x ${box.max.x}`);
  assert.ok(Math.abs(box.min.y + expectedHalfH) < 1e-4, `min.y ${box.min.y}`);
  assert.ok(Math.abs(box.max.y - expectedHalfH) < 1e-4, `max.y ${box.max.y}`);
  // Muka depan folio menempel di belakang kertas (-PAPER_THICKNESS / 2).
  assert.ok(box.max.z <= -PAPER_THICKNESS / 2 + 1e-5, `folio front ${box.max.z}`);
  // Di ruang lokal maupun posisi diam p=0 (+BRIEF_REST_OFFSET_Z), punggung folio duduk rapat di atas bidang bayangan & meja tanpa tenggelam.
  assert.ok(box.min.z > DESK_SHADOW_Z, `folio back ${box.min.z} sinks below shadow plane`);
  const restingBackZ = box.min.z + BRIEF_REST_OFFSET_Z;
  assert.ok(
    restingBackZ > DESK_SHADOW_Z && restingBackZ - DESK_TOP_Z < 0.01,
    `resting folio back z=${restingBackZ} must sit cleanly on desk without sinking (DESK_SHADOW_Z=${DESK_SHADOW_Z}, DESK_TOP_Z=${DESK_TOP_Z})`,
  );
});

test("silver Brief clip sits centered on the top edge in front of the paper face", () => {
  const box = checkGeometry(() => createBriefClipGeometry(CARD_H));
  const expectedHalfW = BRIEF_CLIP.width / 2 + BRIEF_CLIP.bevel;

  assert.ok(Math.abs(box.min.x + expectedHalfW) < 1e-4);
  assert.ok(Math.abs(box.max.x - expectedHalfW) < 1e-4);
  assert.ok(box.min.y > CARD_H / 2 - 0.05 && box.max.y > CARD_H / 2, `clip y [${box.min.y}, ${box.max.y}]`);
  assert.ok(box.max.z > PAPER_FRONT_Z, `clip max.z ${box.max.z} must protrude above paper front`);
});

test("brief folio box wraps the Brief card cleanly and clears the incoming offers row", () => {
  const card = CARD_BOXES.brief;
  const folio = BRIEF_FOLIO_BOX;
  const ratio = card.height / card.width;
  assert.ok(ratio > 0.7 && ratio < 1.414, `brief ratio ${ratio}`);
  const margin = card.left - folio.left;
  assert.equal(margin, 7);
  assert.equal(card.top - folio.top, margin);
  assert.equal(folio.width, card.width + 2 * margin);
  assert.equal(folio.height, card.height + 2 * margin);
  // Folio tidak boleh menabrak baris Penawaran yang masuk saat Brief masih di meja.
  assert.ok(folio.top + folio.height < CARD_BOXES.offers[0].top);
});

test("brief copy lists work needed, keeps budget consistent, uses GLOSSARY terms, and avoids cork/pushpin/sticky remnants", () => {
  assert.equal(BRIEF_CONTENT.eyebrow, "Brief · Papan Brief");
  assert.equal(BRIEF_CONTENT.tag, "BRIEF");
  assert.equal(BRIEF_CONTENT.board, "Papan Brief");
  assert.equal(BRIEF_CONTENT.openLabel, "Terbuka");
  assert.equal(BRIEF_CONTENT.title, "Logo kedai Kopi Senja");
  assert.equal(BRIEF_CONTENT.needsLabel, "KEBUTUHAN");
  assert.ok(BRIEF_CONTENT.needs.length >= 2);
  assert.equal(BRIEF_CONTENT.budget, 1_200_000);
  assert.ok(BRIEF_CONTENT.budgetLabel.includes(`Rp${BRIEF_CONTENT.budget.toLocaleString("id-ID")}`));
  assert.equal(BRIEF_CONTENT.clientInitials, "KS");
  assert.equal(BRIEF_CONTENT.clientName, "Kopi Senja");
  assert.equal(BRIEF_CONTENT.clientCity, "Semarang");
  assert.ok(BRIEF_CONTENT.client.startsWith("Klien:"));

  const allText = JSON.stringify(BRIEF_CONTENT).toLowerCase();
  for (const banned of ["saldo", "dana ditahan", "escrow", "lowongan", "job post"]) {
    assert.ok(!allText.includes(banned), `brief copy must not contain "${banned}"`);
  }

  const cardSrc = readFileSync(BRIEF_CARD_PATH, "utf8");
  for (const legacy of ["CorkBoard", "createCorkBoardGeometry", "createPushPinGeometry", "#FFE27A", "CATATAN KLIEN"]) {
    assert.ok(!cardSrc.includes(legacy), `BriefCard3D must not retain legacy "${legacy}"`);
  }
});

test("minimalist Brief inks and teal pills keep WCAG AA >= 4.5:1 contrast", () => {
  assert.ok(contrastRatio(HERO_THEME.cardInk, HERO_THEME.paper) >= 4.5, "ink on paper");
  assert.ok(contrastRatio(HERO_THEME.cardMuted, HERO_THEME.paper) >= 4.5, "muted on paper");
  assert.ok(contrastRatio("#11786c", "#dff3f0") >= 4.5, "BRIEF pill ink on #dff3f0");
  assert.ok(contrastRatio("#11786c", "#e7f5f2") >= 4.5, "Terbuka pill ink on #e7f5f2");
  assert.ok(contrastRatio("#158477", HERO_THEME.paper) >= 4.5, "footer status ink on paper");
  assert.ok(contrastRatio(HERO_THEME.cardInk, "#f5f9f8") >= 4.5, "budget amount ink on budget box");
  assert.ok(contrastRatio(HERO_THEME.cardMuted, "#f5f9f8") >= 4.5, "budget heading ink on budget box");
});
