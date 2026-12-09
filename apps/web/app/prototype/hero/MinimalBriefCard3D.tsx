"use client";

// THROWAWAY PROTOTYPE — Kartu Brief bergaya modern-minimalis (folio matte bersih + klip silver tipis,
// aksen teal /login, tanpa papan gabus cokelat, peniti merah, atau sticky note kuning).

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { CARD_BOXES, boxSizeToThree, poseAt, type PoseVariant, type ScenePose } from "@/components/sealed-hero/pose";
import CardText from "@/components/sealed-hero/three/CardText";
import PaperCard3D from "@/components/sealed-hero/three/PaperCard3D";
import {
  PAPER_FRONT_Z,
  PAPER_THICKNESS,
  SHADOW_CAST_MIN_OPACITY,
  createRoundedRectShape,
} from "@/components/sealed-hero/three/paperMaterial";
import { syncSolidOpacity } from "@/components/sealed-hero/three/previewLayout";
import { BRIEF_CONTENT } from "@/components/sealed-hero/three/stageCopy";

const [CARD_W, CARD_H] = boxSizeToThree(CARD_BOXES.brief); // 2.10 x 1.68
const PAD = 0.14;
const LEFT_X = -CARD_W / 2 + PAD; // -0.91
const RIGHT_X = CARD_W / 2 - PAD; // +0.91
const INNER_W = CARD_W - PAD * 2; // 1.82
const Z_BG = PAPER_FRONT_Z + 0.0012;
const Z_TXT = PAPER_FRONT_Z + 0.0025;

const selectBrief = (s: ScenePose) => s.brief;

/** Alas folio matte tipis + klip logam silver minimalis di tepi atas kartu Brief. */
function MinimalFolioBacking({ progress, variant }: { progress: MotionValue<number>; variant: PoseVariant }) {
  const invalidate = useThree((s) => s.invalidate);
  const groupRef = useRef<THREE.Group>(null);
  const variantRef = useRef(variant);
  variantRef.current = variant;

  const assets = useMemo(() => {
    const folioW = CARD_W + 0.14;
    const folioH = CARD_H + 0.14;
    const folioT = 0.018;
    const folioGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(folioW, folioH, 0.085), {
      depth: folioT,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 2,
      curveSegments: 10,
    });
    // Duduk tepat di belakang kertas putih (-PAPER_THICKNESS / 2)
    folioGeo.translate(0, 0, -PAPER_THICKNESS / 2 - folioT - 0.005);

    const clipGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(0.54, 0.075, 0.032), {
      depth: 0.02,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
      curveSegments: 8,
    });
    clipGeo.translate(0, CARD_H / 2 + 0.018, PAPER_FRONT_Z - 0.002);

    const folioMat = new THREE.MeshStandardMaterial({
      color: "#e6ecee",
      roughness: 0.62,
      metalness: 0.06,
    });
    const clipMat = new THREE.MeshStandardMaterial({
      color: "#cfd6dc",
      roughness: 0.28,
      metalness: 0.45,
    });

    return { folioGeo, clipGeo, folioMat, clipMat };
  }, []);

  useEffect(() => {
    return () => {
      assets.folioGeo.dispose();
      assets.clipGeo.dispose();
      assets.folioMat.dispose();
      assets.clipMat.dispose();
    };
  }, [assets]);

  useLayoutEffect(() => {
    invalidate();
  }, [invalidate]);

  const applyOpacity = useCallback(() => {
    const g = groupRef.current;
    if (!g) return;
    const { opacity } = poseAt(progress.get(), variantRef.current).brief;
    syncSolidOpacity(assets.folioMat, opacity);
    syncSolidOpacity(assets.clipMat, opacity);
    for (const child of g.children) child.castShadow = opacity > SHADOW_CAST_MIN_OPACITY;
  }, [assets, progress]);

  useLayoutEffect(() => {
    applyOpacity();
  }, [applyOpacity, variant]);

  useFrame(applyOpacity);

  return (
    <group ref={groupRef} userData={{ ownOpacity: true }}>
      <mesh geometry={assets.folioGeo} material={assets.folioMat} receiveShadow />
      <mesh geometry={assets.clipGeo} material={assets.clipMat} receiveShadow />
    </group>
  );
}

export default function MinimalBriefCard3D({
  progress,
  variant,
  onReady,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
  onReady?: () => void;
}) {
  const syncedRef = useRef(new Set<string>());
  const reportedRef = useRef(false);

  const shapes = useMemo(() => {
    const flat = (color: string) => new THREE.MeshBasicMaterial({ color, toneMapped: false, depthWrite: false });
    return {
      // Header badge BRIEF (#dff3f0)
      tagGeo: new THREE.ShapeGeometry(createRoundedRectShape(0.3, 0.105, 0.052), 8),
      tagMat: flat("#dff3f0"),
      // Status pill kanan atas
      statusPillGeo: new THREE.ShapeGeometry(createRoundedRectShape(0.42, 0.1, 0.05), 8),
      statusPillMat: flat("#e7f5f2"),
      statusDotGeo: new THREE.CircleGeometry(0.02, 16),
      statusDotMat: flat("#158477"),
      // Garis pemisah tipis (#e5e5ea)
      ruleGeo: new THREE.PlaneGeometry(INNER_W, 0.005),
      ruleMat: flat("#e5e5ea"),
      // Kotak Anggaran minimalis (lebar 0.80 agar "Rp1.200.000" punya ruang lega)
      budgetBorderGeo: new THREE.ShapeGeometry(createRoundedRectShape(0.81, 0.54, 0.058), 8),
      budgetBorderMat: flat("#dce8e6"),
      budgetFillGeo: new THREE.ShapeGeometry(createRoundedRectShape(0.795, 0.525, 0.052), 8),
      budgetFillMat: flat("#f5f9f8"),
      // Indikator checklist lingkaran teal tipis
      checkOuterGeo: new THREE.CircleGeometry(0.036, 20),
      checkOuterMat: flat("#4ad0be"),
      checkInnerGeo: new THREE.CircleGeometry(0.024, 20),
      checkInnerMat: flat("#ffffff"),
      // Avatar monogram KS selaras badge ikon /login (#dff3f0)
      avatarGeo: new THREE.CircleGeometry(0.08, 32),
      avatarMat: flat("#dff3f0"),
    };
  }, []);

  useEffect(() => {
    return () => {
      for (const asset of Object.values(shapes)) asset.dispose();
    };
  }, [shapes]);

  const totalTexts = 13 + BRIEF_CONTENT.needs.length;
  const onLineSync = (key: string) => {
    syncedRef.current.add(key);
    if (!reportedRef.current && syncedRef.current.size >= totalTexts) {
      reportedRef.current = true;
      onReady?.();
    }
  };

  // Koordinat grid bersih di dalam 2.10 x 1.68 (y: +0.84 ke -0.84)
  const headerY = 0.62;
  const titleY = 0.44;
  const topRuleY = 0.27;
  const bodyTopY = 0.16;
  const budgetCenterX = RIGHT_X - 0.4; // +0.51 (lebar 0.80 → +0.11 s/d +0.91)
  const budgetCenterY = -0.12;
  const budgetLeftX = budgetCenterX - 0.33; // +0.18 (margin kiri 0.07)
  const bottomRuleY = -0.49;
  const footerY = -0.64;

  return (
    <PaperCard3D
      box={CARD_BOXES.brief}
      cardId="brief"
      pose={selectBrief}
      progress={progress}
      variant={variant}
      radius={0.055}
    >
      <MinimalFolioBacking progress={progress} variant={variant} />

      {/* Header: pill BRIEF + label Papan Brief + status Terbuka */}
      <mesh geometry={shapes.tagGeo} material={shapes.tagMat} position={[LEFT_X + 0.15, headerY, Z_BG]} renderOrder={1} />
      <CardText
        fontSize={0.055}
        weight="medium"
        letterSpacing={0.14}
        color="#11786c"
        anchorX="center"
        anchorY="middle"
        position={[LEFT_X + 0.15, headerY, Z_TXT]}
        renderOrder={2}
        onSync={() => onLineSync("tag")}
      >
        {BRIEF_CONTENT.tag}
      </CardText>
      <CardText
        fontSize={0.068}
        tone="muted"
        anchorX="left"
        anchorY="middle"
        position={[LEFT_X + 0.35, headerY, Z_TXT]}
        renderOrder={2}
        onSync={() => onLineSync("board")}
      >
        {BRIEF_CONTENT.board}
      </CardText>

      <mesh
        geometry={shapes.statusPillGeo}
        material={shapes.statusPillMat}
        position={[RIGHT_X - 0.21, headerY, Z_BG]}
        renderOrder={1}
      />
      <mesh
        geometry={shapes.statusDotGeo}
        material={shapes.statusDotMat}
        position={[RIGHT_X - 0.355, headerY, Z_BG + 0.0005]}
        renderOrder={1}
      />
      <CardText
        fontSize={0.056}
        weight="medium"
        color="#11786c"
        anchorX="left"
        anchorY="middle"
        position={[RIGHT_X - 0.315, headerY, Z_TXT]}
        renderOrder={2}
        onSync={() => onLineSync("status-pill")}
      >
        Terbuka
      </CardText>

      {/* Judul Brief */}
      <CardText
        fontSize={0.132}
        weight="medium"
        tone="ink"
        anchorX="left"
        anchorY="middle"
        maxWidth={INNER_W}
        position={[LEFT_X, titleY, Z_TXT]}
        renderOrder={2}
        onSync={() => onLineSync("title")}
      >
        {BRIEF_CONTENT.title}
      </CardText>

      <mesh geometry={shapes.ruleGeo} material={shapes.ruleMat} position={[0, topRuleY, Z_BG]} renderOrder={1} />

      {/* Kolom Kiri: Kebutuhan + Catatan Klien */}
      <CardText
        fontSize={0.052}
        weight="medium"
        letterSpacing={0.15}
        tone="muted"
        anchorX="left"
        anchorY="middle"
        position={[LEFT_X, bodyTopY, Z_TXT]}
        renderOrder={2}
        onSync={() => onLineSync("needs-heading")}
      >
        KEBUTUHAN
      </CardText>

      {BRIEF_CONTENT.needs.map((need, i) => {
        const y = 0.03 - i * 0.145;
        return (
          <group key={need}>
            <mesh geometry={shapes.checkOuterGeo} material={shapes.checkOuterMat} position={[LEFT_X + 0.038, y, Z_BG]} renderOrder={1} />
            <mesh geometry={shapes.checkInnerGeo} material={shapes.checkInnerMat} position={[LEFT_X + 0.038, y, Z_BG + 0.0005]} renderOrder={1} />
            <CardText
              fontSize={0.075}
              tone="ink"
              anchorX="left"
              anchorY="middle"
              maxWidth={0.88}
              position={[LEFT_X + 0.11, y, Z_TXT]}
              renderOrder={2}
              onSync={() => onLineSync(`need-${i}`)}
            >
              {need}
            </CardText>
          </group>
        );
      })}

      <CardText
        fontSize={0.052}
        color="#11786c"
        anchorX="left"
        anchorY="middle"
        maxWidth={1.02}
        position={[LEFT_X, -0.38, Z_TXT]}
        renderOrder={2}
        onSync={() => onLineSync("note")}
      >
        {`Catatan: ${BRIEF_CONTENT.note}`}
      </CardText>

      {/* Kolom Kanan: Kartu Anggaran dengan ruang aman agar angka Rp tidak meluber */}
      <mesh
        geometry={shapes.budgetBorderGeo}
        material={shapes.budgetBorderMat}
        position={[budgetCenterX, budgetCenterY, Z_BG]}
        renderOrder={1}
      />
      <mesh
        geometry={shapes.budgetFillGeo}
        material={shapes.budgetFillMat}
        position={[budgetCenterX, budgetCenterY, Z_BG + 0.0005]}
        renderOrder={1}
      />
      <CardText
        fontSize={0.052}
        weight="medium"
        letterSpacing={0.14}
        tone="muted"
        anchorX="left"
        anchorY="middle"
        position={[budgetLeftX, 0.055, Z_TXT]}
        renderOrder={2}
        onSync={() => onLineSync("budget-heading")}
      >
        {BRIEF_CONTENT.budgetHeading.toUpperCase()}
      </CardText>
      <CardText
        fontSize={0.095}
        weight="medium"
        tone="ink"
        anchorX="left"
        anchorY="middle"
        position={[budgetLeftX, -0.095, Z_TXT]}
        renderOrder={2}
        onSync={() => onLineSync("budget-amount")}
      >
        {`Rp${BRIEF_CONTENT.budget.toLocaleString("id-ID")}`}
      </CardText>
      <CardText
        fontSize={0.064}
        tone="muted"
        anchorX="left"
        anchorY="middle"
        position={[budgetLeftX, -0.255, Z_TXT]}
        renderOrder={2}
        onSync={() => onLineSync("deadline")}
      >
        {BRIEF_CONTENT.deadline}
      </CardText>

      {/* Footer: Monogram Klien + Status penawaran */}
      <mesh geometry={shapes.ruleGeo} material={shapes.ruleMat} position={[0, bottomRuleY, Z_BG]} renderOrder={1} />
      <mesh geometry={shapes.avatarGeo} material={shapes.avatarMat} position={[LEFT_X + 0.08, footerY, Z_BG]} renderOrder={1} />
      <CardText
        fontSize={0.06}
        weight="medium"
        color="#11786c"
        anchorX="center"
        anchorY="middle"
        position={[LEFT_X + 0.08, footerY, Z_TXT]}
        renderOrder={2}
        onSync={() => onLineSync("initials")}
      >
        {BRIEF_CONTENT.clientInitials}
      </CardText>
      <CardText
        fontSize={0.078}
        weight="medium"
        tone="ink"
        anchorX="left"
        anchorY="middle"
        position={[LEFT_X + 0.2, footerY + 0.04, Z_TXT]}
        renderOrder={2}
        onSync={() => onLineSync("client-name")}
      >
        {BRIEF_CONTENT.clientName}
      </CardText>
      <CardText
        fontSize={0.06}
        tone="muted"
        anchorX="left"
        anchorY="middle"
        position={[LEFT_X + 0.2, footerY - 0.055, Z_TXT]}
        renderOrder={2}
        onSync={() => onLineSync("client-city")}
      >
        Semarang
      </CardText>
      <CardText
        fontSize={0.064}
        weight="medium"
        color="#158477"
        anchorX="right"
        anchorY="middle"
        position={[RIGHT_X, footerY, Z_TXT]}
        renderOrder={2}
        onSync={() => onLineSync("footer-status")}
      >
        {BRIEF_CONTENT.status}
      </CardText>
    </PaperCard3D>
  );
}
