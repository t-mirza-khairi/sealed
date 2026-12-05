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
import { createPaperGeometry, getPaperTextures } from "./paperMaterial";

function syncTransparency(mat: THREE.Material, opacity: number) {
  const transparent = opacity < 0.999;
  if (mat.transparent !== transparent) {
    mat.transparent = transparent;
    mat.needsUpdate = true;
  }
  mat.opacity = opacity;
}

function syncContentOpacity(obj: THREE.Object3D, opacity: number) {
  if (obj.userData.ownOpacity) return;
  if (obj instanceof THREE.Mesh && obj.material) {
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      // Konten kartu (teks SDF, ilustrasi) tetap transparent agar tepi SDF selalu halus.
      mat.transparent = true;
      mat.opacity = opacity;
    }
  }
  for (const child of obj.children) {
    syncContentOpacity(child, opacity);
  }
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
  children,
}: {
  box: CardBox;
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
  const geometry = useMemo(() => createPaperGeometry(cardW, cardH), [cardW, cardH]);
  const { bumpMap, roughnessMap } = useMemo(() => getPaperTextures(), []);

  const materials = useMemo(() => {
    const face = new THREE.MeshPhysicalMaterial({
      color: theme.paper,
      roughness: 1,
      roughnessMap,
      bumpMap,
      bumpScale: theme.paperBumpScale,
      metalness: 0,
      sheen: theme.paperSheenIntensity,
      sheenRoughness: 0.48,
      sheenColor: theme.paperSheen,
      specularIntensity: 0.55,
      clearcoat: 0.06,
      clearcoatRoughness: 0.5,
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
    face.bumpScale = theme.paperBumpScale;
    face.sheen = theme.paperSheenIntensity;
    face.sheenColor.set(theme.paperSheen);
    edge.color.set(theme.paperBorder);
    edge.bumpScale = theme.paperBumpScale * 1.4;
    invalidate();
  }, [materials, theme, invalidate]);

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
      meshRef.current.castShadow = opacity > 0.35;
    }

    const content = contentRef.current;
    if (content) {
      syncContentOpacity(content, opacity);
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
