"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { DESK_TOP_Z, STUDIO_DESK, createCoffeeMugGeometries } from "./deskSurface";
import { createDesignerPenGeometries, createErgonomicHandleGeometry } from "./deskPropsGeometry";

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

function createContactShadowTexture(opacity = 0.36): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createRadialGradient(128, 128, 16, 128, 128, 122);
  grad.addColorStop(0, `rgba(16, 14, 12, ${opacity})`);
  grad.addColorStop(0.54, `rgba(16, 14, 12, ${opacity * 0.45})`);
  grad.addColorStop(1, "rgba(16, 14, 12, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/** Tekstur latte art tulip barista 512x512 dengan crema tiger-striping, micro-foam lembut, dan meniscus basah. */
function createBaristaCoffeeTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const S = 512;
  const cMap = document.createElement("canvas");
  cMap.width = S;
  cMap.height = S;
  const ctx = cMap.getContext("2d")!;

  const cBump = document.createElement("canvas");
  cBump.width = S;
  cBump.height = S;
  const bctx = cBump.getContext("2d")!;

  const rng = mulberry32(7717);

  const crema = ctx.createRadialGradient(256, 256, 24, 256, 256, 254);
  crema.addColorStop(0, "#9c6334");
  crema.addColorStop(0.52, "#7c461f");
  crema.addColorStop(0.82, "#512910");
  crema.addColorStop(0.94, "#361909");
  crema.addColorStop(1, "#210e04");
  ctx.fillStyle = crema;
  ctx.fillRect(0, 0, S, S);

  bctx.fillStyle = "#767676";
  bctx.fillRect(0, 0, S, S);

  ctx.save();
  ctx.filter = "blur(6px)";
  for (let i = 0; i < 65; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = 35 + rng() * 185;
    const x = 256 + Math.cos(angle) * dist;
    const y = 256 + Math.sin(angle) * dist;
    const r = 12 + rng() * 34;
    ctx.fillStyle = rng() > 0.45 ? "rgba(52, 24, 9, 0.28)" : "rgba(196, 140, 86, 0.24)";
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.45 + rng() * 0.4), angle, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const drawFoamBlob = (
    x: number,
    y: number,
    rx: number,
    ry: number,
    rot: number,
    alpha: number,
    blurPx: number,
  ) => {
    ctx.save();
    ctx.filter = `blur(${blurPx}px)`;
    ctx.translate(x, y);
    ctx.rotate(rot);
    const fg = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
    fg.addColorStop(0, `rgba(252, 245, 234, ${alpha})`);
    fg.addColorStop(0.68, `rgba(241, 226, 204, ${alpha * 0.84})`);
    fg.addColorStop(1, "rgba(196, 152, 108, 0)");
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    bctx.save();
    bctx.filter = `blur(${blurPx + 1}px)`;
    bctx.translate(x, y);
    bctx.rotate(rot);
    bctx.fillStyle = `rgba(218, 218, 218, ${alpha * 0.55})`;
    bctx.beginPath();
    bctx.ellipse(0, 0, rx * 0.85, ry * 0.85, 0, 0, Math.PI * 2);
    bctx.fill();
    bctx.restore();
  };

  drawFoamBlob(256, 304, 98, 72, 0, 0.88, 5);
  drawFoamBlob(256, 286, 86, 56, 0, 0.45, 4);
  ctx.save();
  ctx.filter = "blur(4px)";
  ctx.strokeStyle = "rgba(104, 58, 26, 0.62)";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(256, 270, 68, Math.PI * 0.18, Math.PI * 0.82);
  ctx.stroke();
  ctx.restore();

  drawFoamBlob(256, 232, 74, 52, 0, 0.92, 4);
  ctx.save();
  ctx.filter = "blur(3.5px)";
  ctx.strokeStyle = "rgba(104, 58, 26, 0.58)";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(256, 216, 48, Math.PI * 0.16, Math.PI * 0.84);
  ctx.stroke();
  ctx.restore();

  drawFoamBlob(240, 178, 30, 34, -0.35, 0.94, 3);
  drawFoamBlob(272, 178, 30, 34, 0.35, 0.94, 3);
  drawFoamBlob(256, 198, 22, 46, 0, 0.82, 3.5);

  for (let i = 0; i < 320; i++) {
    const a = rng() * Math.PI * 2;
    const rad = 178 + rng() * 68;
    const bx = 256 + Math.cos(a) * rad;
    const by = 256 + Math.sin(a) * rad;
    const br = 0.8 + rng() * 2.2;
    ctx.fillStyle = rng() > 0.35 ? "rgba(232, 194, 146, 0.28)" : "rgba(42, 18, 6, 0.35)";
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    bctx.fillStyle = "rgba(210, 210, 210, 0.45)";
    bctx.beginPath();
    bctx.arc(bx, by, br, 0, Math.PI * 2);
    bctx.fill();
  }

  ctx.strokeStyle = "rgba(255, 244, 224, 0.22)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(256, 256, 248, 0, Math.PI * 2);
  ctx.stroke();

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

function createKnurlGripTexture(): THREE.CanvasTexture {
  const S = 128;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#666666";
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = "#d8d8d8";
  ctx.lineWidth = 2;
  for (let i = -S; i < S * 2; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + S, S);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + S, 0);
    ctx.lineTo(i, S);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 3);
  return tex;
}

function createSteamWispTexture(): THREE.CanvasTexture {
  const W = 128;
  const H = 256;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.save();
  ctx.filter = "blur(12px)";
  const grad = ctx.createLinearGradient(0, H, 0, 0);
  grad.addColorStop(0, "rgba(255, 255, 255, 0)");
  grad.addColorStop(0.28, "rgba(255, 255, 255, 0.22)");
  grad.addColorStop(0.68, "rgba(255, 255, 255, 0.1)");
  grad.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.strokeStyle = grad;
  ctx.lineWidth = 22;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(64, H - 18);
  ctx.bezierCurveTo(34, H * 0.68, 96, H * 0.36, 56, 18);
  ctx.stroke();
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Prop sisi kanan meja studio:
 * cangkir porselen barista bertatakan dengan tulip latte art micro-foam, sendok stainless, dan uap halus,
 * serta pulpen rollerball resin hitam glossy beraksen emas disikat dan grip knurling.
 */
export default function DeskRightProps3D() {
  const { pos: mugPos, scale: mugScale } = STUDIO_DESK.mug;

  const assets = useMemo(() => {
    return {
      mugGeos: createCoffeeMugGeometries(),
      handleGeo: createErgonomicHandleGeometry(),
      penGeos: createDesignerPenGeometries(),
      coffee: createBaristaCoffeeTextures(),
      knurl: createKnurlGripTexture(),
      steam: createSteamWispTexture(),
      mugAo: createContactShadowTexture(0.4),
      penAo: createContactShadowTexture(0.3),
    };
  }, []);

  useEffect(() => {
    return () => {
      assets.mugGeos.cupGeo.dispose();
      assets.mugGeos.saucerGeo.dispose();
      assets.handleGeo.dispose();
      assets.penGeos.barrelGeo.dispose();
      assets.penGeos.gripGeo.dispose();
      assets.penGeos.noseGeo.dispose();
      assets.penGeos.clipGeo.dispose();
      assets.coffee.map.dispose();
      assets.coffee.bumpMap.dispose();
      assets.knurl.dispose();
      assets.steam.dispose();
      assets.mugAo.dispose();
      assets.penAo.dispose();
    };
  }, [assets]);

  return (
    <>
      {/* 1. Cangkir Porselen Barista + Tulip Latte Art */}
      <group position={[mugPos[0], mugPos[1], DESK_TOP_Z]} scale={mugScale}>
        <mesh position={[0.04, -0.04, 0.002]} renderOrder={-3}>
          <planeGeometry args={[1.48, 1.48]} />
          <meshBasicMaterial map={assets.mugAo} transparent depthWrite={false} toneMapped={false} />
        </mesh>

        <mesh geometry={assets.mugGeos.saucerGeo} castShadow receiveShadow>
          <meshPhysicalMaterial color="#f7f4ee" roughness={0.14} clearcoat={0.92} clearcoatRoughness={0.09} />
        </mesh>
        <mesh position={[0, 0, 0.025]}>
          <circleGeometry args={[0.27, 36]} />
          <meshBasicMaterial color="#1d1814" transparent opacity={0.14} depthWrite={false} />
        </mesh>

        <mesh geometry={assets.mugGeos.cupGeo} castShadow receiveShadow>
          <meshPhysicalMaterial color="#faf8f3" roughness={0.12} clearcoat={0.95} clearcoatRoughness={0.07} />
        </mesh>
        <mesh geometry={assets.handleGeo} rotation={[0, 0, -0.18]} castShadow receiveShadow>
          <meshPhysicalMaterial color="#faf8f3" roughness={0.13} clearcoat={0.92} clearcoatRoughness={0.08} />
        </mesh>

        <group position={[-0.25, -0.35, 0.056]} rotation={[0.04, -0.05, 0.62]}>
          <mesh position={[-0.16, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.009, 0.016, 0.44, 16]} />
            <meshPhysicalMaterial color="#cfd5dc" roughness={0.18} metalness={0.94} clearcoat={0.25} />
          </mesh>
          <mesh position={[0.14, 0, 0.003]} scale={[1.45, 0.88, 0.28]} castShadow>
            <sphereGeometry args={[0.06, 20, 14]} />
            <meshPhysicalMaterial color="#d8dde3" roughness={0.14} metalness={0.95} clearcoat={0.3} />
          </mesh>
        </group>

        <mesh position={[0, 0, 0.376]}>
          <circleGeometry args={[0.312, 56]} />
          <meshPhysicalMaterial
            map={assets.coffee.map}
            bumpMap={assets.coffee.bumpMap}
            bumpScale={0.008}
            roughness={0.16}
            clearcoat={0.82}
            clearcoatRoughness={0.12}
          />
        </mesh>

        <mesh position={[-0.03, 0.04, 0.66]} rotation={[Math.PI * 0.34, 0, 0.12]}>
          <planeGeometry args={[0.42, 0.62]} />
          <meshBasicMaterial map={assets.steam} transparent opacity={0.42} depthWrite={false} toneMapped={false} />
        </mesh>
      </group>

      {/* 2. Pulpen Rollerball Hitam Glossy & Trim Emas Disikat */}
      <group position={[2.68, 0.36, DESK_TOP_Z]} rotation={[0, 0, 0.28]}>
        <mesh position={[0.025, -0.02, 0.002]} renderOrder={-3}>
          <planeGeometry args={[0.26, 1.34]} />
          <meshBasicMaterial map={assets.penAo} transparent depthWrite={false} toneMapped={false} />
        </mesh>

        <group position={[0, 0, 0.036]}>
          <mesh geometry={assets.penGeos.barrelGeo} castShadow receiveShadow>
            <meshPhysicalMaterial
              color="#17191d"
              roughness={0.16}
              metalness={0.12}
              clearcoat={0.94}
              clearcoatRoughness={0.08}
            />
          </mesh>
          <mesh position={[0, -0.175, 0]}>
            <cylinderGeometry args={[0.0362, 0.0362, 0.028, 32]} />
            <meshStandardMaterial color="#d4b26f" roughness={0.2} metalness={0.88} />
          </mesh>
          <mesh geometry={assets.penGeos.gripGeo} castShadow receiveShadow>
            <meshStandardMaterial
              color="#24272d"
              bumpMap={assets.knurl}
              bumpScale={0.01}
              roughness={0.46}
              metalness={0.45}
            />
          </mesh>
          <mesh geometry={assets.penGeos.noseGeo} castShadow receiveShadow>
            <meshStandardMaterial color="#d4b26f" roughness={0.16} metalness={0.94} />
          </mesh>
          <mesh position={[0, -0.584, 0]}>
            <sphereGeometry args={[0.0055, 12, 10]} />
            <meshStandardMaterial color="#e8ecf0" roughness={0.12} metalness={0.96} />
          </mesh>
          <mesh position={[0, 0.542, 0]} castShadow>
            <cylinderGeometry args={[0.018, 0.021, 0.048, 24]} />
            <meshStandardMaterial color="#d4b26f" roughness={0.2} metalness={0.9} />
          </mesh>
          <mesh geometry={assets.penGeos.clipGeo} rotation={[0, 0.25, 0]} castShadow>
            <meshStandardMaterial color="#d4b26f" roughness={0.2} metalness={0.92} />
          </mesh>
        </group>
      </group>
    </>
  );
}
