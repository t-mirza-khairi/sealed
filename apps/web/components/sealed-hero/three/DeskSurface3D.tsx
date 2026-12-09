"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import {
  DESK_TOP_Z,
  STUDIO_DESK,
  createCoffeeMugGeometries,
  createDeskMatGeometries,
  createDeskWoodTexture,
  createLaptopGeometries,
} from "./deskSurface";

/** Tekstur layar laptop abstrak minimalis bertema Sealed (tanpa teks kecil). */
function createLaptopScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 512, 320);
    grad.addColorStop(0, "#fbfbfd");
    grad.addColorStop(1, "#eaf7f5");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 320);

    // Top bar
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(22, 20, 468, 38);
    ctx.strokeStyle = "#e5e5ea";
    ctx.lineWidth = 2;
    ctx.strokeRect(22, 20, 468, 38);

    // Emblem dua setengah lingkaran teal + gelap
    ctx.fillStyle = "#4ad0be";
    ctx.beginPath();
    ctx.arc(44, 39, 9, Math.PI * 0.5, Math.PI * 1.5);
    ctx.fill();
    ctx.fillStyle = "#1d1d1f";
    ctx.beginPath();
    ctx.arc(48, 39, 9, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.fill();

    ctx.fillStyle = "#1d1d1f";
    ctx.globalAlpha = 0.72;
    ctx.fillRect(66, 33, 88, 11);
    ctx.globalAlpha = 1;

    ctx.fillStyle = "#d9f4f0";
    ctx.beginPath();
    ctx.roundRect(394, 29, 80, 20, 10);
    ctx.fill();
    ctx.fillStyle = "#158477";
    ctx.fillRect(410, 36, 48, 6);

    // Preview canvas kiri
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(22, 74, 304, 222, 10);
    ctx.fill();
    ctx.strokeStyle = "#d2d2d7";
    ctx.stroke();

    ctx.fillStyle = "rgba(74, 208, 190, 0.18)";
    ctx.beginPath();
    ctx.arc(154, 185, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#4ad0be";
    ctx.beginPath();
    ctx.arc(146, 175, 34, Math.PI * 0.5, Math.PI * 1.5);
    ctx.fill();
    ctx.fillStyle = "#1d1d1f";
    ctx.beginPath();
    ctx.arc(162, 195, 34, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.fill();

    // Pin Permintaan merah
    ctx.fillStyle = "#b3261e";
    ctx.beginPath();
    ctx.arc(252, 140, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(249, 134, 6, 12);

    // Sidebar kanan
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(342, 74, 148, 104, 10);
    ctx.fill();
    ctx.strokeStyle = "#e5e5ea";
    ctx.stroke();
    ctx.fillStyle = "#1d1d1f";
    ctx.globalAlpha = 0.65;
    ctx.fillRect(358, 92, 86, 10);
    ctx.globalAlpha = 0.28;
    ctx.fillRect(358, 114, 114, 8);
    ctx.fillRect(358, 132, 92, 8);
    ctx.fillRect(358, 150, 74, 8);
    ctx.globalAlpha = 1;

    ctx.fillStyle = "#158477";
    ctx.beginPath();
    ctx.roundRect(342, 194, 148, 44, 22);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.globalAlpha = 0.92;
    ctx.fillRect(378, 212, 76, 8);
    ctx.globalAlpha = 1;

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(342, 252, 148, 44, 22);
    ctx.fill();
    ctx.strokeStyle = "#d2d2d7";
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Tekstur kisi keyboard minimalis berbaris rapi. */
function createKeyboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 200;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#cfd2d9";
    ctx.fillRect(0, 0, 512, 200);
    const rows = [14, 14, 13, 12, 8];
    const padX = 12;
    const padY = 12;
    const rowH = (200 - padY * 2 - 4 * 8) / 5;
    for (let r = 0; r < rows.length; r++) {
      const cols = rows[r];
      const y = padY + r * (rowH + 8);
      const totalW = 512 - padX * 2;
      const gap = 6;
      const keyW = (totalW - (cols - 1) * gap) / cols;
      for (let c = 0; c < cols; c++) {
        const x = padX + c * (keyW + gap);
        ctx.fillStyle = "#26282c";
        ctx.beginPath();
        ctx.roundRect(x, y, keyW, rowH, 4);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Tekstur gradasi ambient occlusion tipis di sepanjang tepi belakang meja agar menyatu alami dengan dinding. */
function createBackHorizonShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, "rgba(29, 29, 31, 0.14)");
    grad.addColorStop(0.28, "rgba(29, 29, 31, 0.05)");
    grad.addColorStop(1, "rgba(29, 29, 31, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function MinimalLaptopProp() {
  const { pos, rotZ, scale, baseW, baseD, baseH, lidW, lidH, lidT, zOffset } = STUDIO_DESK.laptop;

  const assets = useMemo(() => {
    const { baseGeo, lidGeo } = createLaptopGeometries();
    const screenTex = createLaptopScreenTexture();
    const keyboardTex = createKeyboardTexture();
    return { baseGeo, lidGeo, screenTex, keyboardTex };
  }, []);

  useEffect(() => {
    return () => {
      assets.baseGeo.dispose();
      assets.lidGeo.dispose();
      assets.screenTex.dispose();
      assets.keyboardTex.dispose();
    };
  }, [assets]);

  return (
    <group position={[pos[0], pos[1], DESK_TOP_Z + zOffset]} rotation={[0, 0, rotZ]} scale={scale}>
      <mesh geometry={assets.baseGeo} castShadow receiveShadow>
        <meshStandardMaterial color="#e2e4ea" roughness={0.34} metalness={0.32} />
      </mesh>
      <mesh position={[0, 0.14, baseH + 0.014]} receiveShadow>
        <planeGeometry args={[baseW - 0.34, 0.74]} />
        <meshStandardMaterial map={assets.keyboardTex} roughness={0.75} metalness={0.05} />
      </mesh>
      <mesh position={[0, -0.44, baseH + 0.014]} receiveShadow>
        <planeGeometry args={[0.72, 0.42]} />
        <meshStandardMaterial color="#d4d7df" roughness={0.38} metalness={0.22} />
      </mesh>
      <mesh position={[0, baseD / 2 - 0.05, baseH + 0.02]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.022, 0.022, 1.45, 16]} />
        <meshStandardMaterial color="#2a2c30" roughness={0.45} metalness={0.35} />
      </mesh>
      {/* Layar berdiri terbuka ke atas (+Z) sudut 104° menghadap pembaca di depan meja horizontal */}
      <group position={[0, baseD / 2 - 0.04, baseH + 0.02]} rotation={[Math.PI * 0.42, 0, 0]}>
        <mesh geometry={assets.lidGeo} castShadow receiveShadow>
          <meshStandardMaterial color="#1d1d1f" roughness={0.3} metalness={0.25} />
        </mesh>
        <mesh position={[0, lidH / 2, lidT / 2 + 0.01]}>
          <planeGeometry args={[lidW - 0.14, lidH - 0.14]} />
          <meshBasicMaterial map={assets.screenTex} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

function CoffeeMugProp() {
  const { pos, scale } = STUDIO_DESK.mug;
  const geometries = useMemo(() => createCoffeeMugGeometries(), []);

  useEffect(() => {
    return () => {
      geometries.cupGeo.dispose();
      geometries.saucerGeo.dispose();
    };
  }, [geometries]);

  return (
    <group position={[pos[0], pos[1], DESK_TOP_Z]} scale={scale}>
      <mesh geometry={geometries.saucerGeo} castShadow receiveShadow>
        <meshPhysicalMaterial color="#f5f5f3" roughness={0.22} clearcoat={0.7} clearcoatRoughness={0.14} />
      </mesh>
      <mesh geometry={geometries.cupGeo} castShadow receiveShadow>
        <meshPhysicalMaterial color="#fcfcfa" roughness={0.18} clearcoat={0.85} clearcoatRoughness={0.1} />
      </mesh>
      {/* Aksen pita teal tipis di pangkal cangkir */}
      <mesh position={[0, 0, 0.085]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.316, 0.298, 0.04, 40, 1, true]} />
        <meshStandardMaterial color="#4ad0be" roughness={0.28} />
      </mesh>
      {/* Espresso + crema di dalam rongga cangkir */}
      <mesh position={[0, 0, 0.37]}>
        <circleGeometry args={[0.312, 40]} />
        <meshPhysicalMaterial color="#2a160b" roughness={0.08} clearcoat={0.95} clearcoatRoughness={0.06} />
      </mesh>
      <mesh position={[0, 0, 0.372]}>
        <ringGeometry args={[0.23, 0.308, 40]} />
        <meshStandardMaterial color="#9c6638" roughness={0.35} transparent opacity={0.62} />
      </mesh>
      <mesh position={[0.355, -0.02, 0.26]} rotation={[Math.PI / 2, 0, -Math.PI / 2]} castShadow>
        <torusGeometry args={[0.125, 0.03, 18, 32, Math.PI]} />
        <meshPhysicalMaterial color="#fcfcfa" roughness={0.18} clearcoat={0.85} clearcoatRoughness={0.1} />
      </mesh>
    </group>
  );
}

/**
 * Permukaan meja kerja studio horizontal selebar ruang (`24 × 9.6`) dengan tepi belakang datar,
 * desk mat mint matte, serta prop laptop dan cangkir keramik (desktop saja).
 * Selalu dipasang di luar grup angkat cerita sehingga tidak pernah terangkat atau miring sepanjang scroll.
 */
export default function DeskSurface3D({ showProps = true }: { showProps?: boolean }) {
  const woodTex = useMemo(() => {
    const tex = createDeskWoodTexture({ grain: STUDIO_DESK.grain, highlight: STUDIO_DESK.grainHighlight });
    tex.repeat.set(STUDIO_DESK.grainRepeat[0], STUDIO_DESK.grainRepeat[1]);
    return tex;
  }, []);

  const backShadowTex = useMemo(() => createBackHorizonShadowTexture(), []);
  const matShapes = useMemo(() => createDeskMatGeometries(), []);

  useEffect(() => {
    return () => {
      woodTex.dispose();
      backShadowTex.dispose();
      matShapes.matGeo.dispose();
      matShapes.matBorderGeo.dispose();
    };
  }, [woodTex, backShadowTex, matShapes]);

  const { layers } = STUDIO_DESK;

  return (
    <group>
      {/* Permukaan utama meja horizontal penuh selebar ruang */}
      <mesh position={[0, STUDIO_DESK.tableCenterY, layers.tableZ]} renderOrder={-13}>
        <planeGeometry args={[STUDIO_DESK.tableW, STUDIO_DESK.tableH]} />
        <meshStandardMaterial color={STUDIO_DESK.tableTop} roughness={0.74} metalness={0.01} depthWrite={false} />
      </mesh>

      {/* Overlay tekstur serat kayu prosedural halus */}
      <mesh position={[0, STUDIO_DESK.tableCenterY, layers.grainZ]} renderOrder={-12}>
        <planeGeometry args={[STUDIO_DESK.tableW, STUDIO_DESK.tableH]} />
        <meshBasicMaterial
          map={woodTex}
          transparent
          opacity={STUDIO_DESK.grainOpacity}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Garis bevel tepi belakang meja yang bertemu dinding studio (100% horizontal) */}
      <mesh position={[0, STUDIO_DESK.backEdgeY - 0.04, layers.backEdgeZ]} renderOrder={-11}>
        <planeGeometry args={[STUDIO_DESK.tableW, 0.08]} />
        <meshStandardMaterial color={STUDIO_DESK.tableBackEdge} roughness={0.62} depthWrite={false} />
      </mesh>

      {/* Ambient occlusion halus di pangkal pertemuan meja & dinding */}
      <mesh position={[0, STUDIO_DESK.backEdgeY - 0.42, layers.backShadowZ]} renderOrder={-10}>
        <planeGeometry args={[STUDIO_DESK.tableW, 0.72]} />
        <meshBasicMaterial map={backShadowTex} transparent depthWrite={false} toneMapped={false} />
      </mesh>

      {/* Pinggiran desk mat */}
      <mesh position={[STUDIO_DESK.matX, STUDIO_DESK.matY, layers.matBorderZ]} geometry={matShapes.matBorderGeo} renderOrder={-9}>
        <meshStandardMaterial color={STUDIO_DESK.matBorder} roughness={0.84} depthWrite={false} />
      </mesh>

      {/* Alas meja (desk mat) mint matte */}
      <mesh position={[STUDIO_DESK.matX, STUDIO_DESK.matY, layers.matZ]} geometry={matShapes.matGeo} renderOrder={-8}>
        <meshStandardMaterial color={STUDIO_DESK.matFill} roughness={0.86} metalness={0.0} depthWrite={false} />
      </mesh>

      {/* Prop sudut meja (disembunyikan pada viewport mobile) */}
      {showProps && (
        <>
          <MinimalLaptopProp />
          <CoffeeMugProp />
        </>
      )}
    </group>
  );
}
