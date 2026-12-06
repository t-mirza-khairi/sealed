"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Text } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { boxSizeToThree, poseAt, type PoseVariant } from "../pose";
import { useHeroTheme } from "./HeroThemeContext";
import { PAPER_BEVEL, createPaperBackGeometry } from "./paperMaterial";
import { HERO_FONTS, prepareSdfText, setTroikaFillOpacity, type TroikaTextMesh } from "./previewLayout";
import { OPEN_PILL_BOX, OPEN_PILL_LABEL, openPillToThree } from "./waxSealGeometry";

const [PILL_W, PILL_H] = boxSizeToThree(OPEN_PILL_BOX);
const PILL_CLEARCOAT = 0.85;
const PILL_ENV_INTENSITY = 0.9;

function createOpenPillTexture({
  widthPx,
  heightPx,
  bg,
  border,
  ink,
}: {
  widthPx: number;
  heightPx: number;
  bg: string;
  border: string;
  ink: string;
}): THREE.CanvasTexture {
  const scale = 4;
  const canvas = document.createElement("canvas");
  canvas.width = widthPx * scale;
  canvas.height = heightPx * scale;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const pad = 1 * scale;
    const w = (widthPx - 2) * scale;
    const h = (heightPx - 2) * scale;
    const r = h / 2;

    ctx.beginPath();
    ctx.roundRect(pad, pad, w, h, r);
    ctx.fillStyle = bg;
    ctx.fill();

    ctx.lineWidth = 1.25 * scale;
    ctx.strokeStyle = border;
    ctx.stroke();

    // Ikon Download bergaya Lucide (ukuran 14px) di sebelah kiri teks pill.
    ctx.save();
    ctx.translate(13 * scale, ((heightPx - 14) / 2) * scale);
    const iconScale = (14 * scale) / 24;
    ctx.scale(iconScale, iconScale);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke(new Path2D("M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"));
    ctx.stroke(new Path2D("M7 10l5 5 5-5"));
    ctx.stroke(new Path2D("M12 15V3"));
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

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

  const geometry = useMemo(
    () => createPaperBackGeometry(PILL_W + PAPER_BEVEL * 2, PILL_H + PAPER_BEVEL * 2, PILL_H / 2 + PAPER_BEVEL),
    [],
  );
  const texture = useMemo(
    () =>
      createOpenPillTexture({
        widthPx: OPEN_PILL_BOX.width,
        heightPx: OPEN_PILL_BOX.height,
        bg: theme.successPillBg,
        border: theme.successPillBorder,
        ink: theme.successPillInk,
      }),
    [theme.successPillBg, theme.successPillBorder, theme.successPillInk],
  );
  const material = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        roughness: 0.28,
        metalness: 0.05,
        clearcoat: PILL_CLEARCOAT,
        clearcoatRoughness: 0.14,
        envMapIntensity: PILL_ENV_INTENSITY,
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
    material.clearcoat = PILL_CLEARCOAT * pill.opacity;
    material.envMapIntensity = PILL_ENV_INTENSITY * pill.opacity;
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
          position={[-PILL_W / 2 + 0.32, 0, 0.002]}
          renderOrder={5}
          onSync={onTextSync}
        >
          {OPEN_PILL_LABEL}
        </Text>
      </group>
    </group>
  );
}
