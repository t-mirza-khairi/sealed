"use client";

import { useEffect, useMemo, useState } from "react";
import { useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { CARD_BOXES, boxSizeToThree, type PoseVariant, type ScenePose, type Vec3 } from "../pose";
import CardText from "./CardText";
import { useHeroTheme } from "./HeroThemeContext";
import InkStamp3D from "./InkStamp3D";
import PaperCard3D from "./PaperCard3D";
import QrisPhone3D from "./QrisPhone3D";
import Stamper3D from "./Stamper3D";
import { PAPER_FRONT_Z, createPaperBackGeometry, paperCurlZ } from "./paperMaterial";
import { PHONE_ANCHOR_Y } from "./qrisPhoneGeometry";
import { INVOICE_CONTENT } from "./stageCopy";

const [CARD_W, CARD_H] = boxSizeToThree(CARD_BOXES.invoice);
const CURL = 0.06;
const PAD = 0.13;
const LEFT_X = -CARD_W / 2 + PAD;
const RIGHT_X = CARD_W / 2 - PAD;
const TOP = CARD_H / 2;
/** Jarak tiap baris struk dari tepi atas (unit dunia). */
const ROW = { merchant: 0.15, label: 0.34, project: 0.48, items: 0.74, itemStep: 0.16, total: 1.17, qr: 2.03, stamp: 2.88 } as const;
const RULES = [0.64, 1.08, 1.42] as const;
const DASHES = "- ".repeat(22).trim();
const QR_Y = TOP - ROW.qr;
const STAMP_W = 1.04;
const STAMP_H = 0.34;
const STAMP_Y = TOP - ROW.stamp;
/** Batas atas lengkung struk di bawah stempel; satu tinggi stempel ke bawah mencakup sudut yang turun karena miring. */
const STAMP_Z = PAPER_FRONT_Z + 0.006 + paperCurlZ(CARD_W / 2, STAMP_Y - STAMP_H, CARD_W, CARD_H, CURL);
const STAMP_POS: Vec3 = [0, STAMP_Y, STAMP_Z];
const PHONE_POS: Vec3 = [0, PHONE_ANCHOR_Y, PAPER_FRONT_Z + 0.004];

const selectInvoice = (s: ScenePose) => s.invoice;
const selectInvoiceStamp = (s: ScenePose) => s.invoiceStamp;
const selectInvoiceStamper = (s: ScenePose) => s.invoiceStamper;
const selectInvoiceOpacity = (s: ScenePose) => s.invoice.opacity;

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

  useEffect(() => {
    return () => {
      qrBackingGeom.dispose();
    };
  }, [qrBackingGeom]);

  const ink = theme.thermalInk;
  const muted = theme.thermalMuted;

  return (
    <PaperCard3D box={CARD_BOXES.invoice} cardId="invoice" pose={selectInvoice} progress={progress} variant={variant} curl={CURL} finish="thermal">
      {/* Kepala struk */}
      <CardText weight="medium" fontSize={0.15} color={ink} anchorX="center" position={[0, TOP - ROW.merchant, PAPER_FRONT_Z]}>
        {INVOICE_CONTENT.merchant}
      </CardText>
      <CardText fontSize={0.1} color={muted} anchorX="center" position={[0, TOP - ROW.label, PAPER_FRONT_Z]}>
        {INVOICE_CONTENT.label}
      </CardText>
      <CardText fontSize={0.09} color={muted} anchorX="center" position={[0, TOP - ROW.project, PAPER_FRONT_Z]}>
        {INVOICE_CONTENT.project}
      </CardText>

      {RULES.map((dy) => (
        <CardText key={dy} fontSize={0.1} color={muted} anchorX="center" anchorY="middle" position={[0, TOP - dy, PAPER_FRONT_Z]}>
          {DASHES}
        </CardText>
      ))}

      {/* Rincian Tagihan dan total */}
      {INVOICE_CONTENT.items.map((item, i) => {
        const y = TOP - ROW.items - i * ROW.itemStep;
        return (
          <group key={item.label}>
            <CardText fontSize={0.1} color={ink} position={[LEFT_X, y, PAPER_FRONT_Z]}>
              {item.label}
            </CardText>
            <CardText fontSize={0.1} color={ink} anchorX="right" position={[RIGHT_X, y, PAPER_FRONT_Z]}>
              {item.amountLabel}
            </CardText>
          </group>
        );
      })}
      <CardText weight="medium" fontSize={0.13} color={ink} position={[LEFT_X, TOP - ROW.total, PAPER_FRONT_Z]}>
        {INVOICE_CONTENT.totalRowLabel}
      </CardText>
      <CardText weight="medium" fontSize={0.17} color={ink} anchorX="right" position={[RIGHT_X, TOP - ROW.total + 0.02, PAPER_FRONT_Z]}>
        {INVOICE_CONTENT.totalLabel}
      </CardText>

      <group position={[0, QR_Y, PAPER_FRONT_Z + 0.001]}>
        <mesh geometry={qrBackingGeom}>
          <meshStandardMaterial color="#ffffff" roughness={0.9} metalness={0} envMapIntensity={0} side={THREE.FrontSide} />
        </mesh>
        {qrTexture && (
          <mesh position={[0, 0, 0.002]}>
            <planeGeometry args={[1.0, 1.0]} />
            <meshStandardMaterial map={qrTexture} color="#ffffff" roughness={0.88} metalness={0} envMapIntensity={0} side={THREE.FrontSide} />
          </mesh>
        )}
      </group>

      <InkStamp3D
        label={INVOICE_CONTENT.stampLabel}
        pose={selectInvoiceStamp}
        progress={progress}
        variant={variant}
        position={STAMP_POS}
        width={STAMP_W}
        height={STAMP_H}
        fontSize={0.17}
      />
      <Stamper3D
        width={STAMP_W}
        height={STAMP_H}
        position={STAMP_POS}
        pose={selectInvoiceStamper}
        parentOpacity={selectInvoiceOpacity}
        progress={progress}
        variant={variant}
      />
      <QrisPhone3D position={PHONE_POS} progress={progress} variant={variant} />
    </PaperCard3D>
  );
}
