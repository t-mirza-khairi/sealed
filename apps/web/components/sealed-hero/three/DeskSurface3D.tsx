"use client";

import { useEffect, useMemo, useState } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { DESK_TOP_Z, STUDIO_DESK } from "./deskSurface";
import { deriveWoodPbrFromRgba } from "./deskPropsGeometry";
import { createRoundedRectShape } from "./paperMaterial";
import MacBookPro3D from "./MacBookPro3D";
import DeskRightProps3D from "./DeskRightProps3D";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tekstur gradasi ambient occlusion di sepanjang tepi belakang meja agar menyatu alami dengan dinding. */
function createBackHorizonShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, "rgba(24, 20, 18, 0.34)");
    grad.addColorStop(0.32, "rgba(24, 20, 18, 0.13)");
    grad.addColorStop(1, "rgba(24, 20, 18, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Tekstur contact AO radial lembut di bawah alas meja. */
function createContactShadowTexture(opacity = 0.24): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 122);
  grad.addColorStop(0, `rgba(18, 16, 14, ${opacity})`);
  grad.addColorStop(0.55, `rgba(18, 16, 14, ${opacity * 0.45})`);
  grad.addColorStop(1, "rgba(18, 16, 14, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Pantulan lembut cahaya jendela atelier pada permukaan kayu meja yang terpoles satin. */
function createWindowSheenTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;

  ctx.save();
  ctx.filter = "blur(26px)";
  const grad = ctx.createRadialGradient(W * 0.62, H * 0.28, 16, W * 0.56, H * 0.44, W * 0.44);
  grad.addColorStop(0, "rgba(244, 250, 255, 0.22)");
  grad.addColorStop(0.45, "rgba(244, 250, 255, 0.09)");
  grad.addColorStop(1, "rgba(244, 250, 255, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Turunkan bumpMap & roughnessMap PBR langsung dari luminansi foto kayu asli agar pori & serat kayu bereaksi terhadap cahaya 3D. */
function deriveWoodPbrFromImage(img: HTMLImageElement): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const W = 512;
  const H = 288;
  const src = document.createElement("canvas");
  src.width = W;
  src.height = H;
  const sctx = src.getContext("2d")!;
  sctx.drawImage(img, 0, 0, W, H);
  const pixels = sctx.getImageData(0, 0, W, H).data;
  const { bump, roughness } = deriveWoodPbrFromRgba(pixels);

  const cBump = document.createElement("canvas");
  cBump.width = W;
  cBump.height = H;
  const bctx = cBump.getContext("2d")!;
  const bImg = bctx.createImageData(W, H);
  bImg.data.set(bump);

  const cRough = document.createElement("canvas");
  cRough.width = W;
  cRough.height = H;
  const rctx = cRough.getContext("2d")!;
  const rImg = rctx.createImageData(W, H);
  rImg.data.set(roughness);

  bctx.putImageData(bImg, 0, 0);
  rctx.putImageData(rImg, 0, 0);

  const setup = (c: HTMLCanvasElement) => {
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.MirroredRepeatWrapping;
    tex.wrapT = THREE.MirroredRepeatWrapping;
    tex.repeat.set(2.4, 1.35);
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    bumpMap: setup(cBump),
    roughnessMap: setup(cRough),
  };
}

/** Tekstur alas meja kulit full-grain arang (charcoal) berjahit pelana dengan tab aksen teal Sealed. */
function createCharcoalLeatherMatTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const W = 1024;
  const H = 704;
  const cMap = document.createElement("canvas");
  cMap.width = W;
  cMap.height = H;
  const ctx = cMap.getContext("2d")!;

  const cBump = document.createElement("canvas");
  cBump.width = W;
  cBump.height = H;
  const bctx = cBump.getContext("2d")!;

  const rng = mulberry32(6427);
  ctx.fillStyle = "#35393f";
  ctx.fillRect(0, 0, W, H);
  bctx.fillStyle = "#7e7e7e";
  bctx.fillRect(0, 0, W, H);

  const sheen = ctx.createRadialGradient(W * 0.38, H * 0.32, 40, W * 0.5, H * 0.5, W * 0.65);
  sheen.addColorStop(0, "rgba(255,255,255,0.06)");
  sheen.addColorStop(1, "rgba(0,0,0,0.14)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 9500; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const r = 1.0 + rng() * 2.1;
    const light = rng() > 0.46;
    ctx.fillStyle = light ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.18)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    bctx.fillStyle = light ? "rgba(172,172,172,0.48)" : "rgba(64,64,64,0.48)";
    bctx.beginPath();
    bctx.arc(x, y, r, 0, Math.PI * 2);
    bctx.fill();
  }

  ctx.strokeStyle = "rgba(0,0,0,0.42)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(14, 14, W - 28, H - 28, 30);
  ctx.stroke();

  bctx.strokeStyle = "#262626";
  bctx.lineWidth = 3;
  bctx.beginPath();
  bctx.roundRect(14, 14, W - 28, H - 28, 30);
  bctx.stroke();

  const stitchInset = 24;
  ctx.strokeStyle = "rgba(12, 14, 18, 0.72)";
  ctx.lineWidth = 3.2;
  ctx.setLineDash([8, 7]);
  ctx.beginPath();
  ctx.roundRect(stitchInset + 1, stitchInset + 1, W - stitchInset * 2, H - stitchInset * 2, 24);
  ctx.stroke();

  ctx.strokeStyle = "#626873";
  ctx.lineWidth = 2.2;
  ctx.setLineDash([8, 7]);
  ctx.beginPath();
  ctx.roundRect(stitchInset, stitchInset, W - stitchInset * 2, H - stitchInset * 2, 24);
  ctx.stroke();
  ctx.setLineDash([]);

  bctx.strokeStyle = "#eaeaea";
  bctx.lineWidth = 2.5;
  bctx.setLineDash([8, 7]);
  bctx.beginPath();
  bctx.roundRect(stitchInset, stitchInset, W - stitchInset * 2, H - stitchInset * 2, 24);
  bctx.stroke();
  bctx.setLineDash([]);

  ctx.fillStyle = "rgba(0, 0, 0, 0.16)";
  ctx.beginPath();
  ctx.roundRect(W - 102, H - 52, 56, 17, 5);
  ctx.fill();
  ctx.fillStyle = "#4ad0be";
  ctx.beginPath();
  ctx.roundRect(W - 103, H - 53, 56, 16, 5);
  ctx.fill();

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

/**
 * Permukaan meja kerja studio kayu smoked teak fotorealistis (foto kayu PBR + bump/roughness turunan
 * + pantulan cahaya jendela), alas meja kulit full-grain charcoal berjahit pelana, grommet kabel kuningan,
 * serta prop MacBook Pro Space Black, cangkir porselen barista, dan pulpen rollerball (desktop saja).
 */
export default function DeskSurface3D({ showProps = true }: { showProps?: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  const [woodPhoto, setWoodPhoto] = useState<{
    map: THREE.Texture;
    bumpMap: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
  } | null>(null);

  const assets = useMemo(() => {
    const matTex = createCharcoalLeatherMatTextures();
    const backShadowTex = createBackHorizonShadowTexture();
    const matAoTex = createContactShadowTexture(0.24);
    const windowSheenTex = createWindowSheenTexture();

    const matShape = createRoundedRectShape(STUDIO_DESK.matW, STUDIO_DESK.matH, STUDIO_DESK.matRadius);
    const matGeo = new THREE.ExtrudeGeometry(matShape, {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.0035,
      bevelSize: 0.006,
      bevelSegments: 3,
      curveSegments: 14,
    });
    const posAttr = matGeo.attributes.position;
    const uvAttr = matGeo.attributes.uv;
    for (let i = 0; i < posAttr.count; i++) {
      uvAttr.setXY(
        i,
        (posAttr.getX(i) + STUDIO_DESK.matW / 2) / STUDIO_DESK.matW,
        (posAttr.getY(i) + STUDIO_DESK.matH / 2) / STUDIO_DESK.matH,
      );
    }
    uvAttr.needsUpdate = true;

    return { matTex, backShadowTex, matAoTex, windowSheenTex, matGeo };
  }, []);

  useEffect(() => {
    return () => {
      assets.matTex.map.dispose();
      assets.matTex.bumpMap.dispose();
      assets.backShadowTex.dispose();
      assets.matAoTex.dispose();
      assets.windowSheenTex.dispose();
      assets.matGeo.dispose();
    };
  }, [assets]);

  useEffect(() => {
    let active = true;
    let loaded: { map: THREE.Texture; bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } | null = null;
    new THREE.TextureLoader().load("/hero/desk-smoked.jpg", (tex) => {
      if (!active) {
        tex.dispose();
        return;
      }
      tex.wrapS = THREE.MirroredRepeatWrapping;
      tex.wrapT = THREE.MirroredRepeatWrapping;
      tex.repeat.set(2.4, 1.35);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      tex.needsUpdate = true;

      const pbr = deriveWoodPbrFromImage(tex.image as HTMLImageElement);
      loaded = { map: tex, ...pbr };
      setWoodPhoto(loaded);
      invalidate();
    });
    return () => {
      active = false;
      if (loaded) {
        loaded.map.dispose();
        loaded.bumpMap.dispose();
        loaded.roughnessMap.dispose();
      }
    };
  }, [invalidate]);

  const { layers } = STUDIO_DESK;

  return (
    <group>
      {/* Permukaan utama meja kayu smoked teak PBR (foto kayu asli + bump/roughness turunan) */}
      <mesh position={[0, STUDIO_DESK.tableCenterY, layers.tableZ - 0.004]} receiveShadow renderOrder={-13}>
        <planeGeometry args={[STUDIO_DESK.tableW, STUDIO_DESK.tableH]} />
        {woodPhoto ? (
          <meshPhysicalMaterial
            key="photo-smoked-teak"
            map={woodPhoto.map}
            bumpMap={woodPhoto.bumpMap}
            bumpScale={0.02}
            roughnessMap={woodPhoto.roughnessMap}
            roughness={0.46}
            metalness={0.02}
            clearcoat={0.3}
            clearcoatRoughness={0.28}
          />
        ) : (
          <meshPhysicalMaterial
            key="fallback-smoked-teak"
            color="#5c422f"
            roughness={0.5}
            metalness={0.02}
            clearcoat={0.25}
            clearcoatRoughness={0.32}
          />
        )}
      </mesh>

      {/* Pantulan cahaya alami jendela atelier menyapu halus permukaan kayu */}
      <mesh position={[1.45, 1.35, layers.tableZ - 0.002]} renderOrder={-12}>
        <planeGeometry args={[7.4, 3.6]} />
        <meshBasicMaterial map={assets.windowSheenTex} transparent depthWrite={false} toneMapped={false} />
      </mesh>

      {/* Garis bevel tepi belakang meja yang bertemu dinding studio */}
      <mesh position={[0, STUDIO_DESK.backEdgeY - 0.04, layers.backEdgeZ]} renderOrder={-11}>
        <planeGeometry args={[STUDIO_DESK.tableW, 0.085]} />
        <meshStandardMaterial color="#4a3425" roughness={0.55} depthWrite={false} />
      </mesh>

      {/* Ambient occlusion di pangkal pertemuan meja & dinding */}
      <mesh position={[0, STUDIO_DESK.backEdgeY - 0.44, layers.backShadowZ]} renderOrder={-10}>
        <planeGeometry args={[STUDIO_DESK.tableW, 0.84]} />
        <meshBasicMaterial map={assets.backShadowTex} transparent depthWrite={false} toneMapped={false} />
      </mesh>

      {/* Grommet kabel kuningan rendah di belakang MacBook Pro */}
      {showProps && (
        <group position={[-3.22, 2.26, DESK_TOP_Z - 0.007]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} receiveShadow>
            <cylinderGeometry args={[0.17, 0.175, 0.012, 32]} />
            <meshStandardMaterial color="#b6955b" roughness={0.32} metalness={0.82} />
          </mesh>
          <mesh position={[0, 0, 0.007]}>
            <circleGeometry args={[0.132, 28]} />
            <meshStandardMaterial color="#191b1f" roughness={0.78} />
          </mesh>
          <mesh position={[0, 0.02, 0.0085]}>
            <planeGeometry args={[0.14, 0.036]} />
            <meshBasicMaterial color="#0b0c0e" />
          </mesh>
        </group>
      )}

      {/* Bayangan kontak tipis di bawah desk mat */}
      <mesh position={[STUDIO_DESK.matX + 0.03, STUDIO_DESK.matY - 0.04, layers.tableZ - 0.001]} renderOrder={-9}>
        <planeGeometry args={[STUDIO_DESK.matW + 0.44, STUDIO_DESK.matH + 0.44]} />
        <meshBasicMaterial map={assets.matAoTex} transparent depthWrite={false} toneMapped={false} />
      </mesh>

      {/* Alas meja kulit full-grain charcoal ber-bevel dengan jahitan pelana & tab teal */}
      <mesh
        position={[STUDIO_DESK.matX, STUDIO_DESK.matY, DESK_TOP_Z - 0.016]}
        geometry={assets.matGeo}
        castShadow
        receiveShadow
        renderOrder={-8}
      >
        <meshPhysicalMaterial
          map={assets.matTex.map}
          bumpMap={assets.matTex.bumpMap}
          bumpScale={0.014}
          roughness={0.66}
          metalness={0.0}
          clearcoat={0.08}
          clearcoatRoughness={0.55}
        />
      </mesh>

      {/* Prop sudut meja (disembunyikan pada viewport mobile) */}
      {showProps && (
        <>
          <MacBookPro3D />
          <DeskRightProps3D />
        </>
      )}
    </group>
  );
}
