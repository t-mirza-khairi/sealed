"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { ADDENDUM_STAPLE, CARD_BOXES, WORLD_UNIT, boxSizeToThree, poseAt, type PoseVariant, type ScenePose } from "../pose";
import CardText from "./CardText";
import { useHeroTheme } from "./HeroThemeContext";
import PaperCard3D from "./PaperCard3D";
import { PAPER_FRONT_Z, SHEET_CURL } from "./paperMaterial";
import { ADDENDUM_CONTENT } from "./stageCopy";
import { createStapleGeometry } from "./stapleGeometry";

const [CARD_W, CARD_H] = boxSizeToThree(CARD_BOXES.addendum);
const PAD = 0.16;
const TEXT_X = -CARD_W / 2 + PAD;
const TEXT_W = CARD_W - PAD * 2;
/** Baris pertama mulai di bawah staples. */
const TEXT_TOP = CARD_H / 2 - 0.34;
const APPROVED_Y = -0.5;
const STAPLE_POS = [ADDENDUM_STAPLE.x * WORLD_UNIT, -ADDENDUM_STAPLE.y * WORLD_UNIT, PAPER_FRONT_Z] as const;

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
    <group ref={approvedRef} position={[TEXT_X, APPROVED_Y, PAPER_FRONT_Z]}>
      <mesh geometry={checkGeometry} position={[0.065, -0.07, 0]} scale={1.25}>
        <meshBasicMaterial color={theme.successDeep} transparent depthWrite={false} toneMapped={false} side={THREE.FrontSide} />
      </mesh>
      <CardText
        weight="medium"
        fontSize={0.14}
        color={theme.successDeep}
        maxWidth={TEXT_W - 0.19}
        position={[0.18, 0, 0]}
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
  const stapleGeom = useMemo(() => createStapleGeometry(0.24, 0.018, 0.012), []);
  const ruleGeom = useMemo(() => new THREE.PlaneGeometry(TEXT_W, 0.006), []);

  useEffect(() => {
    return () => {
      stapleGeom.dispose();
      ruleGeom.dispose();
    };
  }, [stapleGeom, ruleGeom]);

  return (
    <PaperCard3D box={CARD_BOXES.addendum} cardId="addendum" pose={selectAddendum} progress={progress} variant={variant} curl={SHEET_CURL}>
      {/* Staples miring di pojok kiri atas, menembus ke lembar Kontrak di belakangnya */}
      <mesh geometry={stapleGeom} position={STAPLE_POS} rotation={[0, 0, Math.PI / 4]}>
        <meshStandardMaterial color={theme.stapleMetal} metalness={0.9} roughness={0.22} envMapIntensity={1.3} />
      </mesh>
      <CardText fontSize={0.13} tone="muted" maxWidth={TEXT_W} position={[TEXT_X, TEXT_TOP, PAPER_FRONT_Z]}>
        {ADDENDUM_CONTENT.label}
      </CardText>
      <mesh geometry={ruleGeom} position={[0, TEXT_TOP - 0.22, PAPER_FRONT_Z]} renderOrder={1}>
        <meshBasicMaterial color={theme.cardMuted} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <CardText fontSize={0.21} weight="medium" tone="ink" maxWidth={TEXT_W} position={[TEXT_X, TEXT_TOP - 0.36, PAPER_FRONT_Z]}>
        {ADDENDUM_CONTENT.title}
      </CardText>
      <CardText fontSize={0.2} tone="ink" maxWidth={TEXT_W} position={[TEXT_X, TEXT_TOP - 0.72, PAPER_FRONT_Z]}>
        {ADDENDUM_CONTENT.amountLabel}
      </CardText>
      <ApprovedBadge progress={progress} variant={variant} />
    </PaperCard3D>
  );
}
