"use client";

import { useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import {
  elementToThree,
  poseAt,
  type ElementPose,
  type PoseVariant,
  type ScenePose,
  type Vec3,
} from "../pose";
import CardText, { FONT_MEDIUM } from "./CardText";
import { useHeroTheme } from "./HeroThemeContext";
import { getStampFrameTexture } from "./stampMaterial";

/** Stempel tinta karet 3D reusable ("Lunas", "Terkunci") yang mengikuti `poseAt`. */
export default function InkStamp3D({
  label,
  pose,
  progress,
  variant,
  position,
  width,
  height,
  fontSize,
}: {
  label: string;
  pose: (s: ScenePose) => ElementPose;
  progress: MotionValue<number>;
  variant: PoseVariant;
  position: Vec3;
  width: number;
  height: number;
  fontSize: number;
}) {
  const theme = useHeroTheme();
  const groupRef = useRef<THREE.Group>(null);
  const poseRef = useRef(pose);
  poseRef.current = pose;
  const variantRef = useRef(variant);
  variantRef.current = variant;

  const frameTexture = useMemo(() => getStampFrameTexture(), []);

  const applyPose = useCallback(() => {
    const group = groupRef.current;
    if (!group) return;
    const { rotation, scale, opacity } = elementToThree(
      poseRef.current(poseAt(progress.get(), variantRef.current)),
    );
    group.rotation.set(rotation[0], rotation[1], rotation[2], "XYZ");
    group.scale.setScalar(scale);
    group.visible = opacity > 0.001;
    group.userData.opacityScale = opacity;
  }, [progress]);

  useLayoutEffect(() => {
    applyPose();
  }, [applyPose, variant]);

  useFrame(applyPose);

  return (
    <group ref={groupRef} position={position}>
      <mesh>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial
          map={frameTexture}
          color={theme.successBorder}
          transparent
          depthWrite={false}
          toneMapped={false}
          side={THREE.FrontSide}
        />
      </mesh>
      <CardText
        font={FONT_MEDIUM}
        fontSize={fontSize}
        color={theme.success}
        anchorX="center"
        anchorY="middle"
        position={[0, 0, 0.002]}
      >
        {label}
      </CardText>
    </group>
  );
}
