"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { CARD_BOXES, boxSizeToThree, poseAt, type PoseVariant, type ScenePose } from "../pose";
import CardText, { FONT_MEDIUM, FONT_REGULAR } from "./CardText";
import { useHeroTheme } from "./HeroThemeContext";
import PaperCard3D from "./PaperCard3D";
import { PAPER_FRONT_Z } from "./paperMaterial";
import { ADDENDUM_CONTENT } from "./stageCopy";

const [CARD_W, CARD_H] = boxSizeToThree(CARD_BOXES.addendum);
const PAD = 0.12;
const TEXT_X = -CARD_W / 2 + PAD;
const TEXT_TOP = CARD_H / 2 - PAD;

const selectAddendum = (s: ScenePose) => s.addendum;

function createCheckmarkGeometry(): THREE.ShapeGeometry {
  // Poligon centang 0.105 × 0.085 world unit di pusat lokal.
  const shape = new THREE.Shape();
  shape.moveTo(-0.048, -0.004);
  shape.lineTo(-0.036, 0.008);
  shape.lineTo(-0.012, -0.016);
  shape.lineTo(0.036, 0.032);
  shape.lineTo(0.048, 0.02);
  shape.lineTo(-0.012, -0.04);
  shape.closePath();
  return new THREE.ShapeGeometry(shape);
}

/**
 * Dirender sebagai anak PaperCard3D agar useLayoutEffect & useFrame memperbarui
 * `userData.opacityScale` sebelum PaperCard3D menjalankan applyOpacityTree.
 */
function ApprovedBadge({
  progress,
  variant,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
}) {
  const theme = useHeroTheme();
  const approvedRef = useRef<THREE.Group>(null);
  const variantRef = useRef(variant);
  variantRef.current = variant;

  const checkGeometry = useMemo(() => createCheckmarkGeometry(), []);

  useEffect(() => {
    return () => {
      checkGeometry.dispose();
    };
  }, [checkGeometry]);

  const applyApproved = useCallback(() => {
    const group = approvedRef.current;
    if (!group) return;
    const approved = poseAt(progress.get(), variantRef.current).addendum.approvedOpacity;
    group.visible = approved > 0.001;
    group.userData.opacityScale = approved;
  }, [progress]);

  useLayoutEffect(() => {
    applyApproved();
  }, [applyApproved, variant]);

  useFrame(applyApproved);

  return (
    <group ref={approvedRef} position={[TEXT_X, TEXT_TOP - 0.59, PAPER_FRONT_Z]}>
      <mesh geometry={checkGeometry} position={[0.052, -0.056, 0]}>
        <meshBasicMaterial color={theme.successDeep} transparent depthWrite={false} toneMapped={false} side={THREE.FrontSide} />
      </mesh>
      <CardText
        font={FONT_REGULAR}
        fontSize={0.112}
        color={theme.successDeep}
        anchorX="left"
        anchorY="top"
        maxWidth={CARD_W - PAD * 2 - 0.16}
        position={[0.15, 0, 0]}
      >
        {ADDENDUM_CONTENT.approvedLabel}
      </CardText>
    </group>
  );
}

export default function AddendumCard3D({
  progress,
  variant,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
}) {
  const theme = useHeroTheme();

  return (
    <PaperCard3D box={CARD_BOXES.addendum} pose={selectAddendum} progress={progress} variant={variant}>
      <CardText
        font={FONT_REGULAR}
        fontSize={0.11}
        color={theme.cardMuted}
        anchorX="left"
        anchorY="top"
        maxWidth={CARD_W - PAD * 2}
        position={[TEXT_X, TEXT_TOP, PAPER_FRONT_Z]}
      >
        {ADDENDUM_CONTENT.label}
      </CardText>
      <CardText
        font={FONT_MEDIUM}
        fontSize={0.138}
        color={theme.cardInk}
        anchorX="left"
        anchorY="top"
        maxWidth={CARD_W - PAD * 2}
        position={[TEXT_X, TEXT_TOP - 0.15, PAPER_FRONT_Z]}
      >
        {ADDENDUM_CONTENT.title}
      </CardText>
      <CardText
        font={FONT_REGULAR}
        fontSize={0.115}
        color={theme.cardMuted}
        anchorX="left"
        anchorY="top"
        maxWidth={CARD_W - PAD * 2}
        position={[TEXT_X, TEXT_TOP - 0.36, PAPER_FRONT_Z]}
      >
        {ADDENDUM_CONTENT.amountLabel}
      </CardText>
      <ApprovedBadge progress={progress} variant={variant} />
    </PaperCard3D>
  );
}
