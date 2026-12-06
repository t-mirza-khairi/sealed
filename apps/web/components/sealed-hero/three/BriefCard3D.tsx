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
import { PAPER_FRONT_Z, SHADOW_CAST_MIN_OPACITY, createRoundedRectShape, paperCurlZ } from "./paperMaterial";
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

type MemoLine = {
  text: string;
  x: number;
  dy: number;
  fontSize: number;
  tone: "ink" | "muted";
  medium?: boolean;
  letterSpacing?: number;
  anchorX?: "left" | "right";
};

const COL2_X = 0.22;
const BUDGET_W = CARD_W / 2 - PAD - COL2_X;
const NEED_X = TEXT_X + 0.13;
const CLIENT_DY = 1.22;

/** Memo Brief: judul, dua kolom (butir kebutuhan | kotak anggaran), lalu baris Klien dan status. */
const LINES: readonly MemoLine[] = [
  { text: BRIEF_CONTENT.board, x: TEXT_X + 0.34, dy: 0.005, fontSize: 0.075, tone: "muted" },
  { text: BRIEF_CONTENT.title, x: TEXT_X, dy: 0.13, fontSize: 0.145, tone: "ink", medium: true },
  { text: "KEBUTUHAN", x: TEXT_X, dy: 0.46, fontSize: 0.062, tone: "muted", medium: true, letterSpacing: 0.18 },
  ...BRIEF_CONTENT.needs.map((need, i): MemoLine => ({ text: need, x: NEED_X, dy: 0.58 + i * 0.15, fontSize: 0.09, tone: "ink" })),
  { text: BRIEF_CONTENT.budgetHeading.toUpperCase(), x: COL2_X + 0.08, dy: 0.53, fontSize: 0.062, tone: "muted", medium: true, letterSpacing: 0.18 },
  { text: `Rp${BRIEF_CONTENT.budget.toLocaleString("id-ID")}`, x: COL2_X + 0.08, dy: 0.65, fontSize: 0.11, tone: "ink", medium: true },
  { text: BRIEF_CONTENT.deadline, x: COL2_X + 0.08, dy: 0.84, fontSize: 0.075, tone: "muted" },
  { text: BRIEF_CONTENT.clientName, x: TEXT_X + 0.22, dy: CLIENT_DY - 0.02, fontSize: 0.085, tone: "ink", medium: true },
  { text: BRIEF_CONTENT.clientMeta, x: TEXT_X + 0.22, dy: CLIENT_DY + 0.09, fontSize: 0.07, tone: "muted" },
  { text: BRIEF_CONTENT.status, x: CARD_W / 2 - PAD, dy: CLIENT_DY + 0.035, fontSize: 0.07, tone: "muted", anchorX: "right" },
];
const RULE_DY = 0.38;
const TAG = { w: 0.3, h: 0.1, color: "#993C1D" } as const;
const BUDGET_BOX = { top: 0.46, bottom: 0.98, fill: "#F6F0E6" } as const;
const NOTE = { w: 0.5, h: 0.42, x: CARD_W / 2 - 0.25, y: CARD_H / 2 - 0.17, tilt: -0.07, color: "#FFE27A", ink: "#4A3B0B" } as const;
const STATUS_DOT = "#3B8F2A";
/** Teks dan bentuk kecil sedikit di atas muka memo agar tidak tenggelam di lengkungnya. */
const faceZ = (x: number, y: number) => PAPER_FRONT_Z + paperCurlZ(x, y, CARD_W, CARD_H, CURL) + 0.001;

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

  const shapes = useMemo(() => {
    // Bentuk datar di muka memo tidak menulis depth, supaya teks (renderOrder lebih tinggi) selalu tergambar di atasnya.
    const flat = (color: string) => new THREE.MeshBasicMaterial({ color, toneMapped: false, depthWrite: false });
    return {
      ruleGeom: new THREE.PlaneGeometry(TEXT_W, 0.006),
      ruleMat: new THREE.MeshBasicMaterial({ toneMapped: false }),
      tagGeo: new THREE.ShapeGeometry(createRoundedRectShape(TAG.w, TAG.h, TAG.h / 2), 6),
      tagMat: flat(TAG.color),
      boxGeo: new THREE.ShapeGeometry(
        createRoundedRectShape(BUDGET_W, BUDGET_BOX.bottom - BUDGET_BOX.top, 0.06),
        6,
      ),
      boxMat: flat(BUDGET_BOX.fill),
      checkOuterGeo: new THREE.ShapeGeometry(createRoundedRectShape(0.075, 0.075, 0.016), 4),
      checkInnerGeo: new THREE.ShapeGeometry(createRoundedRectShape(0.055, 0.055, 0.01), 4),
      checkOuterMat: new THREE.MeshBasicMaterial({ toneMapped: false, depthWrite: false }),
      checkInnerMat: new THREE.MeshBasicMaterial({ toneMapped: false, depthWrite: false }),
      avatarGeo: new THREE.CircleGeometry(0.085, 32),
      avatarMat: flat(TAG.color),
      dotGeo: new THREE.CircleGeometry(0.022, 16),
      dotMat: flat(STATUS_DOT),
      noteGeo: new THREE.PlaneGeometry(NOTE.w, NOTE.h),
      noteMat: new THREE.MeshStandardMaterial({ color: NOTE.color, roughness: 0.9 }),
    };
  }, []);
  useEffect(() => {
    return () => {
      for (const asset of Object.values(shapes)) asset.dispose();
    };
  }, [shapes]);
  useLayoutEffect(() => {
    shapes.ruleMat.color.set(theme.cardMuted);
    shapes.checkOuterMat.color.set(theme.cardMuted);
    shapes.checkInnerMat.color.set(theme.paper);
  }, [shapes, theme]);

  const textCount = LINES.length + 4;
  const onLineSync = (key: string) => {
    syncedRef.current.add(key);
    if (!reportedRef.current && syncedRef.current.size >= textCount) {
      reportedRef.current = true;
      onReady?.();
    }
  };

  const tagY = TEXT_TOP - TAG.h / 2 + 0.005;
  const budgetX = COL2_X + BUDGET_W / 2;
  const budgetY = TEXT_TOP - (BUDGET_BOX.top + BUDGET_BOX.bottom) / 2;
  const clientY = TEXT_TOP - CLIENT_DY;
  const statusTextW = 0.93;

  return (
    <PaperCard3D box={CARD_BOXES.brief} cardId="brief" pose={selectBrief} progress={progress} variant={variant} curl={CURL}>
      <CorkBoard progress={progress} variant={variant} />
      <mesh geometry={shapes.ruleGeom} material={shapes.ruleMat} position={[0, TEXT_TOP - RULE_DY, PAPER_FRONT_Z]} renderOrder={1} />
      <mesh geometry={shapes.tagGeo} material={shapes.tagMat} position={[TEXT_X + TAG.w / 2, tagY, faceZ(TEXT_X, tagY)]} renderOrder={1} />
      <CardText
        fontSize={0.06}
        weight="medium"
        letterSpacing={0.2}
        color="#ffffff"
        anchorX="center"
        anchorY="middle"
        position={[TEXT_X + TAG.w / 2, tagY, faceZ(TEXT_X, tagY) + 0.001]}
        renderOrder={2}
        onSync={() => onLineSync("tag")}
      >
        {BRIEF_CONTENT.tag}
      </CardText>
      <mesh geometry={shapes.boxGeo} material={shapes.boxMat} position={[budgetX, budgetY, faceZ(CARD_W / 2, budgetY)]} renderOrder={1} />
      {BRIEF_CONTENT.needs.map((need, i) => {
        const y = TEXT_TOP - 0.58 - i * 0.15 - 0.045;
        const z = faceZ(TEXT_X, y);
        return (
          <group key={need} position={[TEXT_X + 0.0375, y, z]}>
            <mesh geometry={shapes.checkOuterGeo} material={shapes.checkOuterMat} renderOrder={1} />
            <mesh geometry={shapes.checkInnerGeo} material={shapes.checkInnerMat} position={[0, 0, 0.0005]} renderOrder={2} />
          </group>
        );
      })}
      <mesh geometry={shapes.avatarGeo} material={shapes.avatarMat} position={[TEXT_X + 0.085, clientY - 0.04, faceZ(TEXT_X, clientY - 0.14)]} renderOrder={1} />
      <CardText
        fontSize={0.065}
        weight="medium"
        color="#ffffff"
        anchorX="center"
        anchorY="middle"
        position={[TEXT_X + 0.085, clientY - 0.04, faceZ(TEXT_X, clientY - 0.14) + 0.001]}
        renderOrder={2}
        onSync={() => onLineSync("initials")}
      >
        {BRIEF_CONTENT.clientInitials}
      </CardText>
      <mesh
        geometry={shapes.dotGeo}
        material={shapes.dotMat}
        position={[CARD_W / 2 - PAD - statusTextW - 0.05, clientY - 0.072, faceZ(CARD_W / 2, clientY - 0.14)]}
        renderOrder={1}
      />
      {LINES.map(({ text, x, dy, fontSize, tone, medium, letterSpacing, anchorX }) => (
        <CardText
          key={text}
          fontSize={fontSize}
          tone={tone}
          weight={medium ? "medium" : "regular"}
          letterSpacing={letterSpacing}
          anchorX={anchorX ?? "left"}
          maxWidth={TEXT_W}
          position={[x, TEXT_TOP - dy, lineZ(TEXT_TOP - dy, fontSize)]}
          renderOrder={2}
          onSync={() => onLineSync(text)}
        >
          {text}
        </CardText>
      ))}
      {/* Catatan tempel dari Klien: petunjuk rasa yang nanti terlihat di logo jadinya. */}
      <group position={[NOTE.x, NOTE.y, PAPER_FRONT_Z + 0.012]} rotation={[0, 0, NOTE.tilt]}>
        <mesh geometry={shapes.noteGeo} material={shapes.noteMat} castShadow />
        <CardText
          fontSize={0.04}
          weight="medium"
          letterSpacing={0.12}
          color={NOTE.ink}
          position={[-NOTE.w / 2 + 0.05, NOTE.h / 2 - 0.06, 0.002]}
          onSync={() => onLineSync("note-label")}
        >
          CATATAN KLIEN
        </CardText>
        <CardText
          fontSize={0.064}
          color={NOTE.ink}
          maxWidth={NOTE.w - 0.1}
          lineHeight={1.25}
          position={[-NOTE.w / 2 + 0.05, NOTE.h / 2 - 0.13, 0.002]}
          onSync={() => onLineSync("note")}
        >
          {BRIEF_CONTENT.note}
        </CardText>
      </group>
    </PaperCard3D>
  );
}
