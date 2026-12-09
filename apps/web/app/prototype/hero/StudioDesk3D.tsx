"use client";

// THROWAWAY PROTOTYPE — Meja kerja studio horizontal selebar ruang dengan tepi belakang sejajar horizon,
// material PBR, desk mat matte, laptop terbuka realistis, dan cangkir kopi keramik berongga.

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { createDeskWoodTexture } from "@/components/sealed-hero/three/deskSurface";
import { createRoundedRectShape } from "@/components/sealed-hero/three/paperMaterial";
import { PROTO_DESK_TOP_Z, type HeroVariantId } from "./prototypeHeroTheme";

type DeskPalette = {
  tableTop: string;
  tableBackEdge: string;
  tableFrontLip: string;
  wallShadowTint: string;
  grain: string;
  grainHighlight: string;
  grainOpacity: number;
  grainRepeat: readonly [number, number];
  matFill: string;
  matBorder: string;
  /** Meja membentang lebar kiri-ke-kanan seperti meja ruang kerja nyata, bukan papan kecil mengambang. */
  tableW: number;
  tableH: number;
  /** Y tepi belakang meja yang bertemu dinding studio (garis horizon datar). */
  backEdgeY: number;
  matW: number;
  matH: number;
  matX: number;
  matY: number;
  laptopPos: readonly [number, number];
  laptopRotZ: number;
  laptopScale: number;
  mugPos: readonly [number, number];
  mugScale: number;
};

const DESK_STYLE: Record<HeroVariantId, DeskPalette> = {
  A: {
    tableTop: "#faf8f4",
    tableBackEdge: "#e2ddd4",
    tableFrontLip: "#d4cdc2",
    wallShadowTint: "#94a3a0",
    grain: "#c5b9a8",
    grainHighlight: "#ffffff",
    grainOpacity: 0.3,
    grainRepeat: [9, 4.2],
    matFill: "#e6f4f2",
    matBorder: "#bde0da",
    tableW: 24,
    tableH: 9.6,
    backEdgeY: 2.75,
    matW: 5.6,
    matH: 3.35,
    matX: 0,
    matY: 0.85,
    laptopPos: [-3.9, 1.35],
    laptopRotZ: -0.22,
    laptopScale: 0.9,
    mugPos: [3.4, 1.48],
    mugScale: 1,
  },
  B: {
    tableTop: "#f9fafb",
    tableBackEdge: "#dde2e8",
    tableFrontLip: "#cbd3dc",
    wallShadowTint: "#8c9fa0",
    grain: "#cbd2dc",
    grainHighlight: "#ffffff",
    grainOpacity: 0.18,
    grainRepeat: [10, 4.5],
    matFill: "#e2f4f1",
    matBorder: "#b4e1d9",
    tableW: 24,
    tableH: 9.6,
    backEdgeY: 2.65,
    matW: 4.5,
    matH: 3.1,
    matX: 0,
    matY: 0.85,
    laptopPos: [-2.72, 1.42],
    laptopRotZ: -0.22,
    laptopScale: 0.74,
    mugPos: [2.52, 1.48],
    mugScale: 0.9,
  },
  C: {
    tableTop: "#f3ede3",
    tableBackEdge: "#ddd3c2",
    tableFrontLip: "#cbbda8",
    wallShadowTint: "#9b9385",
    grain: "#b8a68d",
    grainHighlight: "#fffcf7",
    grainOpacity: 0.26,
    grainRepeat: [10, 4.5],
    matFill: "#e9f5f3",
    matBorder: "#bde0da",
    tableW: 24,
    tableH: 9.6,
    backEdgeY: 2.58,
    matW: 5.6,
    matH: 3.25,
    matX: 0,
    matY: 0.85,
    laptopPos: [-3.52, 1.42],
    laptopRotZ: -0.2,
    laptopScale: 0.8,
    mugPos: [3.45, 1.48],
    mugScale: 0.98,
  },
};

/** Tekstur layar laptop abstrak minimalis ala SealedDeskArtwork.tsx (tanpa teks kecil). */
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

function MinimalLaptopProp({
  position,
  rotZ,
  scale = 1,
}: {
  position: readonly [number, number];
  rotZ: number;
  scale?: number;
}) {
  const assets = useMemo(() => {
    const baseW = 2.25;
    const baseD = 1.56;
    const baseH = 0.055;
    const lidW = 2.2;
    const lidH = 1.42;
    const lidT = 0.036;

    const baseGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(baseW, baseD, 0.09), {
      depth: baseH,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
      curveSegments: 8,
    });
    const lidGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(lidW, lidH, 0.08), {
      depth: lidT,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
      curveSegments: 8,
    });
    lidGeo.translate(0, lidH / 2, -lidT / 2);

    const screenTex = createLaptopScreenTexture();
    const keyboardTex = createKeyboardTexture();
    return { baseGeo, lidGeo, screenTex, keyboardTex, baseW, baseD, baseH, lidW, lidH, lidT };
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
    <group position={[position[0], position[1], PROTO_DESK_TOP_Z + 0.012]} rotation={[0, 0, rotZ]} scale={scale}>
      <mesh geometry={assets.baseGeo} castShadow receiveShadow>
        <meshStandardMaterial color="#e2e4ea" roughness={0.34} metalness={0.32} />
      </mesh>
      <mesh position={[0, 0.14, assets.baseH + 0.014]} receiveShadow>
        <planeGeometry args={[assets.baseW - 0.34, 0.74]} />
        <meshStandardMaterial map={assets.keyboardTex} roughness={0.75} metalness={0.05} />
      </mesh>
      <mesh position={[0, -0.44, assets.baseH + 0.014]} receiveShadow>
        <planeGeometry args={[0.72, 0.42]} />
        <meshStandardMaterial color="#d4d7df" roughness={0.38} metalness={0.22} />
      </mesh>
      <mesh position={[0, assets.baseD / 2 - 0.05, assets.baseH + 0.02]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.022, 0.022, 1.45, 16]} />
        <meshStandardMaterial color="#2a2c30" roughness={0.45} metalness={0.35} />
      </mesh>
      {/* Layar berdiri terbuka ke atas (+Z) sudut 104° menghadap pembaca di depan meja horizontal */}
      <group position={[0, assets.baseD / 2 - 0.04, assets.baseH + 0.02]} rotation={[Math.PI * 0.42, 0, 0]}>
        <mesh geometry={assets.lidGeo} castShadow receiveShadow>
          <meshStandardMaterial color="#1d1d1f" roughness={0.3} metalness={0.25} />
        </mesh>
        <mesh position={[0, assets.lidH / 2, assets.lidT / 2 + 0.01]}>
          <planeGeometry args={[assets.lidW - 0.14, assets.lidH - 0.14]} />
          <meshBasicMaterial map={assets.screenTex} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

function CoffeeMugProp({
  position,
  scale = 1,
}: {
  position: readonly [number, number];
  scale?: number;
}) {
  const geometries = useMemo(() => {
    const cupProfile: Array<[number, number]> = [
      [0.0, 0.025],
      [0.24, 0.025],
      [0.29, 0.05],
      [0.33, 0.18],
      [0.355, 0.38],
      [0.36, 0.44],
      [0.34, 0.455],
      [0.315, 0.44],
      [0.295, 0.16],
      [0.24, 0.08],
      [0.0, 0.08],
    ];
    const cupGeo = new THREE.LatheGeometry(
      cupProfile.map(([r, y]) => new THREE.Vector2(r, y)),
      48,
    );
    cupGeo.rotateX(Math.PI / 2);

    const saucerProfile: Array<[number, number]> = [
      [0.0, 0.0],
      [0.32, 0.0],
      [0.44, 0.012],
      [0.54, 0.042],
      [0.55, 0.052],
      [0.525, 0.056],
      [0.42, 0.028],
      [0.28, 0.022],
      [0.0, 0.022],
    ];
    const saucerGeo = new THREE.LatheGeometry(
      saucerProfile.map(([r, y]) => new THREE.Vector2(r, y)),
      48,
    );
    saucerGeo.rotateX(Math.PI / 2);

    return { cupGeo, saucerGeo };
  }, []);

  useEffect(() => {
    return () => {
      geometries.cupGeo.dispose();
      geometries.saucerGeo.dispose();
    };
  }, [geometries]);

  return (
    <group position={[position[0], position[1], PROTO_DESK_TOP_Z]} scale={scale}>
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
 * Permukaan meja kerja studio horizontal selebar layar (`tableW = 24`) dengan tepi belakang datar
 * yang bertemu dinding studio, desk mat matte, dan prop desktop.
 */
export default function StudioDesk3D({
  variantId,
  showProps,
}: {
  variantId: HeroVariantId;
  showProps: boolean;
}) {
  const style = DESK_STYLE[variantId];
  const tableCenterY = style.backEdgeY - style.tableH / 2;

  const woodTex = useMemo(() => {
    const tex = createDeskWoodTexture({ grain: style.grain, highlight: style.grainHighlight });
    tex.repeat.set(style.grainRepeat[0], style.grainRepeat[1]);
    return tex;
  }, [style.grain, style.grainHighlight, style.grainRepeat]);

  const backShadowTex = useMemo(() => createBackHorizonShadowTexture(), []);

  useEffect(() => {
    return () => {
      woodTex.dispose();
      backShadowTex.dispose();
    };
  }, [woodTex, backShadowTex]);

  const shapes = useMemo(() => {
    const matGeo = new THREE.ShapeGeometry(createRoundedRectShape(style.matW, style.matH, 0.16), 10);
    const matBorderGeo = new THREE.ShapeGeometry(
      createRoundedRectShape(style.matW + 0.05, style.matH + 0.05, 0.18),
      10,
    );
    return { matGeo, matBorderGeo };
  }, [style.matW, style.matH]);

  useEffect(() => {
    return () => {
      for (const g of Object.values(shapes)) g.dispose();
    };
  }, [shapes]);

  return (
    <group>
      {/* Permukaan utama meja horizontal penuh selebar ruang */}
      <mesh position={[0, tableCenterY, PROTO_DESK_TOP_Z - 0.012]} renderOrder={-13}>
        <planeGeometry args={[style.tableW, style.tableH]} />
        <meshStandardMaterial color={style.tableTop} roughness={0.74} metalness={0.01} depthWrite={false} />
      </mesh>

      {/* Overlay tekstur serat kayu prosedural halus */}
      <mesh position={[0, tableCenterY, PROTO_DESK_TOP_Z - 0.01]} renderOrder={-12}>
        <planeGeometry args={[style.tableW, style.tableH]} />
        <meshBasicMaterial
          map={woodTex}
          transparent
          opacity={style.grainOpacity}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Garis bevel tepi belakang meja yang bertemu dinding studio (100% horizontal) */}
      <mesh position={[0, style.backEdgeY - 0.04, PROTO_DESK_TOP_Z - 0.008]} renderOrder={-11}>
        <planeGeometry args={[style.tableW, 0.08]} />
        <meshStandardMaterial color={style.tableBackEdge} roughness={0.62} depthWrite={false} />
      </mesh>

      {/* Ambient occlusion halus di pangkal pertemuan meja & dinding agar terasa menapak nyata */}
      <mesh position={[0, style.backEdgeY - 0.42, PROTO_DESK_TOP_Z - 0.007]} renderOrder={-10}>
        <planeGeometry args={[style.tableW, 0.72]} />
        <meshBasicMaterial map={backShadowTex} transparent depthWrite={false} toneMapped={false} />
      </mesh>

      {/* Pinggiran desk mat */}
      <mesh
        position={[style.matX, style.matY, PROTO_DESK_TOP_Z - 0.005]}
        geometry={shapes.matBorderGeo}
        renderOrder={-9}
      >
        <meshStandardMaterial color={style.matBorder} roughness={0.84} depthWrite={false} />
      </mesh>

      {/* Alas meja (desk mat) matte PBR */}
      <mesh
        position={[style.matX, style.matY, PROTO_DESK_TOP_Z - 0.002]}
        geometry={shapes.matGeo}
        renderOrder={-8}
      >
        <meshStandardMaterial color={style.matFill} roughness={0.86} metalness={0.0} depthWrite={false} />
      </mesh>

      {/* Prop sudut meja (desktop >= 768px saja) */}
      {showProps && (
        <>
          <MinimalLaptopProp position={style.laptopPos} rotZ={style.laptopRotZ} scale={style.laptopScale} />
          <CoffeeMugProp position={style.mugPos} scale={style.mugScale} />
        </>
      )}
    </group>
  );
}
