"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import {
  boxSizeToThree,
  elementToThree,
  poseAt,
  type ActiveCard,
  type CardBox,
  type ElementPose,
  type PoseVariant,
  type ScenePose,
} from "../pose";
import { useHeroMotion } from "./HeroMotionContext";
import { useHeroTheme } from "./HeroThemeContext";
import {
  PAPER_FINISH,
  SHADOW_CAST_MIN_OPACITY,
  applyOpacityTree,
  applyPaperFaceTheme,
  createCurledPaperGeometry,
  createPaperFaceMaterial,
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

/**
 * Kartu kertas 3D fisik bersama untuk seluruh kartu adegan.
 * Keputusan DoF: blur DoF per-kartu dihapus di three.js (tanpa postprocessing) karena kedalaman
 * sudah dibentuk oleh perspektif 3D, pemisahan bayangan di meja, dan peluruhan opacity dari poseAt.
 */
export default function PaperCard3D({
  box,
  cardId,
  pose,
  progress,
  variant,
  curl,
  finish = "matte",
  radius,
  color,
  createBody,
  children,
}: {
  box: CardBox;
  cardId?: ActiveCard;
  /** Bila diisi, kartu jadi lembar bersudut tajam yang tepi bawahnya melengkung setinggi `curl`. */
  curl?: number;
  /** Rupa muka lembar; dibaca saat material dibuat. "thermal" = struk bertepi atas dan bawah bergerigi. */
  finish?: keyof typeof PAPER_FINISH;
  radius?: number;
  /** Warna muka dan tepi bila bendanya bukan kertas putih (mis. amplop). */
  color?: string;
  /** Geometri badan bila bukan lembar persegi (mis. panel map bertab), mengalahkan `curl`, `radius`, dan `finish`; harus fungsi tingkat modul. */
  createBody?: (width: number, height: number) => THREE.BufferGeometry;
  pose: (s: ScenePose) => ElementPose;
  progress: MotionValue<number>;
  variant: PoseVariant;
  children?: ReactNode;
}) {
  const theme = useHeroTheme();
  const motionRef = useHeroMotion();
  const thermal = finish === "thermal";
  const face = color ?? (thermal ? theme.thermalPaper : theme.paper);
  const edge = color ?? (thermal ? theme.thermalEdge : theme.paperBorder);
  const invalidate = useThree((s) => s.invalidate);
  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const contentRef = useRef<THREE.Group>(null);
  const variantRef = useRef(variant);
  variantRef.current = variant;
  const poseRef = useRef(pose);
  poseRef.current = pose;

  const [cardW, cardH] = boxSizeToThree(box);
  const geometry = useMemo(() => {
    if (createBody) return createBody(cardW, cardH);
    return thermal || curl
      ? createCurledPaperGeometry(cardW, cardH, curl ?? 0, thermal ? TORN_EDGE : undefined)
      : createPaperGeometry(cardW, cardH, radius);
  }, [cardW, cardH, curl, radius, thermal, createBody]);
  const { bumpMap } = useMemo(() => (thermal ? getThermalTextures() : getPaperTextures()), [thermal]);

  const materials = useMemo(() => {
    const faceMat = createPaperFaceMaterial(finish);
    const edgeMat = new THREE.MeshStandardMaterial({ roughness: 0.94, metalness: 0, bumpMap, envMapIntensity: 0 });
    return [faceMat, edgeMat] as const;
    // Material dibuat sekali; warna tema diisi useLayoutEffect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bumpMap]);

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
    const [faceMat, edgeMat] = materials;
    applyPaperFaceTheme(faceMat, theme, face, finish);
    edgeMat.color.set(edge);
    edgeMat.bumpScale = theme.paperBumpScale * (thermal ? PAPER_FINISH.thermal.bumpFactor : 1) * 1.4;
    invalidate();
  }, [materials, finish, thermal, theme, face, edge, invalidate]);

  const applyPose = useCallback(() => {
    const group = groupRef.current;
    if (!group) return;
    const basePose = poseRef.current(poseAt(progress.get(), variantRef.current));
    const breathY = cardId && motionRef?.current.activeCard === cardId ? motionRef.current.offset.activeCardY : 0;
    const elPose = breathY ? { ...basePose, y: basePose.y + breathY } : basePose;
    const { position, rotation, scale, opacity } = elementToThree(elPose, box);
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
  }, [box, cardId, materials, motionRef, progress]);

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
