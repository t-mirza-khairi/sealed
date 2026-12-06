"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { elementToThree, poseAt, type PoseVariant, type Vec3 } from "../pose";
import { lerp } from "../timeline";
import { useHeroTheme } from "./HeroThemeContext";
import { SHADOW_CAST_MIN_OPACITY } from "./paperMaterial";
import { syncSolidOpacity } from "./previewLayout";
import {
  PHONE_DIMS,
  createPhoneBodyGeometry,
  createPhoneScreenGeometry,
  createScanFrameGeometry,
  createScanLineGeometry,
} from "./qrisPhoneGeometry";

const SCAN_SWEEP_HALF = PHONE_DIMS.frameHeight / 2 - PHONE_DIMS.scanSweepMargin;

/** Ponsel prosedural 3D untuk memindai kode QR pada struk Pembayaran (layar polos + bingkai dan garis pindai). */
export default function QrisPhone3D({
  position,
  progress,
  variant,
}: {
  position: Vec3;
  progress: MotionValue<number>;
  variant: PoseVariant;
}) {
  const theme = useHeroTheme();
  const invalidate = useThree((s) => s.invalidate);
  const groupRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Mesh>(null);
  const scanLineRef = useRef<THREE.Mesh>(null);
  const variantRef = useRef(variant);
  variantRef.current = variant;

  const geoms = useMemo(
    () => ({
      body: createPhoneBodyGeometry(),
      screen: createPhoneScreenGeometry(),
      frame: createScanFrameGeometry(),
      scanLine: createScanLineGeometry(),
    }),
    [],
  );

  const materials = useMemo(
    () => ({
      body: new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.35 }),
      screen: new THREE.MeshStandardMaterial({ roughness: 0.14, metalness: 0.08 }),
      frame: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }),
      scanLine: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      for (const geom of Object.values(geoms)) geom.dispose();
      for (const mat of Object.values(materials)) mat.dispose();
    };
  }, [geoms, materials]);

  useLayoutEffect(() => {
    materials.body.color.set(theme.phoneBody);
    materials.screen.color.set(theme.phoneScreen);
    materials.frame.color.set(theme.phoneScanAccent);
    materials.scanLine.color.set(theme.phoneScanAccent);
    invalidate();
  }, [materials, theme.phoneBody, theme.phoneScreen, theme.phoneScanAccent, invalidate]);

  const applyPose = useCallback(() => {
    const group = groupRef.current;
    if (!group) return;
    const scenePose = poseAt(progress.get(), variantRef.current);
    const phone = elementToThree(scenePose.invoicePhone.pose);
    const effectiveOpacity = scenePose.invoice.opacity * phone.opacity;

    group.visible = effectiveOpacity > 0.001;
    group.position.set(
      position[0] + phone.position[0],
      position[1] + phone.position[1],
      position[2] + phone.position[2],
    );
    group.rotation.set(phone.rotation[0], phone.rotation[1], phone.rotation[2], "XYZ");
    group.scale.setScalar(phone.scale);

    syncSolidOpacity(materials.body, effectiveOpacity);
    syncSolidOpacity(materials.screen, effectiveOpacity);
    materials.frame.opacity = effectiveOpacity;

    if (bodyRef.current) bodyRef.current.castShadow = effectiveOpacity > SHADOW_CAST_MIN_OPACITY;

    const scanLine = scanLineRef.current;
    if (scanLine) {
      const scanOpacity = effectiveOpacity * scenePose.invoicePhone.scanLineOpacity;
      scanLine.visible = scanOpacity > 0.001;
      materials.scanLine.opacity = scanOpacity;
      scanLine.position.y = lerp(SCAN_SWEEP_HALF, -SCAN_SWEEP_HALF, scenePose.invoicePhone.scanProgress);
    }
  }, [materials, position, progress]);

  useLayoutEffect(() => {
    applyPose();
  }, [applyPose, variant]);

  useFrame(applyPose);

  return (
    <group userData={{ ownOpacity: true }}>
      <group ref={groupRef}>
        <mesh ref={bodyRef} geometry={geoms.body} material={materials.body} castShadow receiveShadow />
        <mesh geometry={geoms.screen} material={materials.screen} />
        <mesh geometry={geoms.frame} material={materials.frame} renderOrder={2} />
        <mesh ref={scanLineRef} geometry={geoms.scanLine} material={materials.scanLine} renderOrder={3} />
      </group>
    </group>
  );
}
