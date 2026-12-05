"use client";

import { useEffect, useLayoutEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { CARD_BOXES, boxSizeToThree, type PoseVariant, type ScenePose } from "../pose";
import CardText from "./CardText";
import { useHeroTheme } from "./HeroThemeContext";
import PaperCard3D from "./PaperCard3D";
import RubberStamp3D from "./RubberStamp3D";
import { PAPER_FRONT_Z } from "./paperMaterial";
import { createCheckIconGeometry } from "./stage2to3Geometry";

const ITEMS = [
  "3 konsep awal logo",
  "File PNG dan SVG",
  "Palet warna brand",
  "Kuota 3 Putaran",
  "2 Milestone",
] as const;

const [CARD_W, CARD_H] = boxSizeToThree(CARD_BOXES.contract);
const PAD = 0.14;
const TEXT_X = -CARD_W / 2 + PAD;
const TEXT_TOP = CARD_H / 2 - PAD;
const CHECK_SIZE = 0.12;
const STAMP_POS: readonly [number, number, number] = [0.7, 1.1, PAPER_FRONT_Z + 0.003];

const selectContract = (s: ScenePose) => s.contract;
const selectContractStamp = (s: ScenePose) => s.contractStamp;
const selectContractOpacity = (s: ScenePose) => s.contract.opacity;

export default function ContractCard3D({
  progress,
  variant,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
}) {
  const theme = useHeroTheme();
  const invalidate = useThree((s) => s.invalidate);

  const checkGeom = useMemo(() => createCheckIconGeometry(CHECK_SIZE), []);
  const checkMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: theme.success,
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
      checkGeom.dispose();
    };
  }, [checkGeom]);

  useEffect(() => {
    return () => {
      checkMat.dispose();
    };
  }, [checkMat]);

  useLayoutEffect(() => {
    checkMat.color.set(theme.success);
    invalidate();
  }, [checkMat, theme, invalidate]);

  return (
    <PaperCard3D box={CARD_BOXES.contract} pose={selectContract} progress={progress} variant={variant}>
      <CardText fontSize={0.12} tone="muted" maxWidth={CARD_W - PAD * 2} position={[TEXT_X, TEXT_TOP, PAPER_FRONT_Z]}>
        Kontrak
      </CardText>
      <CardText
        fontSize={0.14}
        weight="medium"
        tone="ink"
        maxWidth={CARD_W - PAD * 2}
        position={[TEXT_X, TEXT_TOP - 0.18, PAPER_FRONT_Z]}
      >
        Logo Kopi Senja
      </CardText>
      {ITEMS.map((item, i) => {
        const yOffset = 0.48 + i * 0.23;
        return (
          <group key={item}>
            <mesh
              geometry={checkGeom}
              material={checkMat}
              position={[TEXT_X + 0.06, TEXT_TOP - yOffset - 0.075, PAPER_FRONT_Z]}
              renderOrder={1}
            />
            <CardText
              fontSize={0.12}
              tone="muted"
              maxWidth={CARD_W - PAD * 2 - 0.19}
              position={[TEXT_X + 0.19, TEXT_TOP - yOffset, PAPER_FRONT_Z]}
            >
              {item}
            </CardText>
          </group>
        );
      })}
      <CardText
        fontSize={0.12}
        tone="muted"
        maxWidth={CARD_W - PAD * 2}
        position={[TEXT_X, TEXT_TOP - 1.66, PAPER_FRONT_Z]}
      >
        + 3 butir lain
      </CardText>
      <RubberStamp3D
        label="Terkunci"
        icon="lock"
        width={0.92}
        height={0.26}
        fontSize={0.12}
        position={STAMP_POS}
        pose={selectContractStamp}
        parentOpacity={selectContractOpacity}
        progress={progress}
        variant={variant}
      />
    </PaperCard3D>
  );
}
