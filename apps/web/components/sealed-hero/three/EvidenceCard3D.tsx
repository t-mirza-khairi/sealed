"use client";

import { useEffect, useLayoutEffect, useMemo } from "react";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { CARD_BOXES, boxSizeToThree, type PoseVariant, type ScenePose } from "../pose";
import CardText, { FONT_MEDIUM, FONT_REGULAR } from "./CardText";
import { useHeroTheme } from "./HeroThemeContext";
import PaperCard3D from "./PaperCard3D";
import { PAPER_FRONT_Z } from "./paperMaterial";
import { EVIDENCE_CONTENT } from "./stageCopy";

const [CARD_W] = boxSizeToThree(CARD_BOXES.evidence);
const selectEvidence = (s: ScenePose) => s.evidence;

function createDocumentGeometry(): THREE.ShapeGeometry {
  // Lembar dokumen bertepi lipat kanan atas (0.17 × 0.21 world unit).
  const shape = new THREE.Shape();
  shape.moveTo(-0.085, -0.105);
  shape.lineTo(0.085, -0.105);
  shape.lineTo(0.085, 0.045);
  shape.lineTo(0.025, 0.105);
  shape.lineTo(-0.085, 0.105);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-0.068, -0.088);
  hole.lineTo(-0.068, 0.088);
  hole.lineTo(0.018, 0.088);
  hole.lineTo(0.018, 0.038);
  hole.lineTo(0.068, 0.038);
  hole.lineTo(0.068, -0.088);
  hole.closePath();
  shape.holes.push(hole);
  return new THREE.ShapeGeometry(shape);
}

export default function EvidenceCard3D({
  progress,
  variant,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
}) {
  const theme = useHeroTheme();
  const docGeom = useMemo(() => createDocumentGeometry(), []);
  const iconMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: theme.cardMuted,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        side: THREE.FrontSide,
      }),
    // Warna material disinkronkan lewat useLayoutEffect saat tema berubah.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    return () => {
      docGeom.dispose();
      iconMaterial.dispose();
    };
  }, [docGeom, iconMaterial]);

  useLayoutEffect(() => {
    iconMaterial.color.set(theme.cardMuted);
  }, [iconMaterial, theme.cardMuted]);

  const iconX = -CARD_W / 2 + 0.23;
  const textX = -CARD_W / 2 + 0.43;

  return (
    <PaperCard3D box={CARD_BOXES.evidence} cardId="evidence" pose={selectEvidence} progress={progress} variant={variant}>
      <group position={[iconX, 0, PAPER_FRONT_Z]}>
        <mesh geometry={docGeom} material={iconMaterial} />
        <mesh position={[-0.012, -0.02, 0.001]} material={iconMaterial}>
          <ringGeometry args={[0.022, 0.038, 20]} />
        </mesh>
        <mesh position={[-0.022, -0.056, 0.001]} rotation={[0, 0, -0.25]} material={iconMaterial}>
          <planeGeometry args={[0.016, 0.038]} />
        </mesh>
        <mesh position={[0.002, -0.056, 0.001]} rotation={[0, 0, 0.25]} material={iconMaterial}>
          <planeGeometry args={[0.016, 0.038]} />
        </mesh>
      </group>
      <CardText
        font={FONT_MEDIUM}
        fontSize={0.132}
        color={theme.cardInk}
        anchorX="left"
        anchorY="top"
        maxWidth={CARD_W - 0.54}
        position={[textX, 0.175, PAPER_FRONT_Z]}
      >
        {EVIDENCE_CONTENT.title}
      </CardText>
      <CardText
        font={FONT_REGULAR}
        fontSize={0.1}
        color={theme.cardMuted}
        anchorX="left"
        anchorY="top"
        maxWidth={CARD_W - 0.54}
        lineHeight={1.25}
        position={[textX, -0.01, PAPER_FRONT_Z]}
      >
        {EVIDENCE_CONTENT.subtitle}
      </CardText>
    </PaperCard3D>
  );
}
