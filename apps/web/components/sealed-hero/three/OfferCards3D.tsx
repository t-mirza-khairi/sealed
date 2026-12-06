"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { CARD_BOXES, boxSizeToThree, poseAt, type PoseVariant, type ScenePose } from "../pose";
import CardText from "./CardText";
import { ENVELOPE, createEnvelopeFlapGeometry, createEnvelopePocketGeometry, slipCenterY } from "./envelope";
import { useHeroTheme } from "./HeroThemeContext";
import PaperCard3D from "./PaperCard3D";
import {
  PAPER_BEVEL,
  PAPER_FRONT_Z,
  PAPER_THICKNESS,
  applyPaperFaceTheme,
  createPaperFaceMaterial,
  createPaperGeometry,
  getPaperTextures,
} from "./paperMaterial";
import { createRoundedRectRingGeometry } from "./stage2to3Geometry";
import { OFFERS_CONTENT } from "./stageCopy";

const OFFER_SELECTORS = [
  (s: ScenePose) => s.offers[0],
  (s: ScenePose) => s.offers[1],
  (s: ScenePose) => s.offers[2],
] as const;

const [ENVELOPE_W, ENVELOPE_H] = boxSizeToThree(CARD_BOXES.offers[0]);
const SHEET_W = ENVELOPE_W - PAPER_BEVEL * 2;
const BOTTOM = -ENVELOPE_H / 2 + PAPER_BEVEL;
const CORNER = 0.03;
const SLIP = ENVELOPE.slip;
const SLIP_TOP = SLIP.height / 2;
/** Lapisan dari belakang ke depan: tutup di badan, slip, lalu kantong dan lipatan bawah. */
const SLIP_Z = PAPER_FRONT_Z + 0.008;
const SLIP_FACE_Z = SLIP.thickness / 2 + 0.002;
const POCKET_Z = PAPER_FRONT_Z + 0.02;
const FLAP_Z = POCKET_Z + 0.002;
/**
 * Lapisan amplop digambar dari depan ke belakang, sebelum badannya (renderOrder 0) dan sesudah meja (-1):
 * saat memudar, apa pun di balik lapisan depan gagal uji kedalaman sehingga tidak tembus pandang, dan benda
 * transparan lain yang lebih dekat (mis. Kontrak) tetap digambar sesudahnya.
 */
const ORDER = { bottomFlap: -0.7, label: -0.6, pocket: -0.5, slip: -0.4, slipInk: -0.3, topFlap: -0.2 } as const;

/** Satu amplop berisi slip Penawaran; slip yang dipilih Klien naik keluar mengikuti `ringOpacity` pose. */
function OfferEnvelope({
  index,
  progress,
  variant,
}: {
  index: 0 | 1 | 2;
  progress: MotionValue<number>;
  variant: PoseVariant;
}) {
  const offer = OFFERS_CONTENT.offers[index];
  const theme = useHeroTheme();
  const invalidate = useThree((s) => s.invalidate);
  const slipRef = useRef<THREE.Group>(null);
  const slipMeshRef = useRef<THREE.Mesh>(null);
  const topFlapRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const variantRef = useRef(variant);
  variantRef.current = variant;

  const geoms = useMemo(
    () => ({
      topFlap: createEnvelopeFlapGeometry(SHEET_W, ENVELOPE.topFlap.height),
      slip: createPaperGeometry(SLIP.width, SLIP.height, CORNER).scale(1, 1, SLIP.thickness / PAPER_THICKNESS),
      ring: createRoundedRectRingGeometry(SLIP.width, SLIP.height, CORNER, 0.028),
      pocket: createEnvelopePocketGeometry(SHEET_W, ENVELOPE.pocket.height, ENVELOPE.pocket.notch),
      bottomFlap: createEnvelopeFlapGeometry(SHEET_W, ENVELOPE.bottomFlap.height),
    }),
    [],
  );

  // Material per amplop karena tiap amplop punya opacity sendiri; `transparent` sejak awal agar bisa memudar.
  const mats = useMemo(() => {
    const { bumpMap, roughnessMap } = getPaperTextures();
    const sheet = () =>
      new THREE.MeshStandardMaterial({
        roughness: 1,
        roughnessMap,
        bumpMap,
        metalness: 0,
        transparent: true,
        envMapIntensity: 0,
      });
    const inner = sheet();
    // Tutup hanya selembar bidang: tanpa ini ia tidak menjatuhkan bayangan.
    inner.shadowSide = THREE.DoubleSide;
    const slipFace = createPaperFaceMaterial();
    const slipEdge = sheet();
    slipFace.transparent = true;
    return {
      inner,
      slipFace,
      slipEdge,
      pocket: sheet(),
      bottomFlap: sheet(),
      ring: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }),
    };
  }, []);

  useEffect(() => {
    return () => {
      for (const g of Object.values(geoms)) g.dispose();
      for (const m of Object.values(mats)) m.dispose();
    };
  }, [geoms, mats]);

  useLayoutEffect(() => {
    mats.inner.color.set(theme.envelopeInner);
    applyPaperFaceTheme(mats.slipFace, theme, theme.paper);
    mats.slipEdge.color.set(theme.paperBorder);
    mats.pocket.color.set(theme.envelope);
    mats.bottomFlap.color.set(theme.envelopeFlap);
    mats.ring.color.set(theme.successBorder);
    for (const m of [mats.inner, mats.slipEdge, mats.pocket, mats.bottomFlap]) m.bumpScale = theme.paperBumpScale;
    invalidate();
  }, [mats, theme, invalidate]);

  const applySlip = useCallback(() => {
    const pose = poseAt(progress.get(), variantRef.current).offers[index];
    slipRef.current?.position.set(0, slipCenterY(pose.ringOpacity), SLIP_Z);
    // Tutup dan slip menjulur di luar badan amplop, jadi ikut menjatuhkan bayangan.
    for (const mesh of [slipMeshRef.current, topFlapRef.current]) {
      if (mesh) mesh.castShadow = pose.opacity > 0.35;
    }
    const ring = ringRef.current;
    if (ring) {
      ring.userData.opacityScale = pose.ringOpacity;
      ring.visible = pose.opacity * pose.ringOpacity > 0.001;
      mats.ring.opacity = pose.opacity * pose.ringOpacity;
    }
  }, [index, mats, progress]);

  useLayoutEffect(() => {
    applySlip();
  }, [applySlip, variant]);

  useFrame(applySlip);

  return (
    <PaperCard3D
      box={CARD_BOXES.offers[index]}
      cardId={index === 1 ? "offerPicked" : undefined}
      pose={OFFER_SELECTORS[index]}
      progress={progress}
      variant={variant}
      radius={CORNER}
      color={theme.envelopeInner}
    >
      <mesh
        ref={topFlapRef}
        geometry={geoms.topFlap}
        material={mats.inner}
        position={[0, ENVELOPE_H / 2 + ENVELOPE.topFlap.height / 2 - PAPER_BEVEL, 0]}
        renderOrder={ORDER.topFlap}
      />
      <group ref={slipRef}>
        <mesh
          ref={slipMeshRef}
          geometry={geoms.slip}
          material={[mats.slipFace, mats.slipEdge]}
          renderOrder={ORDER.slip}
        />
        <CardText fontSize={0.15} weight="medium" tone="ink" anchorX="center" position={[0, SLIP_TOP - SLIP.priceTop, SLIP_FACE_Z]} renderOrder={ORDER.slipInk}>
          {offer.priceLabel}
        </CardText>
        <CardText fontSize={SLIP.roundsSize} tone="muted" anchorX="center" position={[0, SLIP_TOP - SLIP.roundsTop, SLIP_FACE_Z]} renderOrder={ORDER.slipInk}>
          {offer.rounds}
        </CardText>
        {offer.picked && (
          <mesh ref={ringRef} geometry={geoms.ring} material={mats.ring} position={[0, 0, SLIP_FACE_Z]} renderOrder={ORDER.slipInk} />
        )}
      </group>
      <mesh
        geometry={geoms.pocket}
        material={mats.pocket}
        position={[0, BOTTOM + ENVELOPE.pocket.height / 2, POCKET_Z]}
        renderOrder={ORDER.pocket}
      />
      <mesh
        geometry={geoms.bottomFlap}
        material={mats.bottomFlap}
        position={[0, BOTTOM + ENVELOPE.bottomFlap.height / 2, FLAP_Z]}
        renderOrder={ORDER.bottomFlap}
      />
      <CardText fontSize={0.1} weight="medium" tone="ink" anchorX="center" position={[0, BOTTOM + 0.17, FLAP_Z + 0.002]} renderOrder={ORDER.label}>
        {OFFERS_CONTENT.label}
      </CardText>
    </PaperCard3D>
  );
}

export default function OfferCards3D({
  progress,
  variant,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
}) {
  return (
    <>
      {([0, 1, 2] as const).map((index) => (
        <OfferEnvelope key={index} index={index} progress={progress} variant={variant} />
      ))}
    </>
  );
}
