"use client";

import { useEffect, useMemo, useState } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { DESK_TOP_Z, STUDIO_DESK } from "./deskSurface";
import {
  CREAM_WALL_PAINT,
  OUTDOOR_PHOTO_PLANE,
  STUDIO_WALL_BOUNDS,
  STUDIO_WINDOW_OPENING,
  computeStudioWallSlabs,
  generateCreamPaintTextureData,
} from "./studioBackdrop";

/**
 * Tekstur cat dinding krem linen realistis berbasis multi-octave fractal noise (fBm):
 * sapuan vertikal roller cat + gelombang halus plesteran + pori kulit jeruk eggshell.
 */
function createCreamPaintTextures(): {
  map: THREE.DataTexture;
  bumpMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
} {
  const S = 512;
  const { color, bump, roughness } = generateCreamPaintTextureData(S);

  const makeTex = (data: Uint8Array, isColor: boolean) => {
    const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3.2 * CREAM_WALL_PAINT.rollerStretch, 2.2);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: makeTex(color, true),
    bumpMap: makeTex(bump, false),
    roughnessMap: makeTex(roughness, false),
  };
}

/** Gradasi AO tepi meja & sapuan cahaya pagi hangat dari jendela ke dinding kiri. */
function createWallAtmosphereTexture(): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;

  const vert = ctx.createLinearGradient(0, H, 0, 0);
  vert.addColorStop(0, "rgba(24, 22, 18, 0.24)");
  vert.addColorStop(0.14, "rgba(24, 22, 18, 0.07)");
  vert.addColorStop(0.45, "rgba(255, 255, 255, 0)");
  vert.addColorStop(0.86, "rgba(24, 22, 18, 0.05)");
  vert.addColorStop(1, "rgba(24, 22, 18, 0.16)");
  ctx.fillStyle = vert;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.filter = "blur(20px)";
  const shaft = ctx.createLinearGradient(W * 0.54, H * 0.18, W * 0.18, H * 0.94);
  shaft.addColorStop(0, "rgba(255, 248, 232, 0.28)");
  shaft.addColorStop(0.55, "rgba(255, 248, 232, 0.11)");
  shaft.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = shaft;
  ctx.beginPath();
  ctx.moveTo(W * 0.48, H * 0.22);
  ctx.lineTo(W * 0.58, H * 0.22);
  ctx.lineTo(W * 0.34, H * 0.96);
  ctx.lineTo(W * 0.16, H * 0.96);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Tekstur tirai linen tipis berlipat vertikal lembut. */
function createSheerLinenTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 512;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;

  for (let x = 0; x < W; x++) {
    const fold = 0.5 + 0.5 * Math.sin((x / W) * Math.PI * 10);
    const alpha = 0.22 + fold * 0.52;
    const shade = Math.round(234 + fold * 21);
    ctx.fillStyle = `rgba(${shade}, ${shade + 1}, ${Math.min(255, shade + 2)}, ${alpha})`;
    ctx.fillRect(x, 0, 1, H);
  }
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  for (let y = 0; y < H; y += 3) {
    ctx.fillRect(0, y, W, 1);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Bayangan kontak linier lembut di bawah ambang jendela. */
function createLinearShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, "rgba(24, 20, 16, 0.32)");
  grad.addColorStop(0.35, "rgba(24, 20, 16, 0.12)");
  grad.addColorStop(1, "rgba(24, 20, 16, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

const WIN = STUDIO_WINDOW_OPENING;
const WIN_W = WIN.right - WIN.left;
const WIN_H = WIN.top - WIN.bottom;
const WIN_CX = (WIN.left + WIN.right) / 2;
const WIN_CY = (WIN.bottom + WIN.top) / 2;
const REVEAL_DEPTH = 0.36;
const WALL_SLABS = computeStudioWallSlabs(STUDIO_WALL_BOUNDS, WIN);
const LEFT_SLAB = WALL_SLABS[0]!;

/**
 * Dinding atelier bercat krem linen realistis (fBm roller-stipple PBR) dengan jendela baja matte 3x3,
 * tirai linen tipis, dan foto pemandangan skyline pagi berparalaks kedalaman 3D.
 */
export default function StudioBackdrop3D() {
  const invalidate = useThree((s) => s.invalidate);
  const [outdoorTex, setOutdoorTex] = useState<THREE.Texture | null>(null);

  const assets = useMemo(() => {
    return {
      paint: createCreamPaintTextures(),
      wallAtmo: createWallAtmosphereTexture(),
      linearAo: createLinearShadowTexture(),
      linen: createSheerLinenTexture(),
    };
  }, []);

  useEffect(() => {
    return () => {
      assets.paint.map.dispose();
      assets.paint.bumpMap.dispose();
      assets.paint.roughnessMap.dispose();
      assets.wallAtmo.dispose();
      assets.linearAo.dispose();
      assets.linen.dispose();
    };
  }, [assets]);

  useEffect(() => {
    let active = true;
    let loaded: THREE.Texture | null = null;
    new THREE.TextureLoader().load("/hero/window-atelier.jpg", (tex) => {
      if (!active) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      tex.needsUpdate = true;
      loaded = tex;
      setOutdoorTex(tex);
      invalidate();
    });
    return () => {
      active = false;
      loaded?.dispose();
    };
  }, [invalidate]);

  return (
    <group position={[0, STUDIO_DESK.backEdgeY + 0.04, DESK_TOP_Z]} rotation={[Math.PI / 2, 0, 0]}>
      {/* 4 bidang dinding cat krem linen realistis (fBm roller stipple PBR) */}
      {WALL_SLABS.map((slab) => (
        <mesh key={slab.id} position={[slab.cx, slab.cy, 0]} receiveShadow>
          <planeGeometry args={[slab.width, slab.height]} />
          <meshStandardMaterial
            map={assets.paint.map}
            bumpMap={assets.paint.bumpMap}
            bumpScale={CREAM_WALL_PAINT.bumpScale}
            roughnessMap={assets.paint.roughnessMap}
            roughness={CREAM_WALL_PAINT.roughness}
          />
        </mesh>
      ))}

      {/* Lapisan atmosfer cahaya jendela & contact AO */}
      <mesh position={[LEFT_SLAB.cx, 2.2, 0.004]}>
        <planeGeometry args={[LEFT_SLAB.width, 4.6]} />
        <meshBasicMaterial map={assets.wallAtmo} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[WIN_CX, WIN.bottom - 0.22, 0.006]}>
        <planeGeometry args={[WIN_W + 0.36, 0.44]} />
        <meshBasicMaterial map={assets.linearAo} transparent depthWrite={false} toneMapped={false} />
      </mesh>

      {/* Plin dinding rendah di pertemuan meja */}
      <mesh position={[0, 0.07, 0.014]} receiveShadow>
        <boxGeometry args={[28, 0.14, 0.028]} />
        <meshStandardMaterial color={CREAM_WALL_PAINT.baseboardColor} roughness={0.72} />
      </mesh>

      {/* Kedalaman kusen dinding */}
      <mesh position={[WIN.left, WIN_CY, -REVEAL_DEPTH / 2]} receiveShadow>
        <boxGeometry args={[0.04, WIN_H + 0.04, REVEAL_DEPTH]} />
        <meshStandardMaterial color={CREAM_WALL_PAINT.revealColor} roughness={0.9} />
      </mesh>
      <mesh position={[WIN.right, WIN_CY, -REVEAL_DEPTH / 2]} receiveShadow>
        <boxGeometry args={[0.04, WIN_H + 0.04, REVEAL_DEPTH]} />
        <meshStandardMaterial color={CREAM_WALL_PAINT.revealColor} roughness={0.9} />
      </mesh>
      <mesh position={[WIN_CX, WIN.top, -REVEAL_DEPTH / 2]} receiveShadow>
        <boxGeometry args={[WIN_W + 0.06, 0.04, REVEAL_DEPTH]} />
        <meshStandardMaterial color={CREAM_WALL_PAINT.soffitColor} roughness={0.9} />
      </mesh>

      {/* Ambang batu kapur hangat minimalis */}
      <mesh position={[WIN_CX, WIN.bottom - 0.02, 0.03]} receiveShadow>
        <boxGeometry args={[WIN_W + 0.24, 0.072, 0.44]} />
        <meshStandardMaterial color={CREAM_WALL_PAINT.sillColor} roughness={0.58} />
      </mesh>

      {/* Rangka baja hitam matte 3x3 loft */}
      <mesh position={[WIN_CX, WIN.bottom + 0.03, -0.2]}>
        <boxGeometry args={[WIN_W, 0.06, 0.085]} />
        <meshStandardMaterial color="#202328" roughness={0.34} metalness={0.62} />
      </mesh>
      <mesh position={[WIN.left + 0.032, WIN_CY, -0.2]}>
        <boxGeometry args={[0.064, WIN_H, 0.085]} />
        <meshStandardMaterial color="#202328" roughness={0.34} metalness={0.62} />
      </mesh>
      <mesh position={[WIN.right - 0.032, WIN_CY, -0.2]}>
        <boxGeometry args={[0.064, WIN_H, 0.085]} />
        <meshStandardMaterial color="#202328" roughness={0.34} metalness={0.62} />
      </mesh>
      <mesh position={[WIN.left + WIN_W / 3, WIN_CY, -0.195]}>
        <boxGeometry args={[0.042, WIN_H, 0.07]} />
        <meshStandardMaterial color="#202328" roughness={0.34} metalness={0.62} />
      </mesh>
      <mesh position={[WIN.left + (WIN_W * 2) / 3, WIN_CY, -0.195]}>
        <boxGeometry args={[0.042, WIN_H, 0.07]} />
        <meshStandardMaterial color="#202328" roughness={0.34} metalness={0.62} />
      </mesh>
      <mesh position={[WIN_CX, WIN.bottom + 1.24, -0.195]}>
        <boxGeometry args={[WIN_W - 0.06, 0.042, 0.07]} />
        <meshStandardMaterial color="#202328" roughness={0.34} metalness={0.62} />
      </mesh>
      <mesh position={[WIN_CX, WIN.bottom + 2.48, -0.195]}>
        <boxGeometry args={[WIN_W - 0.06, 0.042, 0.07]} />
        <meshStandardMaterial color="#202328" roughness={0.34} metalness={0.62} />
      </mesh>

      {/* Tirai linen tipis berlipat di sisi kanan */}
      <mesh position={[WIN.right - 0.22, WIN_CY, 0.09]}>
        <planeGeometry args={[0.92, WIN_H + 0.15]} />
        <meshStandardMaterial map={assets.linen} transparent roughness={0.94} depthWrite={false} />
      </mesh>

      {/* Kaca jendela realistis + pantulan halus */}
      <mesh position={[WIN_CX, WIN_CY, -0.25]}>
        <planeGeometry args={[WIN_W - 0.08, WIN_H - 0.08]} />
        <meshPhysicalMaterial
          color="#f2f8fc"
          transparent
          opacity={0.09}
          roughness={0.04}
          metalness={0.05}
          clearcoat={1}
          clearcoatRoughness={0.04}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[WIN_CX - WIN_W * 0.18, WIN_CY + 0.1, -0.242]} rotation={[0, 0, -0.42]}>
        <planeGeometry args={[0.42, WIN_H * 1.2]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.07} depthWrite={false} toneMapped={false} />
      </mesh>

      {/* Foto pemandangan luar nyata dengan kedalaman paralaks 3D (diselaraskan dengan sudut pandang 52° kamera) */}
      <mesh position={[OUTDOOR_PHOTO_PLANE.cx, OUTDOOR_PHOTO_PLANE.cy, OUTDOOR_PHOTO_PLANE.z]}>
        <planeGeometry args={[OUTDOOR_PHOTO_PLANE.width, OUTDOOR_PHOTO_PLANE.height]} />
        {outdoorTex ? (
          <meshBasicMaterial key="outdoor-loaded" map={outdoorTex} toneMapped={false} />
        ) : (
          <meshBasicMaterial key="outdoor-fallback" color="#d9e9f4" toneMapped={false} />
        )}
      </mesh>
    </group>
  );
}
