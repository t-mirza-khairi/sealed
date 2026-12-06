"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Text } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { CARD_BOXES, poseAt, type PoseVariant, type ScenePose } from "../pose";
import AiChip3D from "./AiChip3D";
import { useHeroTheme } from "./HeroThemeContext";
import OpenPill3D from "./OpenPill3D";
import PaperCard3D from "./PaperCard3D";
import RevisionPin3D from "./RevisionPin3D";
import WaxSeal3D from "./WaxSeal3D";
import { PAPER_FINISH, PAPER_FRONT_Z, createRoundedRectShape } from "./paperMaterial";
import { SEAL_SPOT } from "./waxSealGeometry";
import {
  HERO_FONTS,
  PREVIEW_ART,
  PREVIEW_PRINT,
  prepareSdfText,
  previewFrontZ,
  watermarkToThree,
} from "./previewLayout";

const ART_PX_PER_UNIT = 300;

/** Karya logo Kopi Senja: latar senja bergradasi, cahaya lembut, dan badge cangkir tepat di bawah segel lilin. */
function createArtTexture(): THREE.CanvasTexture {
  const w = Math.round(PREVIEW_ART.width * ART_PX_PER_UNIT);
  const h = Math.round(PREVIEW_ART.height * ART_PX_PER_UNIT);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, PREVIEW_ART.bg);
    bg.addColorStop(1, PREVIEW_ART.bgBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const cx = w / 2;
    const cy = (PREVIEW_ART.centerY + PREVIEW_ART.height / 2 - SEAL_SPOT.y) * ART_PX_PER_UNIT;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, w * 0.55);
    glow.addColorStop(0, "rgba(255, 196, 140, 0.55)");
    glow.addColorStop(1, "rgba(255, 196, 140, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Badge: matahari senja bergaris tenggelam di dalam cangkir, sesuai nama kedainya.
    const r = PREVIEW_ART.badgeRadius * ART_PX_PER_UNIT;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = PREVIEW_ART.accent;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, r - 9, 0, Math.PI * 2);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = PREVIEW_ART.bg;
    ctx.stroke();

    const icon = r * 1.15;
    ctx.save();
    ctx.translate(cx - icon / 2, cy - icon / 2 + r * 0.04);
    ctx.scale(icon / 24, icon / 24);
    ctx.save();
    ctx.beginPath();
    ctx.arc(10, 15.2, 4.6, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = PREVIEW_ART.sun;
    ctx.fillRect(4, 10, 12, 10);
    ctx.fillStyle = PREVIEW_ART.accent;
    for (let i = 0; i < 4; i++) ctx.fillRect(4, 15.6 + i * 1.15, 12, 0.35 + i * 0.18);
    ctx.restore();
    ctx.strokeStyle = PREVIEW_ART.bg;
    ctx.lineWidth = 1.7;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const d of [
      "M10 2v2",
      "M14 2v2",
      "M6 2v2",
      "M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1",
    ]) {
      ctx.stroke(new Path2D(d));
    }
    ctx.restore();

    // Palet warna brand (salah satu butir scope) sebagai deret swatch di bawah logo.
    const swatchY = (PREVIEW_ART.centerY + PREVIEW_ART.height / 2 - PREVIEW_ART.swatchY) * ART_PX_PER_UNIT;
    const swatchR = 15;
    const gap = 44;
    PREVIEW_ART.palette.forEach((hex, i) => {
      ctx.beginPath();
      ctx.arc(cx + (i - (PREVIEW_ART.palette.length - 1) / 2) * gap, swatchY, swatchR, 0, Math.PI * 2);
      ctx.fillStyle = hex;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.stroke();
    });

    // Garis pojok seperti lembar presentasi logo.
    ctx.strokeStyle = PREVIEW_ART.accent;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1.5;
    const m = 22;
    const l = 26;
    for (const [x, y, dx, dy] of [
      [m, m, 1, 1],
      [w - m, m, -1, 1],
      [m, h - m, 1, -1],
      [w - m, h - m, -1, -1],
    ]) {
      ctx.beginPath();
      ctx.moveTo(x + dx * l, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + dy * l);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Watermark PREVIEW berulang miring seperti proof cetak, bukan satu kata di tengah. */
function createWatermarkTexture(): THREE.CanvasTexture {
  const w = Math.round(PREVIEW_ART.width * ART_PX_PER_UNIT);
  const h = Math.round(PREVIEW_ART.height * ART_PX_PER_UNIT);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.translate(w / 2, h / 2);
    ctx.rotate((-24 * Math.PI) / 180);
    ctx.font = "600 30px Inter, system-ui, sans-serif";
    ctx.letterSpacing = "6px";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = PREVIEW_ART.accent;
    const stepX = 230;
    const stepY = 78;
    for (let row = -6; row <= 6; row++) {
      ctx.globalAlpha = row % 2 === 0 ? 0.2 : 0.12;
      const shift = row % 2 === 0 ? 0 : stepX / 2;
      for (let col = -4; col <= 4; col++) ctx.fillText("PREVIEW", col * stepX + shift, row * stepY);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const TAG_W = 0.74;
const TAG_H = 0.2;
const TAG_X = PREVIEW_PRINT.captionX - TAG_W / 2;
const TAG_Y = PREVIEW_PRINT.captionY + 0.11;

const selectPreview = (s: ScenePose) => s.preview;

/** Preview 3D (tahap 4–7): cetakan foto logo Kopi Senja, watermark PREVIEW, pin Permintaan, dan chip label AI. */
export default function PreviewCard3D({
  progress,
  variant,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
}) {
  const theme = useHeroTheme();
  const invalidate = useThree((s) => s.invalidate);
  const watermarkRef = useRef<THREE.Mesh>(null);
  const variantRef = useRef(variant);
  variantRef.current = variant;

  const assets = useMemo(() => {
    const artGeo = new THREE.PlaneGeometry(PREVIEW_ART.width, PREVIEW_ART.height);
    const artTex = createArtTexture();
    const artMat = new THREE.MeshPhysicalMaterial({
      map: artTex,
      roughness: PAPER_FINISH.photo.roughness,
      clearcoat: PAPER_FINISH.photo.clearcoat,
      clearcoatRoughness: PAPER_FINISH.photo.clearcoatRoughness,
      metalness: 0,
      envMapIntensity: 0,
      depthWrite: false,
    });
    const wmTex = createWatermarkTexture();
    const wmMat = new THREE.MeshBasicMaterial({ map: wmTex, transparent: true, depthWrite: false, toneMapped: false });
    const tagGeo = new THREE.ShapeGeometry(createRoundedRectShape(TAG_W, TAG_H, TAG_H / 2), 8);
    const tagMat = new THREE.MeshBasicMaterial({ color: PREVIEW_ART.tagBg, toneMapped: false });
    return { artGeo, artTex, artMat, wmTex, wmMat, tagGeo, tagMat };
  }, []);

  useEffect(() => {
    return () => {
      for (const d of Object.values(assets)) d.dispose();
    };
  }, [assets]);

  const applyWatermarkPose = useCallback(() => {
    const mesh = watermarkRef.current;
    if (!mesh) return;
    const s = poseAt(progress.get(), variantRef.current);
    const wm = watermarkToThree(s.watermark, s.preview.opacity);
    mesh.visible = wm.visible;
    assets.wmMat.opacity = wm.fillOpacity;
  }, [assets, progress]);

  useLayoutEffect(() => {
    applyWatermarkPose();
  }, [applyWatermarkPose, variant]);

  useFrame(applyWatermarkPose);

  const onTextSync = useCallback(
    (troika: THREE.Mesh) => {
      prepareSdfText(troika);
      invalidate();
    },
    [invalidate],
  );

  return (
    <PaperCard3D
      box={CARD_BOXES.preview}
      cardId="preview"
      pose={selectPreview}
      progress={progress}
      variant={variant}
      curl={PREVIEW_PRINT.curl}
      finish="photo"
    >
      <mesh
        geometry={assets.artGeo}
        material={assets.artMat}
        position={[0, PREVIEW_ART.centerY, PAPER_FRONT_Z]}
        renderOrder={0}
        receiveShadow
      />
      <Text
        font={HERO_FONTS.medium}
        fontSize={0.2}
        letterSpacing={0.14}
        color={PREVIEW_ART.ink}
        anchorX="center"
        anchorY="middle"
        position={[0, -0.44, PAPER_FRONT_Z + 0.002]}
        renderOrder={1}
        onSync={onTextSync}
      >
        KOPI SENJA
      </Text>
      <Text
        font={HERO_FONTS.regular}
        fontSize={0.075}
        letterSpacing={0.3}
        color={PREVIEW_ART.accent}
        anchorX="center"
        anchorY="middle"
        position={[0, -0.62, PAPER_FRONT_Z + 0.002]}
        renderOrder={1}
        onSync={onTextSync}
      >
        KEDAI KOPI · SEMARANG
      </Text>
      <Text
        font={HERO_FONTS.medium}
        fontSize={0.06}
        letterSpacing={0.25}
        color={PREVIEW_ART.accent}
        anchorX="left"
        anchorY="top"
        position={[-PREVIEW_ART.width / 2 + 0.16, PREVIEW_ART.centerY + PREVIEW_ART.height / 2 - 0.14, PAPER_FRONT_Z + 0.002]}
        renderOrder={1}
        onSync={onTextSync}
      >
        LOGO UTAMA · V3
      </Text>
      {/* Footer cetakan: nama file + ukurannya di kiri, tag Milestone di kanan. */}
      <Text
        font={HERO_FONTS.medium}
        fontSize={0.12}
        color={theme.cardInk}
        anchorX="left"
        anchorY="bottom"
        position={[-PREVIEW_PRINT.captionX, PREVIEW_PRINT.captionY + 0.15, previewFrontZ(0, PREVIEW_PRINT.captionY)]}
        renderOrder={1}
        onSync={onTextSync}
      >
        logo-final.png
      </Text>
      <Text
        font={HERO_FONTS.regular}
        fontSize={0.085}
        color={theme.cardMuted}
        anchorX="left"
        anchorY="bottom"
        position={[-PREVIEW_PRINT.captionX, PREVIEW_PRINT.captionY, previewFrontZ(0, PREVIEW_PRINT.captionY)]}
        renderOrder={1}
        onSync={onTextSync}
      >
        PNG · 2400 × 2400 px
      </Text>
      <mesh
        geometry={assets.tagGeo}
        material={assets.tagMat}
        position={[TAG_X, TAG_Y, previewFrontZ(PREVIEW_PRINT.captionX, PREVIEW_PRINT.captionY) + 0.001]}
        renderOrder={1}
      />
      <Text
        font={HERO_FONTS.medium}
        fontSize={0.075}
        letterSpacing={0.12}
        color={theme.cardMuted}
        anchorX="center"
        anchorY="middle"
        position={[TAG_X, TAG_Y, previewFrontZ(PREVIEW_PRINT.captionX, PREVIEW_PRINT.captionY) + 0.002]}
        renderOrder={2}
        onSync={onTextSync}
      >
        MILESTONE 2
      </Text>
      <group userData={{ ownOpacity: true }}>
        <mesh
          ref={watermarkRef}
          geometry={assets.artGeo}
          material={assets.wmMat}
          position={[0, PREVIEW_ART.centerY, PAPER_FRONT_Z + 0.005]}
          renderOrder={2}
        />
      </group>
      <RevisionPin3D progress={progress} variant={variant} />
      <AiChip3D progress={progress} variant={variant} />
      <WaxSeal3D progress={progress} variant={variant} />
      <OpenPill3D progress={progress} variant={variant} />
    </PaperCard3D>
  );
}
