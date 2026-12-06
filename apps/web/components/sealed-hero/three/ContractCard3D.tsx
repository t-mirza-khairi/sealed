"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { CARD_BOXES, WORLD_UNIT, boxSizeToThree, elementToThree, poseAt, type PoseVariant, type ScenePose } from "../pose";
import CardText from "./CardText";
import { useHeroTheme } from "./HeroThemeContext";
import PaperCard3D from "./PaperCard3D";
import RubberStamp3D from "./RubberStamp3D";
import Stamper3D from "./Stamper3D";
import { PAPER_FRONT_Z, SHEET_CURL, paperCurlZ } from "./paperMaterial";
import { createPenGeometry, createSignatureGeometry, signatureDrawCount } from "./signature";
import { CONTRACT_SIGNATURE_LAYOUT } from "./signaturePath";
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

const SIG_W = CONTRACT_SIGNATURE_LAYOUT.width * WORLD_UNIT;
const SIG_H = CONTRACT_SIGNATURE_LAYOUT.height * WORLD_UNIT;
const SIG_Y = -CONTRACT_SIGNATURE_LAYOUT.y * WORLD_UNIT;
const SIG_STROKE = CONTRACT_SIGNATURE_LAYOUT.stroke * WORLD_UNIT;
const SIG_COLUMNS = [
  CONTRACT_SIGNATURE_LAYOUT.columns[0] * WORLD_UNIT,
  CONTRACT_SIGNATURE_LAYOUT.columns[1] * WORLD_UNIT,
] as const;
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

function ContractSignatures({
  progress,
  variant,
  ruleGeom,
  ruleMat,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
  ruleGeom: THREE.PlaneGeometry;
  ruleMat: THREE.MeshBasicMaterial;
}) {
  const theme = useHeroTheme();
  const invalidate = useThree((s) => s.invalidate);
  const sigMeshRefs = useRef<[THREE.Mesh | null, THREE.Mesh | null]>([null, null]);
  const penGroupRef = useRef<THREE.Group>(null);
  const variantRef = useRef(variant);
  variantRef.current = variant;

  const signatureGeoms = useMemo(
    () => CONTRACT_CONTENT.signatures.map((s) => createSignatureGeometry(s.seed, SIG_W, SIG_H, SIG_STROKE)),
    [],
  );
  const penGeom = useMemo(() => createPenGeometry(), []);
  const inkMat = useMemo(
    () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
    [],
  );
  const penMaterials = useMemo(
    () =>
      [
        new THREE.MeshStandardMaterial({ metalness: 0.7, roughness: 0.28 }),
        new THREE.MeshStandardMaterial({ metalness: 0.15, roughness: 0.42 }),
      ] as const,
    [],
  );

  useEffect(() => {
    return () => {
      for (const g of signatureGeoms) g.dispose();
      penGeom.dispose();
      inkMat.dispose();
      penMaterials[0].dispose();
      penMaterials[1].dispose();
    };
  }, [signatureGeoms, penGeom, inkMat, penMaterials]);

  useLayoutEffect(() => {
    inkMat.color.set(theme.signatureInk);
    penMaterials[0].color.set(theme.penNib);
    penMaterials[1].color.set(theme.penBody);
    invalidate();
  }, [inkMat, penMaterials, theme, invalidate]);

  const applySignatures = useCallback(() => {
    const scenePose = poseAt(progress.get(), variantRef.current);
    const sigProgress = [scenePose.contractSignature.freelancer, scenePose.contractSignature.client] as const;
    for (let i = 0; i < signatureGeoms.length; i++) {
      const geom = signatureGeoms[i];
      const count = signatureDrawCount(geom.index?.count ?? 0, sigProgress[i]);
      geom.setDrawRange(0, count);
      const mesh = sigMeshRefs.current[i];
      if (mesh) mesh.visible = count > 0;
    }

    const penGroup = penGroupRef.current;
    if (!penGroup) return;
    const pen = elementToThree(scenePose.contractSignature.pen);
    penGroup.position.set(
      pen.position[0],
      pen.position[1],
      frontZ(pen.position[0], pen.position[1]) + 0.002 + pen.position[2],
    );
    penGroup.rotation.set(pen.rotation[0], pen.rotation[1], pen.rotation[2], "XYZ");
    penGroup.scale.setScalar(pen.scale);
    penGroup.userData.opacityScale = pen.opacity;
    const effective = scenePose.contract.opacity * pen.opacity;
    penGroup.visible = effective > 0.001;
    for (const mat of penMaterials) {
      mat.transparent = true;
      mat.opacity = effective;
    }
  }, [penMaterials, progress, signatureGeoms]);

  useLayoutEffect(() => {
    applySignatures();
  }, [applySignatures, variant]);

  useFrame(applySignatures);

  return (
    <>
      {CONTRACT_CONTENT.signatures.map((sig, i) => {
        const cx = SIG_COLUMNS[i];
        const left = cx - SIG_W / 2;
        return (
          <group key={sig.role}>
            <mesh
              ref={(el) => {
                sigMeshRefs.current[i] = el;
              }}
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
      <group ref={penGroupRef}>
        <mesh geometry={penGeom} material={penMaterials} renderOrder={4} />
      </group>
    </>
  );
}

export default function ContractCard3D({
  progress,
  variant,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
}) {
  const theme = useHeroTheme();
  const invalidate = useThree((s) => s.invalidate);

  const ruleGeom = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const ruleMat = useMemo(
    () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }),
    [],
  );

  useEffect(() => {
    return () => {
      ruleGeom.dispose();
      ruleMat.dispose();
    };
  }, [ruleGeom, ruleMat]);

  useLayoutEffect(() => {
    ruleMat.color.set(theme.cardMuted);
    invalidate();
  }, [ruleMat, theme, invalidate]);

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
    <PaperCard3D box={CARD_BOXES.contract} cardId="contract" pose={selectContract} progress={progress} variant={variant} curl={SHEET_CURL}>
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
      <ContractSignatures progress={progress} variant={variant} ruleGeom={ruleGeom} ruleMat={ruleMat} />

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
