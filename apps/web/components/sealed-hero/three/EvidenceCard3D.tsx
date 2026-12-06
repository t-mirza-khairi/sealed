"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { CARD_BOXES, boxSizeToThree, poseAt, type PoseVariant, type ScenePose } from "../pose";
import CardText from "./CardText";
import { FOLDER, createFolderBackGeometry, createFolderPocketGeometry } from "./folder";
import { createHashThreadGeometry, hashChainAnchors, hashThreadDrawCount } from "./hashChain";
import { useHeroTheme } from "./HeroThemeContext";
import PaperCard3D from "./PaperCard3D";
import { PAPER_BEVEL, PAPER_FRONT_Z, createCurledPaperGeometry, createPaperBackGeometry } from "./paperMaterial";
import { createStapleGeometry } from "./stapleGeometry";
import { EVIDENCE_CONTENT } from "./stageCopy";

const [CARD_W, CARD_H] = boxSizeToThree(CARD_BOXES.evidence);
const SHEETS = FOLDER.sheets;
const ANCHORS = hashChainAnchors(SHEETS, CARD_H);
const RECEIPT_TORN = { teeth: 4, depth: 0.05 } as const;
/** Receipt dibuat dari lembar setebal kertas yang dipipihkan. */
const RECEIPT_FLATTEN = 0.12;
const POCKET_Z = PAPER_FRONT_Z + 0.04;
/**
 * Lapisan map digambar dari depan ke belakang, sebelum panel belakangnya (renderOrder 0) dan sesudah meja (-1),
 * agar saat memudar lapisan di belakang gagal uji kedalaman dan tidak tembus pandang.
 * Benang hash digambar setelah panel belakang (0.2) karena melintasi celah antardokumen tanpa depthWrite.
 */
const ORDER = { label: -0.6, pocket: -0.5, receipt: -0.4, addendum: -0.3, contract: -0.2, thread: 0.2 } as const;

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
  const invalidate = useThree((s) => s.invalidate);
  const variantRef = useRef(variant);
  variantRef.current = variant;
  const threadRefs = useRef<[THREE.Mesh | null, THREE.Mesh | null]>([null, null]);

  const geoms = useMemo(
    () => ({
      contract: createPaperBackGeometry(SHEETS.contract.width, SHEETS.contract.height, 0.01),
      addendum: createPaperBackGeometry(SHEETS.addendum.width, SHEETS.addendum.height, 0.01),
      receipt: createCurledPaperGeometry(SHEETS.receipt.width, SHEETS.receipt.height, 0, RECEIPT_TORN).scale(1, 1, RECEIPT_FLATTEN),
      staple: createStapleGeometry(0.13, 0.012, 0.008),
      line: new THREE.PlaneGeometry(1, 0.012),
      pocket: createFolderPocketGeometry(CARD_W - PAPER_BEVEL * 2, FOLDER.pocket.height, FOLDER.pocket.drop),
      contractToAddendumThread: createHashThreadGeometry(ANCHORS.contract, ANCHORS.addendum),
      addendumToReceiptThread: createHashThreadGeometry(ANCHORS.addendum, ANCHORS.receipt),
    }),
    [],
  );

  const threadMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: theme.hashThread,
        emissive: theme.hashThread,
        emissiveIntensity: 1.15,
        roughness: 0.25,
        metalness: 0.1,
        transparent: true,
        depthWrite: false,
      }),
    // Warna disinkronkan lewat useLayoutEffect saat tema berubah.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    return () => {
      for (const g of Object.values(geoms)) g.dispose();
      threadMaterial.dispose();
    };
  }, [geoms, threadMaterial]);

  useLayoutEffect(() => {
    threadMaterial.color.set(theme.hashThread);
    threadMaterial.emissive.set(theme.hashThread);
    invalidate();
  }, [threadMaterial, theme.hashThread, invalidate]);

  const applyThreads = useCallback(() => {
    const chain = poseAt(progress.get(), variantRef.current).hashChain;
    const threadGeoms = [geoms.contractToAddendumThread, geoms.addendumToReceiptThread] as const;
    for (let i = 0; i < 2; i++) {
      const count = hashThreadDrawCount(threadGeoms[i], chain[i]);
      threadGeoms[i].setDrawRange(0, count);
      const mesh = threadRefs.current[i];
      if (mesh) mesh.visible = count > 0;
    }
  }, [geoms.contractToAddendumThread, geoms.addendumToReceiptThread, progress]);

  useLayoutEffect(() => {
    applyThreads();
  }, [applyThreads, variant]);

  useFrame(applyThreads);

  const sheets = [
    { name: "contract", z: PAPER_FRONT_Z + SHEETS.contract.z, face: 0.002, color: theme.paperBorder, ink: theme.cardMuted },
    { name: "addendum", z: PAPER_FRONT_Z + SHEETS.addendum.z, face: 0.002, color: theme.paper, ink: theme.cardMuted },
    { name: "receipt", z: PAPER_FRONT_Z + SHEETS.receipt.z, face: 0.006, color: theme.thermalPaper, ink: theme.thermalMuted },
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

      <mesh
        ref={(el) => {
          threadRefs.current[0] = el;
        }}
        geometry={geoms.contractToAddendumThread}
        material={threadMaterial}
        renderOrder={ORDER.thread}
      />
      <mesh
        ref={(el) => {
          threadRefs.current[1] = el;
        }}
        geometry={geoms.addendumToReceiptThread}
        material={threadMaterial}
        renderOrder={ORDER.thread}
      />
    </PaperCard3D>
  );
}
