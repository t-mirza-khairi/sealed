"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Text } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { boxSizeToThree, poseAt, type PoseVariant } from "../pose";
import { useHeroTheme } from "./HeroThemeContext";
import { createPillTexture, pillTextInsetPx } from "./pillTexture";
import { HERO_FONTS, prepareSdfText, setTroikaFillOpacity, type TroikaTextMesh } from "./previewLayout";
import { OPEN_PILL_BOX, OPEN_PILL_LABEL, openPillToThree } from "./waxSealGeometry";

const [PILL_W, PILL_H] = boxSizeToThree(OPEN_PILL_BOX);

/** Pill "File asli terbuka" di bawah kartu Preview yang muncul hanya setelah segel pecah dan tagihan lunas. */
export default function OpenPill3D({
  progress,
  variant,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
}) {
  const theme = useHeroTheme();
  const invalidate = useThree((s) => s.invalidate);
  const groupRef = useRef<THREE.Group>(null);
  const textRef = useRef<TroikaTextMesh>(null);
  const variantRef = useRef(variant);
  variantRef.current = variant;

  const geometry = useMemo(() => new THREE.PlaneGeometry(PILL_W, PILL_H), []);
  const texture = useMemo(
    () =>
      createPillTexture({
        widthPx: OPEN_PILL_BOX.width,
        heightPx: OPEN_PILL_BOX.height,
        bg: theme.successPillBg,
        border: theme.successPillBorder,
        discBg: theme.successPillInk,
        discInk: theme.successPillBg,
        icon: "download",
      }),
    [theme.successPillBg, theme.successPillBorder, theme.successPillInk],
  );
  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    // Map disinkronkan di useLayoutEffect saat tema berganti.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useLayoutEffect(() => {
    material.map = texture;
    material.needsUpdate = true;
    invalidate();
  }, [material, texture, invalidate]);

  const applyPillPose = useCallback(() => {
    const group = groupRef.current;
    if (!group) return;
    const s = poseAt(progress.get(), variantRef.current);
    const pill = openPillToThree(s.openPill, s.preview.opacity);
    group.visible = pill.visible;
    group.position.set(pill.position[0], pill.position[1], pill.position[2]);
    group.scale.setScalar(pill.scale);
    material.opacity = pill.opacity;
    if (textRef.current) {
      setTroikaFillOpacity(textRef.current, pill.opacity);
    }
  }, [material, progress]);

  useLayoutEffect(() => {
    applyPillPose();
  }, [applyPillPose, variant]);

  useFrame(applyPillPose);

  const onTextSync = useCallback(
    (troika: THREE.Mesh) => {
      prepareSdfText(troika);
      applyPillPose();
      invalidate();
    },
    [applyPillPose, invalidate],
  );

  return (
    <group userData={{ ownOpacity: true }}>
      <group ref={groupRef}>
        <mesh geometry={geometry} material={material} renderOrder={4} castShadow={false} />
        <Text
          ref={textRef}
          font={HERO_FONTS.medium}
          fontSize={0.125}
          color={theme.successPillInk}
          anchorX="left"
          anchorY="middle"
          position={[-PILL_W / 2 + (pillTextInsetPx(OPEN_PILL_BOX.height) * PILL_W) / OPEN_PILL_BOX.width, 0, 0.002]}
          renderOrder={5}
          onSync={onTextSync}
        >
          {OPEN_PILL_LABEL}
        </Text>
      </group>
    </group>
  );
}
