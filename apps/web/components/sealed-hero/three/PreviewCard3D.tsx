"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Text } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { CARD_BOXES, poseAt, type PoseVariant, type ScenePose } from "../pose";
import AiChip3D from "./AiChip3D";
import { useHeroTheme } from "./HeroThemeContext";
import OpenPill3D from "./OpenPill3D";
import PaperCard3D from "./PaperCard3D";
import RevisionPin3D from "./RevisionPin3D";
import WaxSeal3D from "./WaxSeal3D";
import { PAPER_FRONT_Z, createRoundedRectShape, getPaperTextures } from "./paperMaterial";
import { HERO_FONTS, PREVIEW_ART, prepareSdfText, setTroikaFillOpacity, watermarkToThree } from "./previewLayout";

type WatermarkMesh = THREE.Mesh & {
  fillOpacity: number;
  outlineBlur: number;
  outlineOpacity: number;
};

function createCoffeeTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.scale(size / 24, size / 24);
    ctx.strokeStyle = PREVIEW_ART.accent;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const d of [
      "M10 2v2",
      "M14 2v2",
      "M6 2v2",
      "M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1",
    ]) {
      ctx.stroke(new Path2D(d));
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

const selectPreview = (s: ScenePose) => s.preview;

/** Kartu Preview 3D (tahap 4–7): karya Kopi Senja, watermark PREVIEW, pin Permintaan, dan chip label AI. */
export default function PreviewCard3D({
  progress,
  variant,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
}) {
  const theme = useHeroTheme();
  const invalidate = useThree((s) => s.invalidate);
  const watermarkRef = useRef<WatermarkMesh>(null);
  const variantRef = useRef(variant);
  variantRef.current = variant;

  const { bumpMap, roughnessMap } = useMemo(() => getPaperTextures(), []);
  const assets = useMemo(() => {
    const artGeo = new THREE.ShapeGeometry(
      createRoundedRectShape(PREVIEW_ART.width, PREVIEW_ART.height, PREVIEW_ART.radius),
      8,
    );
    const artMat = new THREE.MeshStandardMaterial({
      color: PREVIEW_ART.bg,
      roughness: 1,
      roughnessMap,
      bumpMap,
      bumpScale: theme.paperBumpScale * 0.6,
      metalness: 0,
      depthWrite: false,
    });
    const coffeeTex = createCoffeeTexture();
    const coffeeGeo = new THREE.PlaneGeometry(0.56, 0.56);
    const coffeeMat = new THREE.MeshBasicMaterial({
      map: coffeeTex,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    return { artGeo, artMat, coffeeTex, coffeeGeo, coffeeMat };
    // bumpScale disinkronkan lewat useLayoutEffect saat tema berubah.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bumpMap, roughnessMap]);

  useEffect(() => {
    return () => {
      assets.artGeo.dispose();
      assets.artMat.dispose();
      assets.coffeeTex.dispose();
      assets.coffeeGeo.dispose();
      assets.coffeeMat.dispose();
    };
  }, [assets]);

  useLayoutEffect(() => {
    assets.artMat.bumpScale = theme.paperBumpScale * 0.6;
    invalidate();
  }, [assets, theme.paperBumpScale, invalidate]);

  const applyWatermarkPose = useCallback(() => {
    const mesh = watermarkRef.current;
    if (!mesh) return;
    const s = poseAt(progress.get(), variantRef.current);
    const wm = watermarkToThree(s.watermark, s.preview.opacity);
    mesh.visible = wm.visible;
    mesh.outlineBlur = wm.outlineBlur;
    mesh.outlineOpacity = wm.outlineOpacity;
    setTroikaFillOpacity(mesh, wm.fillOpacity);
  }, [progress]);

  useLayoutEffect(() => {
    applyWatermarkPose();
  }, [applyWatermarkPose, variant]);

  useFrame(applyWatermarkPose);

  const onTextSync = useCallback(
    (troika: THREE.Mesh) => {
      prepareSdfText(troika);
      invalidate();
    },
    [invalidate],
  );

  const onWatermarkSync = useCallback(
    (troika: THREE.Mesh) => {
      prepareSdfText(troika);
      applyWatermarkPose();
      invalidate();
    },
    [applyWatermarkPose, invalidate],
  );

  return (
    <PaperCard3D box={CARD_BOXES.preview} pose={selectPreview} progress={progress} variant={variant}>
      <mesh
        geometry={assets.artGeo}
        material={assets.artMat}
        position={[0, PREVIEW_ART.centerY, PAPER_FRONT_Z]}
        renderOrder={0}
        receiveShadow
      />
      <mesh
        geometry={assets.coffeeGeo}
        material={assets.coffeeMat}
        position={[0, 0.32, PAPER_FRONT_Z + 0.002]}
        renderOrder={1}
      />
      <Text
        font={HERO_FONTS.medium}
        fontSize={0.18}
        color={PREVIEW_ART.ink}
        anchorX="center"
        anchorY="middle"
        position={[0, -0.11, PAPER_FRONT_Z + 0.002]}
        renderOrder={1}
        onSync={onTextSync}
      >
        Kopi Senja
      </Text>
      <Text
        font={HERO_FONTS.regular}
        fontSize={0.12}
        color={theme.cardMuted}
        anchorX="left"
        anchorY="bottom"
        position={[-1.32, -1.36, PAPER_FRONT_Z]}
        renderOrder={1}
        onSync={onTextSync}
      >
        logo-final.png
      </Text>
      <Text
        font={HERO_FONTS.regular}
        fontSize={0.12}
        color={theme.cardMuted}
        anchorX="right"
        anchorY="bottom"
        position={[1.32, -1.36, PAPER_FRONT_Z]}
        renderOrder={1}
        onSync={onTextSync}
      >
        Milestone 2
      </Text>
      <group userData={{ ownOpacity: true }}>
        <Text
          ref={watermarkRef}
          font={HERO_FONTS.medium}
          fontSize={0.3}
          letterSpacing={0.2}
          color={PREVIEW_ART.accent}
          anchorX="center"
          anchorY="middle"
          position={[0, PREVIEW_ART.centerY, PAPER_FRONT_Z + 0.005]}
          rotation={[0, 0, (24 * Math.PI) / 180]}
          renderOrder={2}
          outlineWidth={0}
          outlineColor={PREVIEW_ART.accent}
          outlineBlur={0.001}
          outlineOpacity={0}
          onSync={onWatermarkSync}
        >
          PREVIEW
        </Text>
      </group>
      <RevisionPin3D progress={progress} variant={variant} />
      <AiChip3D progress={progress} variant={variant} />
      <WaxSeal3D progress={progress} variant={variant} />
      <OpenPill3D progress={progress} variant={variant} />
    </PaperCard3D>
  );
}
