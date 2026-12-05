"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import {
  boxSizeToThree,
  elementToThree,
  poseAt,
  type CardBox,
  type ElementPose,
  type PoseVariant,
  type ScenePose,
} from "../pose";
import { useHeroTheme } from "./HeroThemeContext";
import {
  PAPER_FINISH,
  SHADOW_CAST_MIN_OPACITY,
  applyOpacityTree,
  createCurledPaperGeometry,
  createPaperGeometry,
  getPaperTextures,
} from "./paperMaterial";

function syncTransparency(mat: THREE.Material, opacity: number) {
  const transparent = opacity < 0.999;
  if (mat.transparent !== transparent) {
    mat.transparent = transparent;
    mat.needsUpdate = true;
  }
  mat.opacity = opacity;
}

/**
 * Kartu kertas 3D fisik bersama untuk seluruh kartu adegan.
 * Keputusan DoF: blur DoF per-kartu dihapus di three.js (tanpa postprocessing) karena kedalaman
 * sudah dibentuk oleh perspektif 3D, pemisahan bayangan di meja, dan peluruhan opacity dari poseAt.
 */
export default function PaperCard3D({
  box,
  pose,
  progress,
  variant,
  curl,
  finish = "matte",
  children,
}: {
  box: CardBox;
  /** Bila diisi, kartu jadi lembar bersudut tajam yang tepi bawahnya melengkung setinggi `curl`. */
  curl?: number;
  /** Rupa muka lembar; dibaca saat material dibuat. */
  finish?: keyof typeof PAPER_FINISH;
  pose: (s: ScenePose) => ElementPose;
  progress: MotionValue<number>;
  variant: PoseVariant;
  children?: ReactNode;
}) {
  const theme = useHeroTheme();
  const invalidate = useThree((s) => s.invalidate);
  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const contentRef = useRef<THREE.Group>(null);
  const variantRef = useRef(variant);
  variantRef.current = variant;
  const poseRef = useRef(pose);
  poseRef.current = pose;

  const [cardW, cardH] = boxSizeToThree(box);
  const geometry = useMemo(
    () => (curl ? createCurledPaperGeometry(cardW, cardH, curl) : createPaperGeometry(cardW, cardH)),
    [cardW, cardH, curl],
  );
  const { bumpMap, roughnessMap } = useMemo(() => getPaperTextures(), []);

  const surface = PAPER_FINISH[finish];

  const materials = useMemo(() => {
    const face = new THREE.MeshPhysicalMaterial({
      color: theme.paper,
      roughness: surface.roughness,
      roughnessMap: surface.fiber ? roughnessMap : null,
      bumpMap,
      bumpScale: theme.paperBumpScale * surface.bumpFactor,
      metalness: 0,
      sheen: theme.paperSheenIntensity,
      sheenRoughness: 0.48,
      sheenColor: theme.paperSheen,
      specularIntensity: 0.55,
      clearcoat: surface.clearcoat,
      clearcoatRoughness: surface.clearcoatRoughness,
    });
    const edge = new THREE.MeshStandardMaterial({
      color: theme.paperBorder,
      roughness: 0.94,
      metalness: 0,
      bumpMap,
      bumpScale: theme.paperBumpScale * 1.4,
    });
    return [face, edge] as const;
    // Material dibuat sekali lalu diperbarui lewat useLayoutEffect saat tema berubah.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bumpMap, roughnessMap]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  useEffect(() => {
    return () => {
      materials[0].dispose();
      materials[1].dispose();
    };
  }, [materials]);

  useLayoutEffect(() => {
    const [face, edge] = materials;
    face.color.set(theme.paper);
    face.bumpScale = theme.paperBumpScale * surface.bumpFactor;
    face.sheen = theme.paperSheenIntensity;
    face.sheenColor.set(theme.paperSheen);
    edge.color.set(theme.paperBorder);
    edge.bumpScale = theme.paperBumpScale * 1.4;
    invalidate();
  }, [materials, surface, theme, invalidate]);

  const applyPose = useCallback(() => {
    const group = groupRef.current;
    if (!group) return;
    const { position, rotation, scale, opacity } = elementToThree(
      poseRef.current(poseAt(progress.get(), variantRef.current)),
      box,
    );
    group.position.set(position[0], position[1], position[2]);
    group.rotation.set(rotation[0], rotation[1], rotation[2], "XYZ");
    group.scale.setScalar(scale);
    group.visible = opacity > 0.001;

    syncTransparency(materials[0], opacity);
    syncTransparency(materials[1], opacity);
    if (meshRef.current) {
      meshRef.current.castShadow = opacity > SHADOW_CAST_MIN_OPACITY;
    }

    const content = contentRef.current;
    if (content) {
      // Konten kartu (teks SDF, stempel) tetap transparent; kalikan opacityScale agar animasi anak tidak tertimpa.
      applyOpacityTree(content, opacity);
    }
  }, [box, materials, progress]);

  useLayoutEffect(() => {
    applyPose();
  }, [applyPose, variant]);

  useFrame(applyPose);

  return (
    <group ref={groupRef}>
      <mesh ref={meshRef} geometry={geometry} material={materials} castShadow receiveShadow />
      <group ref={contentRef}>{children}</group>
    </group>
  );
}
