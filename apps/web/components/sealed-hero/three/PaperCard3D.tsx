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
import type { HeroTheme } from "./theme";
import {
  applyOpacityTree,
  createCurledPaperGeometry,
  createPaperGeometry,
  getPaperTextures,
  getThermalTextures,
} from "./paperMaterial";

function syncTransparency(mat: THREE.Material, opacity: number) {
  const transparent = opacity < 0.999;
  if (mat.transparent !== transparent) {
    mat.transparent = transparent;
    mat.needsUpdate = true;
  }
  mat.opacity = opacity;
}

const TORN_EDGE = { teeth: 14, depth: 0.05 } as const;

/** Tampilan permukaan per jenis kertas; thermal lebih licin, putih kebiruan, dan seratnya lebih halus. */
function stockLook(theme: HeroTheme, thermal: boolean) {
  return {
    face: thermal ? theme.thermalPaper : theme.paper,
    edge: thermal ? theme.thermalEdge : theme.paperBorder,
    bump: theme.paperBumpScale * (thermal ? 0.5 : 1),
    sheen: theme.paperSheenIntensity * (thermal ? 0.4 : 1),
    clearcoat: thermal ? 0.2 : 0.06,
    clearcoatRoughness: thermal ? 0.34 : 0.5,
  };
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
  stock = "paper",
  children,
}: {
  box: CardBox;
  /** Bila diisi, kartu jadi lembar bersudut tajam yang tepi bawahnya melengkung setinggi `curl`. */
  curl?: number;
  /** "thermal" = struk: kertas thermal dengan tepi atas dan bawah bergerigi. */
  stock?: "paper" | "thermal";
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
  const thermal = stock === "thermal";
  const geometry = useMemo(
    () =>
      thermal || curl
        ? createCurledPaperGeometry(cardW, cardH, curl ?? 0, thermal ? TORN_EDGE : undefined)
        : createPaperGeometry(cardW, cardH),
    [cardW, cardH, curl, thermal],
  );
  const { bumpMap, roughnessMap } = useMemo(() => (thermal ? getThermalTextures() : getPaperTextures()), [thermal]);

  const materials = useMemo(() => {
    const look = stockLook(theme, thermal);
    const face = new THREE.MeshPhysicalMaterial({
      color: look.face,
      roughness: 1,
      roughnessMap,
      bumpMap,
      bumpScale: look.bump,
      metalness: 0,
      sheen: look.sheen,
      sheenRoughness: 0.48,
      sheenColor: theme.paperSheen,
      specularIntensity: 0.55,
      clearcoat: look.clearcoat,
      clearcoatRoughness: look.clearcoatRoughness,
    });
    const edge = new THREE.MeshStandardMaterial({
      color: look.edge,
      roughness: 0.94,
      metalness: 0,
      bumpMap,
      bumpScale: look.bump * 1.4,
    });
    return [face, edge] as const;
    // Material dibuat sekali lalu diperbarui lewat useLayoutEffect saat tema berubah.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bumpMap, roughnessMap, thermal]);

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
    const look = stockLook(theme, thermal);
    face.color.set(look.face);
    face.bumpScale = look.bump;
    face.sheen = look.sheen;
    face.sheenColor.set(theme.paperSheen);
    edge.color.set(look.edge);
    edge.bumpScale = look.bump * 1.4;
    invalidate();
  }, [materials, theme, thermal, invalidate]);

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
