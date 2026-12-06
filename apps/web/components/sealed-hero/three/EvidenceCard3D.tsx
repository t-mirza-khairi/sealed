"use client";

import { useEffect, useMemo } from "react";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { CARD_BOXES, boxSizeToThree, type PoseVariant, type ScenePose } from "../pose";
import CardText from "./CardText";
import { FOLDER, createFolderBackGeometry, createFolderPocketGeometry } from "./folder";
import { useHeroTheme } from "./HeroThemeContext";
import PaperCard3D from "./PaperCard3D";
import { PAPER_BEVEL, PAPER_FRONT_Z, createCurledPaperGeometry, createPaperBackGeometry } from "./paperMaterial";
import { createStapleGeometry } from "./stapleGeometry";
import { EVIDENCE_CONTENT } from "./stageCopy";

const [CARD_W, CARD_H] = boxSizeToThree(CARD_BOXES.evidence);
const SHEETS = FOLDER.sheets;
const RECEIPT_TORN = { teeth: 4, depth: 0.05 } as const;
/** Receipt dibuat dari lembar setebal kertas yang dipipihkan. */
const RECEIPT_FLATTEN = 0.12;
const POCKET_Z = PAPER_FRONT_Z + 0.04;
/**
 * Lapisan map digambar dari depan ke belakang, sebelum panel belakangnya (renderOrder 0) dan sesudah meja (-1),
 * agar saat memudar lapisan di belakang gagal uji kedalaman dan tidak tembus pandang.
 */
const ORDER = { label: -0.6, pocket: -0.5, receipt: -0.4, addendum: -0.3, contract: -0.2 } as const;

/** Goresan baris tulisan di tiap lembar: [x pusat, jarak dari tepi atas lembar, lebar]. */
const INK_LINES = {
  contract: [[-0.46, 0.05, 0.5], [-0.52, 0.09, 0.38], [-0.48, 0.13, 0.46]],
  addendum: [[-0.06, 0.1, 0.4], [-0.1, 0.16, 0.32], [-0.04, 0.22, 0.44]],
  receipt: [[0, 0.09, 0.28], [0, 0.15, 0.28], [0, 0.21, 0.28], [0, 0.29, 0.28]],
} as const;

const selectEvidence = (s: ScenePose) => s.evidence;

/** Map dokumen bertab: Kontrak, Addendum, dan struk Pembayaran terselip di balik sampul depannya. */
export default function EvidenceCard3D({
  progress,
  variant,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
}) {
  const theme = useHeroTheme();
  const geoms = useMemo(
    () => ({
      contract: createPaperBackGeometry(SHEETS.contract.width, SHEETS.contract.height, 0.01),
      addendum: createPaperBackGeometry(SHEETS.addendum.width, SHEETS.addendum.height, 0.01),
      receipt: createCurledPaperGeometry(SHEETS.receipt.width, SHEETS.receipt.height, 0, RECEIPT_TORN).scale(1, 1, RECEIPT_FLATTEN),
      staple: createStapleGeometry(0.13, 0.012, 0.008),
      line: new THREE.PlaneGeometry(1, 0.012),
      pocket: createFolderPocketGeometry(CARD_W - PAPER_BEVEL * 2, FOLDER.pocket.height, FOLDER.pocket.drop),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      for (const g of Object.values(geoms)) g.dispose();
    };
  }, [geoms]);

  const sheets = [
    { name: "contract", z: PAPER_FRONT_Z + 0.008, face: 0.002, color: theme.paperBorder, ink: theme.cardMuted },
    { name: "addendum", z: PAPER_FRONT_Z + 0.018, face: 0.002, color: theme.paper, ink: theme.cardMuted },
    { name: "receipt", z: PAPER_FRONT_Z + 0.028, face: 0.006, color: theme.thermalPaper, ink: theme.thermalMuted },
  ] as const;

  return (
    <PaperCard3D
      box={CARD_BOXES.evidence}
      cardId="evidence"
      pose={selectEvidence}
      progress={progress}
      variant={variant}
      createBody={createFolderBackGeometry}
      color={theme.folderBack}
    >
      <CardText
        weight="medium"
        fontSize={0.13}
        tone="ink"
        anchorY="middle"
        position={[-CARD_W / 2 + 0.11, CARD_H / 2 - FOLDER.tab.height / 2, PAPER_FRONT_Z]}
        renderOrder={ORDER.label}
      >
        {EVIDENCE_CONTENT.title}
      </CardText>

      {sheets.map(({ name, z, face, color, ink }) => {
        const sheet = SHEETS[name];
        return (
          <group key={name} position={[sheet.x, CARD_H / 2 - sheet.top - sheet.height / 2, z]} rotation={[0, 0, sheet.tilt]}>
            <mesh geometry={geoms[name]} renderOrder={ORDER[name]} receiveShadow>
              <meshStandardMaterial color={color} roughness={0.92} transparent />
            </mesh>
            {INK_LINES[name].map(([x, top, width]) => (
              <mesh
                key={top}
                geometry={geoms.line}
                position={[x, sheet.height / 2 - top, face]}
                scale={[width, 1, 1]}
                // Sesudah lembarnya: tanpa tulis kedalaman, goresan yang digambar lebih dulu akan tertimpa.
                renderOrder={ORDER[name] + 0.05}
              >
                <meshBasicMaterial color={ink} transparent depthWrite={false} toneMapped={false} />
              </mesh>
            ))}
            {name === "addendum" && (
              <mesh
                geometry={geoms.staple}
                position={[-sheet.width / 2 + 0.09, sheet.height / 2 - 0.07, face]}
                rotation={[0, 0, Math.PI / 4]}
                renderOrder={ORDER[name]}
              >
                <meshStandardMaterial color={theme.stapleMetal} metalness={0.55} roughness={0.32} transparent />
              </mesh>
            )}
          </group>
        );
      })}

      <mesh
        geometry={geoms.pocket}
        position={[0, -CARD_H / 2 + PAPER_BEVEL + FOLDER.pocket.height / 2, POCKET_Z]}
        renderOrder={ORDER.pocket}
        receiveShadow
      >
        <meshStandardMaterial color={theme.folder} roughness={0.92} transparent />
      </mesh>
      <CardText
        fontSize={0.115}
        tone="ink"
        anchorX="center"
        anchorY="middle"
        position={[0, -CARD_H / 2 + FOLDER.pocket.height / 2 - 0.05, POCKET_Z + 0.002]}
        renderOrder={ORDER.label}
      >
        {EVIDENCE_CONTENT.subtitle}
      </CardText>
    </PaperCard3D>
  );
}
