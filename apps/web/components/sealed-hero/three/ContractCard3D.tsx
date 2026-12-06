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
import Stamper3D from "./Stamper3D";
import { PAPER_FRONT_Z, SHEET_CURL, paperCurlZ } from "./paperMaterial";
import { createSignatureGeometry } from "./signature";
import { CONTRACT_CONTENT } from "./stageCopy";

type ContractLine = {
  text: string;
  y: number;
  fontSize: number;
  tone: "ink" | "muted";
  medium?: boolean;
  indent?: number;
};

const [CARD_W, CARD_H] = boxSizeToThree(CARD_BOXES.contract);
const PAD = 0.16;
const TEXT_X = -CARD_W / 2 + PAD;
const TEXT_TOP = CARD_H / 2 - PAD;
const TEXT_W = CARD_W - PAD * 2;
const STAMP_W = 0.92;
const STAMP_H = 0.26;
const STAMP_POS: readonly [number, number, number] = [0.5, TEXT_TOP - 0.3, PAPER_FRONT_Z + 0.003];

const SIG_W = 0.76;
const SIG_H = 0.24;
const SIG_Y = -0.86;
const SIG_STROKE = 0.014;
const SIG_COLUMNS = [-0.5, 0.5] as const;
/** Jarak turun dari `SIG_Y` untuk garis, peran, dan nama; `*_BOTTOM` = tepi bawah teks itu. */
const SIG_RULE_DY = 0.16;
const SIG_ROLE_DY = 0.2;
const SIG_ROLE_BOTTOM_DY = 0.28;
const SIG_NAME_DY = 0.32;
const SIG_NAME_BOTTOM_DY = 0.42;

/** z permukaan depan di (x, y), ikut lengkung tepi bawah lembar. */
const frontZ = (x: number, y: number) => PAPER_FRONT_Z + paperCurlZ(x, y, CARD_W, CARD_H, SHEET_CURL);
/** z blok tanda tangan kolom `cx` pada `dy` di bawah `SIG_Y`, diambil di tepi kanan yang paling terangkat. */
const sigZ = (cx: number, dy: number) => frontZ(cx + SIG_W / 2, SIG_Y - dy);

const selectContract = (s: ScenePose) => s.contract;
const selectContractStamp = (s: ScenePose) => s.contractStamp;
const selectContractStamper = (s: ScenePose) => s.contractStamper;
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
    () => CONTRACT_CONTENT.signatures.map((s) => createSignatureGeometry(s.seed, SIG_W, SIG_H, SIG_STROKE)),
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

  const lines: readonly ContractLine[] = [
    { text: CONTRACT_CONTENT.title, y: TEXT_TOP - 0.28, fontSize: 0.22, tone: "ink", medium: true },
    { text: CONTRACT_CONTENT.project, y: TEXT_TOP - 0.56, fontSize: 0.12, tone: "muted" },
    { text: CONTRACT_CONTENT.scopeHeading, y: TEXT_TOP - 0.82, fontSize: 0.1, tone: "ink", medium: true },
    ...CONTRACT_CONTENT.scope.map(
      (item, i): ContractLine => ({ text: `${i + 1}. ${item}`, y: TEXT_TOP - 1.0 - i * 0.16, fontSize: 0.1, tone: "muted", indent: 0.06 }),
    ),
    { text: CONTRACT_CONTENT.moreScope, y: TEXT_TOP - 1.48, fontSize: 0.09, tone: "muted", indent: 0.06 },
    { text: CONTRACT_CONTENT.revisionQuota, y: TEXT_TOP - 1.7, fontSize: 0.1, tone: "ink", medium: true },
    { text: CONTRACT_CONTENT.milestones, y: TEXT_TOP - 1.88, fontSize: 0.1, tone: "ink", medium: true },
  ];

  return (
    <PaperCard3D box={CARD_BOXES.contract} pose={selectContract} progress={progress} variant={variant} curl={SHEET_CURL}>
      {/* Kop surat */}
      <CardText fontSize={0.13} weight="medium" tone="ink" position={[TEXT_X, TEXT_TOP, PAPER_FRONT_Z]}>
        {CONTRACT_CONTENT.letterhead}
      </CardText>
      <CardText fontSize={0.08} tone="muted" anchorX="right" position={[-TEXT_X, TEXT_TOP - 0.03, PAPER_FRONT_Z]}>
        {CONTRACT_CONTENT.reference}
      </CardText>
      <mesh geometry={ruleGeom} material={ruleMat} position={[0, TEXT_TOP - 0.2, PAPER_FRONT_Z]} scale={[TEXT_W, 0.006, 1]} renderOrder={1} />

      {lines.map(({ text, y, fontSize, tone, medium, indent = 0 }) => (
        <CardText
          key={text}
          fontSize={fontSize}
          tone={tone}
          weight={medium ? "medium" : "regular"}
          maxWidth={TEXT_W - indent}
          position={[TEXT_X + indent, y, PAPER_FRONT_Z]}
        >
          {text}
        </CardText>
      ))}

      {/* Dua tanda tangan tinta: Freelancer kiri, Klien kanan */}
      {CONTRACT_CONTENT.signatures.map((sig, i) => {
        const cx = SIG_COLUMNS[i];
        const left = cx - SIG_W / 2;
        return (
          <group key={sig.role}>
            <mesh
              geometry={signatureGeoms[i]}
              material={inkMat}
              position={[cx, SIG_Y, sigZ(cx, SIG_H / 2) + 0.001]}
              renderOrder={2}
            />
            <mesh
              geometry={ruleGeom}
              material={ruleMat}
              position={[cx, SIG_Y - SIG_RULE_DY, sigZ(cx, SIG_RULE_DY)]}
              scale={[SIG_W, 0.006, 1]}
              renderOrder={1}
            />
            <CardText fontSize={0.08} tone="muted" maxWidth={SIG_W} position={[left, SIG_Y - SIG_ROLE_DY, sigZ(cx, SIG_ROLE_BOTTOM_DY)]}>
              {sig.role}
            </CardText>
            <CardText fontSize={0.09} tone="ink" maxWidth={SIG_W} position={[left, SIG_Y - SIG_NAME_DY, sigZ(cx, SIG_NAME_BOTTOM_DY)]}>
              {sig.name}
            </CardText>
          </group>
        );
      })}

      <RubberStamp3D
        label={CONTRACT_CONTENT.stampLabel}
        icon="lock"
        width={STAMP_W}
        height={STAMP_H}
        fontSize={0.12}
        position={STAMP_POS}
        pose={selectContractStamp}
        parentOpacity={selectContractOpacity}
        progress={progress}
        variant={variant}
      />
      <Stamper3D
        width={STAMP_W}
        height={STAMP_H}
        position={STAMP_POS}
        pose={selectContractStamper}
        parentOpacity={selectContractOpacity}
        progress={progress}
        variant={variant}
      />
    </PaperCard3D>
  );
}
