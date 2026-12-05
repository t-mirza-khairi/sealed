"use client";

import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { CARD_BOXES, boxSizeToThree, type PoseVariant, type ScenePose } from "../pose";
import CardText, { FONT_MEDIUM, FONT_REGULAR } from "./CardText";
import { useHeroTheme } from "./HeroThemeContext";
import InkStamp3D from "./InkStamp3D";
import PaperCard3D from "./PaperCard3D";
import {
  PAPER_BACK_Z,
  PAPER_FRONT_Z,
  createPaperBackGeometry,
  getCardBackTexture,
  getPaperTextures,
} from "./paperMaterial";
import { INVOICE_CONTENT } from "./stageCopy";

const [CARD_W, CARD_H] = boxSizeToThree(CARD_BOXES.invoice);
const PAD = 0.12;
const LEFT_X = -CARD_W / 2 + PAD;
const RIGHT_X = CARD_W / 2 - PAD;
const TEXT_TOP = CARD_H / 2 - PAD;
const ROW_START_Y = TEXT_TOP - 0.4;
const ROW_STEP_Y = 0.16;

const selectInvoice = (s: ScenePose) => s.invoice;
const selectInvoiceStamp = (s: ScenePose) => s.invoiceStamp;

export default function InvoiceCard3D({
  qrDataUrl,
  progress,
  variant,
}: {
  qrDataUrl: string;
  progress: MotionValue<number>;
  variant: PoseVariant;
}) {
  const theme = useHeroTheme();
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);

  const [qrTexture, setQrTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let active = true;
    let createdTex: THREE.Texture | null = null;
    const img = new Image();
    img.onload = () => {
      if (!active) return;
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy());
      tex.generateMipmaps = true;
      tex.needsUpdate = true;
      createdTex = tex;
      setQrTexture(tex);
      invalidate();
    };
    img.src = qrDataUrl;

    return () => {
      active = false;
      createdTex?.dispose();
    };
  }, [qrDataUrl, gl, invalidate]);

  const qrBackingGeom = useMemo(() => createPaperBackGeometry(1.08, 1.08, 0.06), []);
  const backGeom = useMemo(() => createPaperBackGeometry(CARD_W, CARD_H), []);
  const backMap = useMemo(() => getCardBackTexture(), []);
  const { bumpMap, roughnessMap } = useMemo(() => getPaperTextures(), []);

  const backMaterial = useMemo(() => {
    return new THREE.MeshPhysicalMaterial({
      color: theme.paperEdge,
      map: backMap,
      bumpMap,
      roughnessMap,
      bumpScale: theme.paperBumpScale,
      roughness: 1,
      metalness: 0,
      sheen: theme.paperSheenIntensity,
      sheenRoughness: 0.5,
      sheenColor: theme.paperSheen,
      specularIntensity: 0.45,
      side: THREE.FrontSide,
    });
    // Material dibuat sekali lalu diperbarui lewat useLayoutEffect saat tema berubah.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backMap, bumpMap, roughnessMap]);

  useEffect(() => {
    return () => {
      qrBackingGeom.dispose();
      backGeom.dispose();
      backMaterial.dispose();
    };
  }, [qrBackingGeom, backGeom, backMaterial]);

  useLayoutEffect(() => {
    backMaterial.color.set(theme.paperEdge);
    backMaterial.bumpScale = theme.paperBumpScale;
    backMaterial.sheen = theme.paperSheenIntensity;
    backMaterial.sheenColor.set(theme.paperSheen);
    invalidate();
  }, [backMaterial, theme, invalidate]);

  return (
    <PaperCard3D box={CARD_BOXES.invoice} pose={selectInvoice} progress={progress} variant={variant}>
      {/* Muka depan kartu Pembayaran: rincian Tagihan, QRIS, dan stempel Lunas di bawah QR. */}
      <CardText
        font={FONT_REGULAR}
        fontSize={0.11}
        color={theme.cardMuted}
        anchorX="left"
        anchorY="top"
        maxWidth={CARD_W - PAD * 2}
        position={[LEFT_X, TEXT_TOP, PAPER_FRONT_Z]}
      >
        {INVOICE_CONTENT.label}
      </CardText>
      <CardText
        font={FONT_MEDIUM}
        fontSize={0.16}
        color={theme.cardInk}
        anchorX="left"
        anchorY="top"
        maxWidth={CARD_W - PAD * 2}
        position={[LEFT_X, TEXT_TOP - 0.15, PAPER_FRONT_Z]}
      >
        {INVOICE_CONTENT.totalLabel}
      </CardText>

      {INVOICE_CONTENT.items.map((item, idx) => {
        const y = ROW_START_Y - idx * ROW_STEP_Y;
        return (
          <group key={item.label}>
            <CardText
              font={FONT_REGULAR}
              fontSize={0.105}
              color={theme.cardMuted}
              anchorX="left"
              anchorY="top"
              position={[LEFT_X, y, PAPER_FRONT_Z]}
            >
              {item.label}
            </CardText>
            <CardText
              font={FONT_REGULAR}
              fontSize={0.105}
              color={theme.cardMuted}
              anchorX="right"
              anchorY="top"
              position={[RIGHT_X, y, PAPER_FRONT_Z]}
            >
              {item.amountLabel}
            </CardText>
          </group>
        );
      })}

      <group position={[0, -0.08, PAPER_FRONT_Z + 0.001]}>
        <mesh geometry={qrBackingGeom}>
          <meshStandardMaterial color="#ffffff" roughness={0.9} metalness={0} side={THREE.FrontSide} />
        </mesh>
        {qrTexture && (
          <mesh position={[0, 0, 0.002]}>
            <planeGeometry args={[1.0, 1.0]} />
            <meshStandardMaterial map={qrTexture} color="#ffffff" roughness={0.88} metalness={0} side={THREE.FrontSide} />
          </mesh>
        )}
      </group>

      <InkStamp3D
        label={INVOICE_CONTENT.stampLabel}
        pose={selectInvoiceStamp}
        progress={progress}
        variant={variant}
        position={[0, -0.93, PAPER_FRONT_Z + 0.006]}
        width={1.04}
        height={0.34}
        fontSize={0.17}
      />

      {/* Sisi belakang kertas: menerima key light & bayangan fisik selama paruh pertama flip (rotateY > 90°). */}
      <mesh
        geometry={backGeom}
        material={backMaterial}
        position={[0, 0, PAPER_BACK_Z]}
        rotation={[0, Math.PI, 0]}
        receiveShadow
      />
    </PaperCard3D>
  );
}
