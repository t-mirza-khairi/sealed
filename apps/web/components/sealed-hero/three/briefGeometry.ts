import * as THREE from "three";
import { PAPER_FRONT_Z, PAPER_THICKNESS, createRoundedRectShape } from "./paperMaterial.ts";

/** Spesifikasi alas folio matte tipis di belakang kartu Brief. */
export const BRIEF_FOLIO = {
  /** Tambahan lebar & tinggi per sisi (unit dunia; 0.07 = 7px di ruang pose). */
  margin: 0.07,
  thickness: 0.018,
  radius: 0.085,
  bevel: 0.005,
  color: "#e6ecee",
} as const;

/** Spesifikasi klip logam silver tipis di tepi atas kartu Brief. */
export const BRIEF_CLIP = {
  width: 0.54,
  height: 0.075,
  depth: 0.02,
  radius: 0.032,
  bevel: 0.004,
  yOffset: 0.018,
  zOffset: -0.002,
  color: "#cfd6dc",
} as const;

/**
 * Alas folio matte tipis di belakang lembar Brief.
 * Duduk rapat tepat di belakang muka belakang kertas (`-PAPER_THICKNESS / 2`) tanpa menembus meja.
 */
export function createBriefFolioGeometry(cardWidth: number, cardHeight: number): THREE.ExtrudeGeometry {
  const folioW = cardWidth + BRIEF_FOLIO.margin * 2;
  const folioH = cardHeight + BRIEF_FOLIO.margin * 2;
  const geom = new THREE.ExtrudeGeometry(createRoundedRectShape(folioW, folioH, BRIEF_FOLIO.radius), {
    depth: BRIEF_FOLIO.thickness,
    bevelEnabled: true,
    bevelThickness: BRIEF_FOLIO.bevel,
    bevelSize: BRIEF_FOLIO.bevel,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geom.translate(0, 0, -PAPER_THICKNESS / 2 - BRIEF_FOLIO.thickness - BRIEF_FOLIO.bevel);
  return geom;
}

/** Klip logam silver tipis di tepi atas lembar Brief. */
export function createBriefClipGeometry(cardHeight: number): THREE.ExtrudeGeometry {
  const geom = new THREE.ExtrudeGeometry(
    createRoundedRectShape(BRIEF_CLIP.width, BRIEF_CLIP.height, BRIEF_CLIP.radius),
    {
      depth: BRIEF_CLIP.depth,
      bevelEnabled: true,
      bevelThickness: BRIEF_CLIP.bevel,
      bevelSize: BRIEF_CLIP.bevel,
      bevelSegments: 2,
      curveSegments: 8,
    },
  );
  geom.translate(0, cardHeight / 2 + BRIEF_CLIP.yOffset, PAPER_FRONT_Z + BRIEF_CLIP.zOffset);
  return geom;
}
