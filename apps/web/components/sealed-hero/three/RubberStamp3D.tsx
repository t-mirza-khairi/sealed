"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Text } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { elementToThree, poseAt, type ElementPose, type PoseVariant, type ScenePose } from "../pose";
import { FONT_MEDIUM } from "./CardText";
import { useHeroTheme } from "./HeroThemeContext";
import {
  createLockIconGeometry,
  createStampBorderGeometry,
  getInkStampAlphaMap,
} from "./stage2to3Geometry";

export default function RubberStamp3D({
  label,
  icon,
  width,
  height,
  position,
  fontSize,
  pose,
  parentOpacity,
  progress,
  variant,
}: {
  label: string;
  icon?: "lock";
  width: number;
  height: number;
  position: readonly [number, number, number];
  fontSize: number;
  pose: (s: ScenePose) => ElementPose;
  parentOpacity: (s: ScenePose) => number;
  progress: MotionValue<number>;
  variant: PoseVariant;
}) {
  const theme = useHeroTheme();
  const invalidate = useThree((s) => s.invalidate);
  const groupRef = useRef<THREE.Group>(null);
  const textRef = useRef<THREE.Mesh>(null);
  const variantRef = useRef(variant);
  variantRef.current = variant;
  const poseRef = useRef(pose);
  poseRef.current = pose;
  const parentOpacityRef = useRef(parentOpacity);
  parentOpacityRef.current = parentOpacity;

  const iconSize = fontSize * 0.92;
  const borderGeom = useMemo(() => createStampBorderGeometry(width, height), [width, height]);
  const iconGeom = useMemo(
    () => (icon === "lock" ? createLockIconGeometry(iconSize) : null),
    [icon, iconSize],
  );
  const alphaMap = useMemo(() => getInkStampAlphaMap(), []);

  const materials = useMemo(() => {
    const border = new THREE.MeshBasicMaterial({
      color: theme.successBorder,
      alphaMap,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    const ink = new THREE.MeshBasicMaterial({
      color: theme.success,
      alphaMap,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    const textBase = new THREE.MeshBasicMaterial({
      color: theme.success,
      alphaMap,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    return { border, ink, textBase };
    // Warna diperbarui lewat useLayoutEffect saat tema berubah agar tidak recreate material.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alphaMap]);

  useEffect(() => {
    return () => {
      borderGeom.dispose();
    };
  }, [borderGeom]);

  useEffect(() => {
    return () => {
      iconGeom?.dispose();
    };
  }, [iconGeom]);

  useEffect(() => {
    return () => {
      materials.border.dispose();
      materials.ink.dispose();
      materials.textBase.dispose();
    };
  }, [materials]);

  useLayoutEffect(() => {
    materials.border.color.set(theme.successBorder);
    materials.ink.color.set(theme.success);
    materials.textBase.color.set(theme.success);
    const tMat = textRef.current?.material;
    if (tMat && !Array.isArray(tMat) && "color" in tMat && tMat.color instanceof THREE.Color) {
      tMat.color.set(theme.success);
    }
    invalidate();
  }, [materials, theme, invalidate]);

  const applyPose = useCallback(() => {
    const group = groupRef.current;
    if (!group) return;
    const scenePose = poseAt(progress.get(), variantRef.current);
    const stamp = elementToThree(poseRef.current(scenePose));
    const effectiveOpacity = parentOpacityRef.current(scenePose) * stamp.opacity;

    group.userData.opacityScale = stamp.opacity;
    group.position.set(
      position[0] + stamp.position[0],
      position[1] + stamp.position[1],
      position[2] + stamp.position[2],
    );
    group.rotation.set(stamp.rotation[0], stamp.rotation[1], stamp.rotation[2], "XYZ");
    group.scale.setScalar(stamp.scale);
    group.visible = effectiveOpacity > 0.001;

    materials.border.opacity = effectiveOpacity;
    materials.ink.opacity = effectiveOpacity;
    materials.textBase.opacity = effectiveOpacity;
    const tMat = textRef.current?.material;
    if (tMat && !Array.isArray(tMat)) {
      tMat.transparent = true;
      tMat.opacity = effectiveOpacity;
    }
  }, [materials, position, progress]);

  useLayoutEffect(() => {
    applyPose();
  }, [applyPose, variant]);

  useFrame(applyPose);

  const hasIcon = icon === "lock" && iconGeom !== null;
  const gap = 0.045;
  const labelWidthEst = label.length * fontSize * 0.56;
  const totalContentW = (hasIcon ? iconSize + gap : 0) + labelWidthEst;
  const iconX = -totalContentW / 2 + iconSize / 2;
  const textX = hasIcon ? iconX + iconSize / 2 + gap : 0;

  return (
    <group ref={groupRef}>
      <mesh geometry={borderGeom} material={materials.border} renderOrder={2} />
      {hasIcon && <mesh geometry={iconGeom} material={materials.ink} position={[iconX, 0, 0.001]} renderOrder={2} />}
      <Text
        ref={textRef}
        font={FONT_MEDIUM}
        fontSize={fontSize}
        color={theme.success}
        material={materials.textBase}
        anchorX={hasIcon ? "left" : "center"}
        anchorY="middle"
        position={[textX, 0, 0.001]}
        renderOrder={2}
        onSync={(troika: THREE.Mesh) => {
          const mat = troika?.material;
          if (mat && !Array.isArray(mat)) {
            mat.toneMapped = false;
            mat.depthWrite = false;
            mat.needsUpdate = true;
          }
          applyPose();
          invalidate();
        }}
      >
        {label}
      </Text>
    </group>
  );
}
