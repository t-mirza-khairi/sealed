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
import { PAPER_FRONT_Z, paperCurlZ } from "./paperMaterial";
import { createSignatureGeometry } from "./signature";
import { CONTRACT_CONTENT as C } from "./stageCopy";

const [CARD_W, CARD_H] = boxSizeToThree(CARD_BOXES.contract);
const CURL = 0.04;
const PAD = 0.16;
const TEXT_X = -CARD_W / 2 + PAD;
const TEXT_TOP = CARD_H / 2 - PAD;
const TEXT_W = CARD_W - PAD * 2;
const STAMP_POS: readonly [number, number, number] = [0.5, TEXT_TOP - 0.3, PAPER_FRONT_Z + 0.003];

const SIG_W = 0.76;
const SIG_H = 0.24;
const SIG_Y = -0.86;
const SIG_COLUMNS = [-0.5, 0.5] as const;

/** z permukaan depan di (x, y), ikut lengkung tepi bawah lembar. */
const frontZ = (x: number, y: number) => PAPER_FRONT_Z + paperCurlZ(x, y, CARD_W, CARD_H, CURL);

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

  const signatureGeoms = useMemo(
    () => C.signatures.map((s) => createSignatureGeometry(s.seed, SIG_W, SIG_H, 0.014)),
    [],
  );
  const ruleGeom = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const [inkMat, ruleMat] = useMemo(
    () =>
      [
        new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
        new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }),
      ] as const,
    [],
  );

  useEffect(() => {
    return () => {
      for (const g of signatureGeoms) g.dispose();
      ruleGeom.dispose();
      inkMat.dispose();
      ruleMat.dispose();
    };
  }, [signatureGeoms, ruleGeom, inkMat, ruleMat]);

  useLayoutEffect(() => {
    inkMat.color.set(theme.signatureInk);
    ruleMat.color.set(theme.cardMuted);
    invalidate();
  }, [inkMat, ruleMat, theme, invalidate]);

  const lines: ReadonlyArray<readonly [text: string, y: number, size: number, tone: "ink" | "muted", medium?: boolean, indent?: number]> = [
    [C.title, TEXT_TOP - 0.28, 0.22, "ink", true],
    [C.project, TEXT_TOP - 0.56, 0.12, "muted"],
    [C.scopeHeading, TEXT_TOP - 0.82, 0.1, "ink", true],
    ...C.scope.map((item, i) => [`${i + 1}. ${item}`, TEXT_TOP - 1.0 - i * 0.16, 0.1, "muted", false, 0.06] as const),
    [C.moreScope, TEXT_TOP - 1.48, 0.09, "muted", false, 0.06],
    [C.revisionQuota, TEXT_TOP - 1.7, 0.1, "ink", true],
    [C.milestones, TEXT_TOP - 1.88, 0.1, "ink", true],
  ];

  return (
    <PaperCard3D box={CARD_BOXES.contract} pose={selectContract} progress={progress} variant={variant} curl={CURL}>
      {/* Kop surat */}
      <CardText fontSize={0.13} weight="medium" tone="ink" position={[TEXT_X, TEXT_TOP, PAPER_FRONT_Z]}>
        {C.letterhead}
      </CardText>
      <CardText fontSize={0.08} tone="muted" anchorX="right" position={[-TEXT_X, TEXT_TOP - 0.03, PAPER_FRONT_Z]}>
        {C.reference}
      </CardText>
      <mesh geometry={ruleGeom} material={ruleMat} position={[0, TEXT_TOP - 0.2, PAPER_FRONT_Z]} scale={[TEXT_W, 0.006, 1]} renderOrder={1} />

      {lines.map(([text, y, size, tone, medium, indent = 0]) => (
        <CardText
          key={text}
          fontSize={size}
          tone={tone}
          weight={medium ? "medium" : "regular"}
          maxWidth={TEXT_W - indent}
          position={[TEXT_X + indent, y, PAPER_FRONT_Z]}
        >
          {text}
        </CardText>
      ))}

      {/* Dua tanda tangan tinta: Freelancer kiri, Klien kanan */}
      {C.signatures.map((sig, i) => {
        const cx = SIG_COLUMNS[i];
        const left = cx - SIG_W / 2;
        return (
          <group key={sig.role}>
            <mesh
              geometry={signatureGeoms[i]}
              material={inkMat}
              position={[cx, SIG_Y, frontZ(cx + SIG_W / 2, SIG_Y - SIG_H / 2) + 0.001]}
              renderOrder={2}
            />
            <mesh
              geometry={ruleGeom}
              material={ruleMat}
              position={[cx, SIG_Y - 0.16, frontZ(cx + SIG_W / 2, SIG_Y - 0.16)]}
              scale={[SIG_W, 0.006, 1]}
              renderOrder={1}
            />
            <CardText fontSize={0.08} tone="muted" maxWidth={SIG_W} position={[left, SIG_Y - 0.2, frontZ(left + SIG_W, SIG_Y - 0.28)]}>
              {sig.role}
            </CardText>
            <CardText fontSize={0.09} tone="ink" maxWidth={SIG_W} position={[left, SIG_Y - 0.32, frontZ(left + SIG_W, SIG_Y - 0.42)]}>
              {sig.name}
            </CardText>
          </group>
        );
      })}

      <RubberStamp3D
        label={C.stampLabel}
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
