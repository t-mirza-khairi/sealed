"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { elementToThree, poseAt, type ElementPose, type PoseVariant, type ScenePose, type Vec3 } from "../pose";
import { useHeroTheme } from "./HeroThemeContext";
import { SHADOW_CAST_MIN_OPACITY } from "./paperMaterial";
import { syncSolidOpacity } from "./previewLayout";
import { createStampHandleGeometry, createStampMountGeometry, createStampPadGeometry } from "./stamperGeometry";

/** Karet stempel 3D prosedural bersama (gagang + dudukan + bantalan karet) untuk stempel Terkunci dan Lunas. */
export default function Stamper3D({
  width,
  height,
  position,
  pose,
  parentOpacity,
  progress,
  variant,
}: {
  width: number;
  height: number;
  position: Vec3;
  pose: (s: ScenePose) => ElementPose;
  parentOpacity: (s: ScenePose) => number;
  progress: MotionValue<number>;
  variant: PoseVariant;
}) {
  const theme = useHeroTheme();
  const invalidate = useThree((s) => s.invalidate);
  const groupRef = useRef<THREE.Group>(null);
  const padRef = useRef<THREE.Mesh>(null);
  const mountRef = useRef<THREE.Mesh>(null);
  const handleRef = useRef<THREE.Mesh>(null);
  const variantRef = useRef(variant);
  variantRef.current = variant;
  const poseRef = useRef(pose);
  poseRef.current = pose;
  const parentOpacityRef = useRef(parentOpacity);
  parentOpacityRef.current = parentOpacity;

  const padGeom = useMemo(() => createStampPadGeometry(width, height), [width, height]);
  const mountGeom = useMemo(() => createStampMountGeometry(width, height), [width, height]);
  const handleGeom = useMemo(() => createStampHandleGeometry(height), [height]);

  const materials = useMemo(
    () => ({
      rubber: new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 }),
      handle: new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.04 }),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      padGeom.dispose();
      mountGeom.dispose();
      handleGeom.dispose();
    };
  }, [padGeom, mountGeom, handleGeom]);

  useEffect(() => {
    return () => {
      materials.rubber.dispose();
      materials.handle.dispose();
    };
  }, [materials]);

  useLayoutEffect(() => {
    materials.rubber.color.set(theme.stampRubber);
    materials.handle.color.set(theme.stampHandle);
    invalidate();
  }, [materials, theme.stampRubber, theme.stampHandle, invalidate]);

  const applyPose = useCallback(() => {
    const group = groupRef.current;
    if (!group) return;
    const scenePose = poseAt(progress.get(), variantRef.current);
    const stamper = elementToThree(poseRef.current(scenePose));
    const effectiveOpacity = parentOpacityRef.current(scenePose) * stamper.opacity;

    group.visible = effectiveOpacity > 0.001;
    // +0.002 mencegah z-fighting dengan bidang tinta saat bantalan karet menyentuh kertas.
    group.position.set(
      position[0] + stamper.position[0],
      position[1] + stamper.position[1],
      position[2] + 0.002 + stamper.position[2],
    );
    group.rotation.set(stamper.rotation[0], stamper.rotation[1], stamper.rotation[2], "XYZ");
    group.scale.setScalar(stamper.scale);

    syncSolidOpacity(materials.rubber, effectiveOpacity);
    syncSolidOpacity(materials.handle, effectiveOpacity);
    const castShadow = effectiveOpacity > SHADOW_CAST_MIN_OPACITY;
    for (const mesh of [padRef.current, mountRef.current, handleRef.current]) {
      if (mesh) mesh.castShadow = castShadow;
    }
  }, [materials, position, progress]);

  useLayoutEffect(() => {
    applyPose();
  }, [applyPose, variant]);

  useFrame(applyPose);

  return (
    <group userData={{ ownOpacity: true }}>
      <group ref={groupRef}>
        <mesh ref={padRef} geometry={padGeom} material={materials.rubber} castShadow receiveShadow />
        <mesh ref={mountRef} geometry={mountGeom} material={materials.handle} castShadow receiveShadow />
        <mesh ref={handleRef} geometry={handleGeom} material={materials.handle} castShadow receiveShadow />
      </group>
    </group>
  );
}
