"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { BRIEF_BOARD_BOX, CARD_BOXES, boxSizeToThree, poseAt, type PoseVariant, type ScenePose } from "../pose";
import {
  createBoardFrameGeometry,
  createCorkBoardGeometry,
  createPushPinGeometry,
  generateCorkTextureData,
} from "./briefGeometry";
import CardText from "./CardText";
import { useHeroTheme } from "./HeroThemeContext";
import PaperCard3D from "./PaperCard3D";
import { PAPER_FRONT_Z, SHADOW_CAST_MIN_OPACITY, paperCurlZ } from "./paperMaterial";
import { syncSolidOpacity } from "./previewLayout";
import { BRIEF_CONTENT } from "./stageCopy";

const [CARD_W, CARD_H] = boxSizeToThree(CARD_BOXES.brief);
const [BOARD_W, BOARD_H] = boxSizeToThree(BRIEF_BOARD_BOX);
const FRAME_RAIL = 0.07;
const CURL = 0.035;
const PAD = 0.15;
const TEXT_X = -CARD_W / 2 + PAD;
/** Teks mulai di bawah peniti. */
const TEXT_TOP = CARD_H / 2 - 0.24;
const TEXT_W = CARD_W - PAD * 2;
const PIN_POS: readonly [number, number, number] = [0, CARD_H / 2 - 0.11, PAPER_FRONT_Z];
/** Peniti ditancapkan sedikit miring agar batangnya terlihat dan bayangannya jatuh di memo. */
const PIN_TILT: readonly [number, number, number] = [-0.35, 0.2, 0];

type MemoLine = { text: string; dy: number; fontSize: number; tone: "ink" | "muted"; medium?: boolean };

const LINES: readonly MemoLine[] = [
  { text: BRIEF_CONTENT.eyebrow, dy: 0, fontSize: 0.09, tone: "muted" },
  { text: BRIEF_CONTENT.title, dy: 0.16, fontSize: 0.14, tone: "ink", medium: true },
  { text: BRIEF_CONTENT.needsHeading, dy: 0.45, fontSize: 0.095, tone: "ink", medium: true },
  ...BRIEF_CONTENT.needs.map((need, i): MemoLine => ({ text: `• ${need}`, dy: 0.6 + i * 0.13, fontSize: 0.095, tone: "muted" })),
  { text: BRIEF_CONTENT.budgetLabel, dy: 1.06, fontSize: 0.095, tone: "ink" },
  { text: BRIEF_CONTENT.client, dy: 1.2, fontSize: 0.095, tone: "muted" },
];
const RULE_DY = 0.38;

/** z teks baris di `y`, diambil di sudut kanan bawahnya yang paling terangkat oleh lengkung lembar. */
const lineZ = (y: number, fontSize: number) =>
  PAPER_FRONT_Z + paperCurlZ(TEXT_X + TEXT_W, y - fontSize * 1.3, CARD_W, CARD_H, CURL);

const selectBrief = (s: ScenePose) => s.brief;

/** Papan gabus berbingkai dan peniti. Opacity-nya diatur sendiri agar tetap solid saat penuh dan bayangannya ikut memudar. */
function CorkBoard({ progress, variant }: { progress: MotionValue<number>; variant: PoseVariant }) {
  const theme = useHeroTheme();
  const invalidate = useThree((s) => s.invalidate);
  const groupRef = useRef<THREE.Group>(null);
  const variantRef = useRef(variant);
  variantRef.current = variant;

  const assets = useMemo(() => {
    const size = 256;
    const corkTex = new THREE.DataTexture(generateCorkTextureData(size), size, size, THREE.RGBAFormat);
    corkTex.colorSpace = THREE.SRGBColorSpace;
    corkTex.wrapS = corkTex.wrapT = THREE.RepeatWrapping;
    corkTex.repeat.set(1.5, 1.25);
    corkTex.magFilter = THREE.LinearFilter;
    corkTex.minFilter = THREE.LinearMipmapLinearFilter;
    corkTex.generateMipmaps = true;
    corkTex.needsUpdate = true;
    return {
      corkTex,
      corkGeo: createCorkBoardGeometry(BOARD_W - FRAME_RAIL, BOARD_H - FRAME_RAIL),
      frameGeo: createBoardFrameGeometry(BOARD_W, BOARD_H, FRAME_RAIL),
      pinGeo: createPushPinGeometry(0.085, 0.17),
      corkMat: new THREE.MeshStandardMaterial({
        map: corkTex,
        bumpMap: corkTex,
        bumpScale: 0.6,
        roughness: 0.96,
        envMapIntensity: 0,
      }),
      woodMat: new THREE.MeshStandardMaterial({ roughness: 0.62, envMapIntensity: 0 }),
      pinMat: new THREE.MeshPhysicalMaterial({ roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.1 }),
    };
  }, []);

  useEffect(() => {
    return () => {
      for (const asset of Object.values(assets)) asset.dispose();
    };
  }, [assets]);

  useLayoutEffect(() => {
    assets.corkMat.color.set(theme.cork);
    assets.woodMat.color.set(theme.boardWood);
    assets.pinMat.color.set(theme.pinHead);
    invalidate();
  }, [assets, theme, invalidate]);

  const applyOpacity = useCallback(() => {
    const group = groupRef.current;
    if (!group) return;
    const { opacity } = poseAt(progress.get(), variantRef.current).brief;
    for (const mat of [assets.corkMat, assets.woodMat, assets.pinMat]) syncSolidOpacity(mat, opacity);
    for (const child of group.children) child.castShadow = opacity > SHADOW_CAST_MIN_OPACITY;
  }, [assets, progress]);

  useLayoutEffect(() => {
    applyOpacity();
  }, [applyOpacity, variant]);

  useFrame(applyOpacity);

  return (
    <group ref={groupRef} userData={{ ownOpacity: true }}>
      <mesh geometry={assets.corkGeo} material={assets.corkMat} receiveShadow />
      <mesh geometry={assets.frameGeo} material={assets.woodMat} receiveShadow />
      <mesh geometry={assets.pinGeo} material={assets.pinMat} position={PIN_POS} rotation={PIN_TILT} />
    </group>
  );
}

export default function BriefCard3D({
  progress,
  variant,
  onReady,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
  onReady?: () => void;
}) {
  const theme = useHeroTheme();
  const syncedRef = useRef(new Set<string>());
  const reportedRef = useRef(false);

  const ruleGeom = useMemo(() => new THREE.PlaneGeometry(TEXT_W, 0.006), []);
  const ruleMat = useMemo(() => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }), []);
  useEffect(() => {
    return () => {
      ruleGeom.dispose();
      ruleMat.dispose();
    };
  }, [ruleGeom, ruleMat]);
  useLayoutEffect(() => {
    ruleMat.color.set(theme.cardMuted);
  }, [ruleMat, theme]);

  return (
    <PaperCard3D box={CARD_BOXES.brief} pose={selectBrief} progress={progress} variant={variant} curl={CURL}>
      <CorkBoard progress={progress} variant={variant} />
      <mesh geometry={ruleGeom} material={ruleMat} position={[0, TEXT_TOP - RULE_DY, PAPER_FRONT_Z]} renderOrder={1} />
      {LINES.map(({ text, dy, fontSize, tone, medium }) => (
        <CardText
          key={text}
          fontSize={fontSize}
          tone={tone}
          weight={medium ? "medium" : "regular"}
          maxWidth={TEXT_W}
          position={[TEXT_X, TEXT_TOP - dy, lineZ(TEXT_TOP - dy, fontSize)]}
          onSync={() => {
            syncedRef.current.add(text);
            if (!reportedRef.current && syncedRef.current.size >= LINES.length) {
              reportedRef.current = true;
              onReady?.();
            }
          }}
        >
          {text}
        </CardText>
      ))}
    </PaperCard3D>
  );
}
