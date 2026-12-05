"use client";

import { useCallback, useLayoutEffect, useRef } from "react";
import { Text } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import type * as THREE from "three";
import { CARD_BOXES, boxSizeToThree, elementToThree, poseAt, type PoseVariant } from "../pose";

const FONT_REGULAR = "/fonts/inter-latin-400-normal.woff";
const FONT_MEDIUM = "/fonts/inter-latin-500-normal.woff";

type BriefLine = {
  text: string;
  yOffset: number;
  fontSize: number;
  font: string;
  color: string;
};

const [CARD_W, CARD_H] = boxSizeToThree(CARD_BOXES.brief);
const PAD = 0.14;
const TEXT_X = -CARD_W / 2 + PAD;
const TEXT_TOP = CARD_H / 2 - PAD;

const LINES: readonly BriefLine[] = [
  { text: "Brief · Papan Brief", yOffset: 0, fontSize: 0.12, font: FONT_REGULAR, color: "#575049" },
  { text: "Logo kedai Kopi Senja", yOffset: 0.18, fontSize: 0.14, font: FONT_MEDIUM, color: "#1c1917" },
  { text: "Anggaran Rp1.200.000 · 7 hari", yOffset: 0.5, fontSize: 0.12, font: FONT_REGULAR, color: "#575049" },
  { text: "Klien: UMKM, Semarang", yOffset: 0.68, fontSize: 0.12, font: FONT_REGULAR, color: "#575049" },
];

export default function BriefCard3D({
  progress,
  variant,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const groupRef = useRef<THREE.Group>(null);
  const sheetMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const borderMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const textRefs = useRef<Array<THREE.Mesh | null>>([]);
  const variantRef = useRef(variant);
  variantRef.current = variant;

  const applyPose = useCallback(() => {
    const group = groupRef.current;
    if (!group) return;
    const { position, rotation, scale, opacity } = elementToThree(
      poseAt(progress.get(), variantRef.current).brief,
      CARD_BOXES.brief,
    );
    group.position.set(position[0], position[1], position[2]);
    group.rotation.set(rotation[0], rotation[1], rotation[2], "XYZ");
    group.scale.setScalar(scale);
    group.visible = opacity > 0.001;

    if (sheetMatRef.current) sheetMatRef.current.opacity = opacity;
    if (borderMatRef.current) borderMatRef.current.opacity = opacity;
    for (const mesh of textRefs.current) {
      const mat = mesh?.material;
      if (mat && !Array.isArray(mat)) {
        mat.transparent = true;
        mat.opacity = opacity;
      }
    }
  }, [progress]);

  useLayoutEffect(() => {
    applyPose();
  }, [applyPose, variant]);

  useFrame(applyPose);

  return (
    <group ref={groupRef}>
      {/* Bingkai tipis agar tepi lembar Brief tetap terbaca sebelum material kertas & bayangan di #47. */}
      <mesh position={[0, 0, -0.001]}>
        <planeGeometry args={[CARD_W + 0.02, CARD_H + 0.02]} />
        <meshBasicMaterial ref={borderMatRef} color="#d9d1c5" transparent />
      </mesh>
      <mesh>
        <planeGeometry args={[CARD_W, CARD_H]} />
        <meshStandardMaterial ref={sheetMatRef} color="#fcfbf8" roughness={0.9} transparent />
      </mesh>
      {LINES.map((line, i) => (
        <Text
          key={line.text}
          ref={(el) => {
            textRefs.current[i] = el as THREE.Mesh | null;
          }}
          font={line.font}
          fontSize={line.fontSize}
          color={line.color}
          anchorX="left"
          anchorY="top"
          maxWidth={CARD_W - PAD * 2}
          position={[TEXT_X, TEXT_TOP - line.yOffset, 0.002]}
          onSync={() => invalidate()}
        >
          {line.text}
        </Text>
      ))}
    </group>
  );
}
