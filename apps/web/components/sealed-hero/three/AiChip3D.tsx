"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Text } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { boxSizeToThree, elementToThree, poseAt, type CardBox, type ElementPose, type PoseVariant } from "../pose";
import { useHeroTheme } from "./HeroThemeContext";
import { PAPER_FRONT_Z } from "./paperMaterial";
import { createPillTexture, pillTextInsetPx } from "./pillTexture";
import { AI_CHIP_BOX, CONFIRMED_CHIP_BOX, HERO_FONTS, prepareSdfText, setTroikaFillOpacity } from "./previewLayout";

type TroikaTextMesh = THREE.Mesh & { fillOpacity: number };

function syncChip(
  group: THREE.Group | null,
  bgMat: THREE.MeshBasicMaterial,
  textMesh: TroikaTextMesh | null,
  pose: ElementPose,
  box: CardBox,
  previewOpacity: number,
  zBias: number,
) {
  if (!group) return;
  const t = elementToThree(pose, box);
  const opacity = previewOpacity * t.opacity;
  group.position.set(t.position[0], t.position[1], PAPER_FRONT_Z + t.position[2] + zBias);
  group.scale.setScalar(t.scale);
  group.visible = opacity > 0.001;
  bgMat.opacity = opacity;

  if (textMesh) {
    setTroikaFillOpacity(textMesh, opacity);
  }
}

const [AI_W, AI_H] = boxSizeToThree(AI_CHIP_BOX);
const [CONF_W, CONF_H] = boxSizeToThree(CONFIRMED_CHIP_BOX);
const AI_TEXT_X = (pillTextInsetPx(AI_CHIP_BOX.height) * AI_W) / AI_CHIP_BOX.width;
const CONF_TEXT_X = (pillTextInsetPx(CONFIRMED_CHIP_BOX.height) * CONF_W) / CONFIRMED_CHIP_BOX.width;

/** Chip saran label AI (garis putus-putus, masih saran) lalu chip label terkonfirmasi Freelancer (isi solid, sudah diputuskan). */
export default function AiChip3D({
  progress,
  variant,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
}) {
  const theme = useHeroTheme();
  const invalidate = useThree((s) => s.invalidate);
  const aiGroupRef = useRef<THREE.Group>(null);
  const confGroupRef = useRef<THREE.Group>(null);
  const aiTextRef = useRef<TroikaTextMesh>(null);
  const confTextRef = useRef<TroikaTextMesh>(null);
  const variantRef = useRef(variant);
  variantRef.current = variant;

  const geometries = useMemo(() => {
    return {
      ai: new THREE.PlaneGeometry(AI_W, AI_H),
      confirmed: new THREE.PlaneGeometry(CONF_W, CONF_H),
    };
  }, []);

  const textures = useMemo(
    () => ({
      ai: createPillTexture({
        widthPx: AI_CHIP_BOX.width,
        heightPx: AI_CHIP_BOX.height,
        bg: theme.aiBg,
        border: theme.aiBorder,
        discBg: theme.aiBorder,
        discInk: "#ffffff",
        icon: "sparkles",
        dashed: true,
        gloss: 0.12,
      }),
      confirmed: createPillTexture({
        widthPx: CONFIRMED_CHIP_BOX.width,
        heightPx: CONFIRMED_CHIP_BOX.height,
        bg: theme.aiConfirmedBg,
        border: theme.aiConfirmedBorder,
        discBg: theme.aiConfirmedInk,
        discInk: theme.aiConfirmedBg,
        icon: "check",
      }),
    }),
    [theme.aiBg, theme.aiBorder, theme.aiInk, theme.aiConfirmedBg, theme.aiConfirmedBorder, theme.aiConfirmedInk],
  );

  const materials = useMemo(() => {
    const ai = new THREE.MeshBasicMaterial({
      map: textures.ai,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    const confirmed = new THREE.MeshBasicMaterial({
      map: textures.confirmed,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    return { ai, confirmed };
    // Map diperbarui di useLayoutEffect saat tema berganti.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      textures.ai.dispose();
      textures.confirmed.dispose();
    };
  }, [textures]);

  useEffect(() => {
    return () => {
      geometries.ai.dispose();
      geometries.confirmed.dispose();
      materials.ai.dispose();
      materials.confirmed.dispose();
    };
  }, [geometries, materials]);

  useLayoutEffect(() => {
    materials.ai.map = textures.ai;
    materials.ai.needsUpdate = true;
    materials.confirmed.map = textures.confirmed;
    materials.confirmed.needsUpdate = true;
    invalidate();
  }, [materials, textures, invalidate]);

  const applyChipPose = useCallback(() => {
    const s = poseAt(progress.get(), variantRef.current);
    syncChip(aiGroupRef.current, materials.ai, aiTextRef.current, s.aiChip, AI_CHIP_BOX, s.preview.opacity, 0);
    syncChip(
      confGroupRef.current,
      materials.confirmed,
      confTextRef.current,
      s.confirmedChip,
      CONFIRMED_CHIP_BOX,
      s.preview.opacity,
      0.004,
    );
  }, [materials, progress]);

  useLayoutEffect(() => {
    applyChipPose();
  }, [applyChipPose, variant]);

  useFrame(applyChipPose);

  const onTextSync = useCallback(
    (troika: THREE.Mesh) => {
      prepareSdfText(troika);
      applyChipPose();
      invalidate();
    },
    [applyChipPose, invalidate],
  );

  return (
    <group userData={{ ownOpacity: true }}>
      <group ref={aiGroupRef}>
        <mesh geometry={geometries.ai} material={materials.ai} renderOrder={4} castShadow={false} />
        <Text
          ref={aiTextRef}
          font={HERO_FONTS.medium}
          fontSize={0.112}
          color={theme.aiInk}
          anchorX="left"
          anchorY="middle"
          position={[-AI_W / 2 + AI_TEXT_X, 0, 0.002]}
          renderOrder={5}
          onSync={onTextSync}
        >
          Saran AI: di luar scope?
        </Text>
      </group>
      <group ref={confGroupRef}>
        <mesh geometry={geometries.confirmed} material={materials.confirmed} renderOrder={4} castShadow={false} />
        <Text
          ref={confTextRef}
          font={HERO_FONTS.medium}
          fontSize={0.112}
          color={theme.aiConfirmedInk}
          anchorX="left"
          anchorY="middle"
          position={[-CONF_W / 2 + CONF_TEXT_X, 0, 0.002]}
          renderOrder={5}
          onSync={onTextSync}
        >
          Di luar scope
        </Text>
      </group>
    </group>
  );
}
