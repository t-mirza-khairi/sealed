"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { CARD_BOXES, boxSizeToThree, poseAt, type PoseVariant, type ScenePose } from "../pose";
import CardText from "./CardText";
import { useHeroTheme } from "./HeroThemeContext";
import PaperCard3D from "./PaperCard3D";
import { PAPER_CORNER_RADIUS, PAPER_FRONT_Z } from "./paperMaterial";
import { createRoundedRectRingGeometry } from "./stage2to3Geometry";

const OFFERS = [
  { price: "Rp1.400.000", rounds: "2 Putaran", picked: false },
  { price: "Rp1.200.000", rounds: "3 Putaran", picked: true },
  { price: "Rp950.000", rounds: "1 Putaran", picked: false },
] as const;

const OFFER_SELECTORS = [
  (s: ScenePose) => s.offers[0],
  (s: ScenePose) => s.offers[1],
  (s: ScenePose) => s.offers[2],
] as const;

const [CARD_W, CARD_H] = boxSizeToThree(CARD_BOXES.offers[0]);
const PAD_X = 0.1;
const PAD_Y = 0.085;
const LEFT_X = -CARD_W / 2 + PAD_X;
const RIGHT_X = CARD_W / 2 - PAD_X;
const TOP_Y = CARD_H / 2 - PAD_Y;

function OfferHighlightRing({
  progress,
  variant,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
}) {
  const theme = useHeroTheme();
  const invalidate = useThree((s) => s.invalidate);
  const meshRef = useRef<THREE.Mesh>(null);
  const variantRef = useRef(variant);
  variantRef.current = variant;

  const geometry = useMemo(
    () => createRoundedRectRingGeometry(CARD_W + 0.01, CARD_H + 0.01, PAPER_CORNER_RADIUS + 0.005, 0.028),
    [],
  );

  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: theme.successBorder,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    // Warna diperbarui lewat useLayoutEffect saat tema berubah agar material tidak dibuat ulang.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  useLayoutEffect(() => {
    material.color.set(theme.successBorder);
    invalidate();
  }, [material, theme, invalidate]);

  const applyRing = useCallback(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const offer = poseAt(progress.get(), variantRef.current).offers[1];
    const effective = offer.opacity * offer.ringOpacity;
    mesh.userData.opacityScale = offer.ringOpacity;
    mesh.visible = effective > 0.001;
    material.opacity = effective;
  }, [material, progress]);

  useLayoutEffect(() => {
    applyRing();
  }, [applyRing, variant]);

  useFrame(applyRing);

  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      material={material}
      position={[0, 0, PAPER_FRONT_Z + 0.001]}
      renderOrder={1}
    />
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
      {OFFERS.map((offer, i) => {
        const index = i as 0 | 1 | 2;
        return (
          <PaperCard3D
            key={offer.price}
            box={CARD_BOXES.offers[index]}
            pose={OFFER_SELECTORS[index]}
            progress={progress}
            variant={variant}
          >
            <CardText fontSize={0.11} tone="muted" position={[LEFT_X, TOP_Y, PAPER_FRONT_Z]}>
              Penawaran
            </CardText>
            <CardText fontSize={0.11} tone="muted" anchorX="right" position={[RIGHT_X, TOP_Y, PAPER_FRONT_Z]}>
              {offer.rounds}
            </CardText>
            <CardText
              fontSize={0.125}
              weight="medium"
              tone="ink"
              position={[LEFT_X, TOP_Y - 0.195, PAPER_FRONT_Z]}
            >
              {offer.price}
            </CardText>
            {offer.picked && <OfferHighlightRing progress={progress} variant={variant} />}
          </PaperCard3D>
        );
      })}
    </>
  );
}
