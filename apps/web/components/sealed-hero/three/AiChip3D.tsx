"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Text } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { boxSizeToThree, elementToThree, poseAt, type CardBox, type ElementPose, type PoseVariant } from "../pose";
import { useHeroTheme } from "./HeroThemeContext";
import { PAPER_FRONT_Z } from "./paperMaterial";
import { AI_CHIP_BOX, CONFIRMED_CHIP_BOX, HERO_FONTS, prepareSdfText, setTroikaFillOpacity } from "./previewLayout";

type TroikaTextMesh = THREE.Mesh & { fillOpacity: number };

const SPARKLE_STAR =
  "M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z";

function createChipTexture({
  widthPx,
  heightPx,
  bg,
  border,
  ink,
  dashed,
  icon,
}: {
  widthPx: number;
  heightPx: number;
  bg: string;
  border: string;
  ink: string;
  dashed: boolean;
  icon: "sparkles" | "check";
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

    ctx.lineWidth = 1.4 * scale;
    ctx.strokeStyle = border;
    ctx.setLineDash(dashed ? [4.5 * scale, 3 * scale] : []);
    ctx.stroke();

    ctx.save();
    ctx.setLineDash([]);
    ctx.translate(10 * scale, ((heightPx - 13) / 2) * scale);
    const iconScale = (13 * scale) / 24;
    ctx.scale(iconScale, iconScale);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (icon === "sparkles") {
      ctx.stroke(new Path2D(SPARKLE_STAR));
      ctx.stroke(new Path2D("M20 2v4M22 4h-4"));
      ctx.beginPath();
      ctx.arc(4, 20, 2, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.stroke(new Path2D("M20 6 9 17l-5-5"));
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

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

/** Chip saran label AI (putus-putus) lalu chip label terkonfirmasi Freelancer (solid). */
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
      ai: createChipTexture({
        widthPx: AI_CHIP_BOX.width,
        heightPx: AI_CHIP_BOX.height,
        bg: theme.aiBg,
        border: theme.aiBorder,
        ink: theme.aiInk,
        dashed: true,
        icon: "sparkles",
      }),
      confirmed: createChipTexture({
        widthPx: CONFIRMED_CHIP_BOX.width,
        heightPx: CONFIRMED_CHIP_BOX.height,
        bg: theme.aiConfirmedBg,
        border: theme.aiConfirmedBorder,
        ink: theme.aiConfirmedInk,
        dashed: false,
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
          font={HERO_FONTS.regular}
          fontSize={0.112}
          color={theme.aiInk}
          anchorX="left"
          anchorY="middle"
          position={[-AI_W / 2 + 0.27, 0, 0.002]}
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
          position={[-CONF_W / 2 + 0.27, 0, 0.002]}
          renderOrder={5}
          onSync={onTextSync}
        >
          Di luar scope
        </Text>
      </group>
    </group>
  );
}
