"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import {
  DESK_TOP_Z,
  STUDIO_DESK,
  createCoffeeMugGeometries,
  createLaptopGeometries,
} from "./deskSurface";
import { createRoundedRectShape } from "./paperMaterial";

/** Deterministic PRNG untuk tekstur prosedural tanpa flicker antar render. */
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

/** Tekstur layar laptop abstrak bertema Sealed dengan sedikit pantulan kaca. */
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

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(22, 20, 468, 38);
    ctx.strokeStyle = "#e5e5ea";
    ctx.lineWidth = 2;
    ctx.strokeRect(22, 20, 468, 38);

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

    ctx.fillStyle = "#b3261e";
    ctx.beginPath();
    ctx.arc(252, 140, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(249, 134, 6, 12);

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

    const glare = ctx.createLinearGradient(0, 0, 420, 290);
    glare.addColorStop(0, "rgba(255,255,255,0.22)");
    glare.addColorStop(0.32, "rgba(255,255,255,0.06)");
    glare.addColorStop(0.5, "rgba(255,255,255,0)");
    glare.addColorStop(1, "rgba(18,22,28,0.06)");
    ctx.fillStyle = glare;
    ctx.fillRect(0, 0, 512, 320);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Tekstur keyboard dengan sumur hitam anodized, bevel keycap, spacebar, dan kisi speaker. */
function createKeyboardTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const W = 768;
  const H = 280;
  const cMap = document.createElement("canvas");
  cMap.width = W;
  cMap.height = H;
  const ctx = cMap.getContext("2d")!;

  const cBump = document.createElement("canvas");
  cBump.width = W;
  cBump.height = H;
  const bctx = cBump.getContext("2d")!;

  ctx.fillStyle = "#dbd7cf";
  ctx.fillRect(0, 0, W, H);
  bctx.fillStyle = "#666666";
  bctx.fillRect(0, 0, W, H);

  const drawSpeaker = (sx: number) => {
    for (let row = 0; row < 22; row++) {
      for (let col = 0; col < 5; col++) {
        const px = sx + col * 8;
        const py = 28 + row * 10;
        ctx.fillStyle = "rgba(42,44,48,0.46)";
        ctx.beginPath();
        ctx.arc(px, py, 1.8, 0, Math.PI * 2);
        ctx.fill();
        bctx.fillStyle = "#1a1a1a";
        bctx.beginPath();
        bctx.arc(px, py, 2.0, 0, Math.PI * 2);
        bctx.fill();
      }
    }
  };
  drawSpeaker(20);
  drawSpeaker(W - 56);

  const wellX = 76;
  const wellY = 16;
  const wellW = W - 152;
  const wellH = H - 32;
  ctx.fillStyle = "#16181c";
  ctx.beginPath();
  ctx.roundRect(wellX, wellY, wellW, wellH, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.18)";
  ctx.lineWidth = 2;
  ctx.stroke();

  bctx.fillStyle = "#202020";
  bctx.beginPath();
  bctx.roundRect(wellX, wellY, wellW, wellH, 10);
  bctx.fill();

  const rowSpecs: Array<{ h: number; widths: number[] }> = [
    { h: 24, widths: [1.3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.1] },
    { h: 34, widths: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.65] },
    { h: 34, widths: [1.55, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.1] },
    { h: 34, widths: [1.8, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.85] },
    { h: 34, widths: [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.4] },
    { h: 36, widths: [1, 1, 1, 1.35, 5.2, 1.35, 1, 1, 1, 1] },
  ];

  const pad = 10;
  const gap = 5;
  let curY = wellY + pad;

  for (const spec of rowSpecs) {
    const sumW = spec.widths.reduce((a, b) => a + b, 0);
    const availW = wellW - pad * 2 - gap * (spec.widths.length - 1);
    let curX = wellX + pad;
    for (const w of spec.widths) {
      const kw = (w / sumW) * availW;
      const kg = ctx.createLinearGradient(curX, curY, curX, curY + spec.h);
      kg.addColorStop(0, "#2f3238");
      kg.addColorStop(0.18, "#23252a");
      kg.addColorStop(1, "#1b1d21");
      ctx.fillStyle = kg;
      ctx.beginPath();
      ctx.roundRect(curX, curY, kw, spec.h, 4);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.09)";
      ctx.lineWidth = 1;
      ctx.stroke();

      if (kw < availW * 0.25) {
        ctx.fillStyle = "rgba(230,234,240,0.28)";
        ctx.fillRect(curX + kw * 0.32, curY + spec.h * 0.44, Math.min(10, kw * 0.36), 2.5);
      }

      bctx.fillStyle = "#e4e4e4";
      bctx.beginPath();
      bctx.roundRect(curX + 1, curY + 1, kw - 2, spec.h - 2, 4);
      bctx.fill();

      curX += kw + gap;
    }
    curY += spec.h + gap;
  }

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

/** Tekstur gradasi ambient occlusion di sepanjang tepi belakang meja agar menyatu alami dengan dinding. */
function createBackHorizonShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, "rgba(29, 29, 31, 0.24)");
    grad.addColorStop(0.32, "rgba(29, 29, 31, 0.09)");
    grad.addColorStop(1, "rgba(29, 29, 31, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Tekstur contact AO radial lembut di bawah properti meja agar menapak kokoh. */
function createContactShadowTexture(opacity = 0.28): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 122);
  grad.addColorStop(0, `rgba(20, 18, 16, ${opacity})`);
  grad.addColorStop(0.55, `rgba(20, 18, 16, ${opacity * 0.45})`);
  grad.addColorStop(1, "rgba(20, 18, 16, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Tekstur papan kayu walnut hangat PBR (color + bump + roughness). */
function createWalnutDeskTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const W = 1024;
  const H = 512;
  const cMap = document.createElement("canvas");
  cMap.width = W;
  cMap.height = H;
  const ctx = cMap.getContext("2d")!;

  const cBump = document.createElement("canvas");
  cBump.width = W;
  cBump.height = H;
  const bctx = cBump.getContext("2d")!;

  const cRough = document.createElement("canvas");
  cRough.width = W;
  cRough.height = H;
  const rctx = cRough.getContext("2d")!;

  const rng = mulberry32(224737);
  const plankCount = 4;
  const plankH = H / plankCount;
  const baseTones = ["#cbb395", "#c3a888", "#cfb89b", "#bf9f7c"];

  bctx.fillStyle = "#888888";
  bctx.fillRect(0, 0, W, H);
  rctx.fillStyle = "#8e8e8e";
  rctx.fillRect(0, 0, W, H);

  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    ctx.fillStyle = baseTones[p];
    ctx.fillRect(0, y0, W, plankH);

    const phase = rng() * Math.PI * 2;
    const freq = 0.008 + rng() * 0.006;
    const amp = 4 + rng() * 8;

    for (let s = 0; s < 95; s++) {
      const sy = y0 + rng() * plankH;
      const alpha = 0.08 + rng() * 0.14;
      const darker = rng() > 0.25;
      ctx.strokeStyle = darker ? `rgba(102, 70, 42, ${alpha})` : `rgba(255, 252, 245, ${alpha * 0.9})`;
      ctx.lineWidth = 0.7 + rng() * 2.2;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 24) {
        const wave = Math.sin(x * freq + phase + s * 0.25) * amp;
        const yy = Math.max(y0 + 1, Math.min(y0 + plankH - 1, sy + wave));
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();

      bctx.strokeStyle = darker ? `rgba(60,60,60,${alpha * 2.2})` : `rgba(185,185,185,${alpha * 1.8})`;
      bctx.lineWidth = 1.2;
      bctx.stroke();

      rctx.strokeStyle = darker ? `rgba(210,210,210,${alpha * 2.4})` : `rgba(110,110,110,${alpha * 2})`;
      rctx.lineWidth = 1.4;
      rctx.stroke();
    }

    for (let k = 0; k < 280; k++) {
      const px = rng() * W;
      const py = y0 + 2 + rng() * (plankH - 4);
      const pw = 6 + rng() * 18;
      ctx.fillStyle = "rgba(84,54,30,0.14)";
      ctx.fillRect(px, py, pw, 1);
      bctx.fillStyle = "rgba(40,40,40,0.35)";
      bctx.fillRect(px, py, pw, 1);
    }

    if (p > 0) {
      ctx.fillStyle = "rgba(72,48,28,0.22)";
      ctx.fillRect(0, y0 - 1, W, 2);
      ctx.fillStyle = "rgba(255,252,246,0.28)";
      ctx.fillRect(0, y0 + 1, W, 1.5);
      bctx.fillStyle = "#181818";
      bctx.fillRect(0, y0 - 1, W, 2);
    }
  }

  const setup = (c: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3.2, 2.2);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: setup(cMap, true),
    bumpMap: setup(cBump, false),
    roughnessMap: setup(cRough, false),
  };
}

/** Tekstur alas meja kulit pebble-grain warna parchment dengan jahitan tepi & tab teal halus. */
function createLeatherDeskMatTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const W = 768;
  const H = 528;
  const cMap = document.createElement("canvas");
  cMap.width = W;
  cMap.height = H;
  const ctx = cMap.getContext("2d")!;

  const cBump = document.createElement("canvas");
  cBump.width = W;
  cBump.height = H;
  const bctx = cBump.getContext("2d")!;

  const rng = mulberry32(9923);
  ctx.fillStyle = "#f2efe8";
  ctx.fillRect(0, 0, W, H);
  bctx.fillStyle = "#7c7c7c";
  bctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 5500; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const r = 1.1 + rng() * 1.9;
    const light = rng() > 0.45;
    ctx.fillStyle = light ? "rgba(255,254,250,0.32)" : "rgba(182,170,150,0.16)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    bctx.fillStyle = light ? "rgba(175,175,175,0.5)" : "rgba(65,65,65,0.5)";
    bctx.beginPath();
    bctx.arc(x, y, r, 0, Math.PI * 2);
    bctx.fill();
  }

  ctx.strokeStyle = "#c8b99f";
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.roundRect(15, 15, W - 30, H - 30, 22);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "#158477";
  ctx.beginPath();
  ctx.roundRect(W - 76, H - 38, 42, 12, 4);
  ctx.fill();

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

/** Tekstur kopi latte art rosetta halus dengan micro-foam crema. */
function createLatteArtTexture(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const ctx = c.getContext("2d")!;

  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 126);
  grad.addColorStop(0, "#7b4b27");
  grad.addColorStop(0.58, "#5c3317");
  grad.addColorStop(0.86, "#3a1e0d");
  grad.addColorStop(1, "#251207");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  const rng = mulberry32(5511);
  for (let i = 0; i < 180; i++) {
    const a = rng() * Math.PI * 2;
    const rad = 75 + rng() * 34;
    const bx = 128 + Math.cos(a) * rad;
    const by = 128 + Math.sin(a) * rad;
    ctx.fillStyle = "rgba(222, 184, 138, 0.25)";
    ctx.beginPath();
    ctx.arc(bx, by, 1 + rng() * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(128, 132);
  ctx.fillStyle = "rgba(246, 236, 222, 0.86)";
  for (let i = 0; i < 4; i++) {
    const y = -28 + i * 16;
    const w = 36 - i * 4;
    ctx.beginPath();
    ctx.ellipse(-w * 0.48, y, w * 0.55, 8, -0.35, 0, Math.PI * 2);
    ctx.ellipse(w * 0.48, y, w * 0.55, 8, 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, -44, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function RealisticLaptopProp() {
  const { pos, rotZ, scale, baseW, baseD, baseH, lidW, lidH, lidT, zOffset } = STUDIO_DESK.laptop;

  const assets = useMemo(() => {
    const { baseGeo, lidGeo } = createLaptopGeometries();
    const screenTex = createLaptopScreenTexture();
    const kb = createKeyboardTextures();
    const aoTex = createContactShadowTexture(0.32);
    return { baseGeo, lidGeo, screenTex, kb, aoTex };
  }, []);

  useEffect(() => {
    return () => {
      assets.baseGeo.dispose();
      assets.lidGeo.dispose();
      assets.screenTex.dispose();
      assets.kb.map.dispose();
      assets.kb.bumpMap.dispose();
      assets.aoTex.dispose();
    };
  }, [assets]);

  return (
    <group position={[pos[0], pos[1], DESK_TOP_Z + zOffset]} rotation={[0, 0, rotZ]} scale={scale}>
      <mesh position={[0.04, -0.04, -zOffset + 0.004]} renderOrder={-3}>
        <planeGeometry args={[baseW + 0.52, baseD + 0.52]} />
        <meshBasicMaterial map={assets.aoTex} transparent depthWrite={false} toneMapped={false} />
      </mesh>

      {[
        [-baseW * 0.4, -baseD * 0.4],
        [baseW * 0.4, -baseD * 0.4],
        [-baseW * 0.4, baseD * 0.4],
        [baseW * 0.4, baseD * 0.4],
      ].map(([fx, fy], idx) => (
        <mesh key={idx} position={[fx, fy, -0.004]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.055, 0.055, 0.012, 16]} />
          <meshStandardMaterial color="#18191c" roughness={0.85} />
        </mesh>
      ))}

      <mesh geometry={assets.baseGeo} castShadow receiveShadow>
        <meshPhysicalMaterial
          color="#e5e1d9"
          roughness={0.26}
          metalness={0.55}
          clearcoat={0.18}
          clearcoatRoughness={0.35}
        />
      </mesh>

      <mesh position={[0, -baseD / 2 + 0.02, baseH + 0.011]}>
        <boxGeometry args={[0.32, 0.045, 0.008]} />
        <meshStandardMaterial color="#aeb4be" roughness={0.4} metalness={0.45} />
      </mesh>

      <mesh position={[0, 0.14, baseH + 0.0135]} receiveShadow>
        <planeGeometry args={[baseW - 0.14, 0.78]} />
        <meshStandardMaterial
          map={assets.kb.map}
          bumpMap={assets.kb.bumpMap}
          bumpScale={0.012}
          roughness={0.62}
          metalness={0.12}
        />
      </mesh>

      <mesh position={[0, -0.45, baseH + 0.0132]} receiveShadow>
        <planeGeometry args={[0.78, 0.45]} />
        <meshStandardMaterial color="#bcc2cb" roughness={0.4} metalness={0.4} />
      </mesh>
      <mesh position={[0, -0.45, baseH + 0.0142]} receiveShadow>
        <planeGeometry args={[0.755, 0.425]} />
        <meshPhysicalMaterial color="#dad6ce" roughness={0.22} metalness={0.18} clearcoat={0.45} clearcoatRoughness={0.18} />
      </mesh>

      <mesh position={[0, baseD / 2 - 0.045, baseH + 0.02]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.024, 0.024, 1.52, 20]} />
        <meshStandardMaterial color="#1c1e22" roughness={0.38} metalness={0.5} />
      </mesh>

      <group position={[0, baseD / 2 - 0.04, baseH + 0.02]} rotation={[Math.PI * 0.42, 0, 0]}>
        <mesh geometry={assets.lidGeo} castShadow receiveShadow>
          <meshPhysicalMaterial
            color="#e5e1d9"
            roughness={0.26}
            metalness={0.58}
            clearcoat={0.22}
            clearcoatRoughness={0.3}
          />
        </mesh>
        <mesh position={[0, lidH / 2, lidT / 2 + 0.0085]}>
          <planeGeometry args={[lidW - 0.04, lidH - 0.04]} />
          <meshPhysicalMaterial color="#121316" roughness={0.12} metalness={0.1} clearcoat={0.9} clearcoatRoughness={0.08} />
        </mesh>
        <mesh position={[0, lidH / 2 - 0.015, lidT / 2 + 0.011]}>
          <planeGeometry args={[lidW - 0.13, lidH - 0.15]} />
          <meshBasicMaterial map={assets.screenTex} toneMapped={false} />
        </mesh>
        <mesh position={[0, lidH - 0.045, lidT / 2 + 0.012]}>
          <circleGeometry args={[0.018, 16]} />
          <meshStandardMaterial color="#2a3548" roughness={0.15} metalness={0.7} />
        </mesh>
      </group>
    </group>
  );
}

function RealisticCoffeeMugProp() {
  const { pos, scale } = STUDIO_DESK.mug;

  const assets = useMemo(() => {
    const geometries = createCoffeeMugGeometries();
    const coffeeTex = createLatteArtTexture();
    const aoTex = createContactShadowTexture(0.36);
    return { geometries, coffeeTex, aoTex };
  }, []);

  useEffect(() => {
    return () => {
      assets.geometries.cupGeo.dispose();
      assets.geometries.saucerGeo.dispose();
      assets.coffeeTex.dispose();
      assets.aoTex.dispose();
    };
  }, [assets]);

  return (
    <group position={[pos[0], pos[1], DESK_TOP_Z]} scale={scale}>
      <mesh position={[0.04, -0.04, 0.002]} renderOrder={-3}>
        <planeGeometry args={[1.45, 1.45]} />
        <meshBasicMaterial map={assets.aoTex} transparent depthWrite={false} toneMapped={false} />
      </mesh>

      <mesh geometry={assets.geometries.saucerGeo} castShadow receiveShadow>
        <meshPhysicalMaterial color="#faf8f4" roughness={0.14} clearcoat={0.92} clearcoatRoughness={0.1} />
      </mesh>

      <mesh geometry={assets.geometries.cupGeo} castShadow receiveShadow>
        <meshPhysicalMaterial color="#fcfbf8" roughness={0.12} clearcoat={0.94} clearcoatRoughness={0.09} />
      </mesh>

      <mesh position={[0, 0, 0.432]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.361, 0.359, 0.022, 48, 1, true]} />
        <meshStandardMaterial color="#cfa866" roughness={0.24} metalness={0.82} />
      </mesh>

      <mesh position={[0, 0, 0.372]}>
        <circleGeometry args={[0.312, 48]} />
        <meshPhysicalMaterial map={assets.coffeeTex} roughness={0.07} clearcoat={0.96} clearcoatRoughness={0.05} />
      </mesh>

      <mesh position={[0.355, -0.02, 0.26]} rotation={[Math.PI / 2, 0, -Math.PI / 2]} castShadow>
        <torusGeometry args={[0.125, 0.03, 20, 36, Math.PI]} />
        <meshPhysicalMaterial color="#fcfbf8" roughness={0.16} clearcoat={0.88} clearcoatRoughness={0.1} />
      </mesh>

      <group position={[-0.24, -0.34, 0.058]} rotation={[0, 0, 0.58]}>
        <mesh position={[-0.14, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.012, 0.018, 0.44, 12]} />
          <meshStandardMaterial color="#cfa866" roughness={0.2} metalness={0.88} />
        </mesh>
        <mesh position={[0.14, 0, 0.004]} scale={[1.35, 0.85, 0.35]} castShadow>
          <sphereGeometry args={[0.062, 18, 12]} />
          <meshStandardMaterial color="#cfa866" roughness={0.18} metalness={0.9} />
        </mesh>
      </group>
    </group>
  );
}

/** Pena kuningan di sisi kanan meja studio. */
function BrassPenProp() {
  const aoTex = useMemo(() => createContactShadowTexture(0.24), []);

  useEffect(() => {
    return () => aoTex.dispose();
  }, [aoTex]);

  return (
    <group position={[2.68, 0.36, DESK_TOP_Z]} rotation={[0, 0, 0.28]}>
      <mesh position={[0.02, -0.02, 0.002]} renderOrder={-3}>
        <planeGeometry args={[0.38, 1.38]} />
        <meshBasicMaterial map={aoTex} transparent depthWrite={false} toneMapped={false} />
      </mesh>

      <group position={[0, 0, 0.042]}>
        <mesh castShadow receiveShadow>
          <cylinderGeometry args={[0.036, 0.036, 0.92, 24]} />
          <meshPhysicalMaterial color="#c8a363" roughness={0.24} metalness={0.85} clearcoat={0.25} clearcoatRoughness={0.25} />
        </mesh>
        <mesh position={[0, 0.08, 0]}>
          <cylinderGeometry args={[0.0385, 0.0385, 0.045, 24]} />
          <meshStandardMaterial color="#1d1d1f" roughness={0.25} metalness={0.45} />
        </mesh>
        <mesh position={[0, -0.54, 0]} rotation={[Math.PI, 0, 0]} castShadow>
          <coneGeometry args={[0.035, 0.18, 24]} />
          <meshStandardMaterial color="#d6b274" roughness={0.18} metalness={0.9} />
        </mesh>
        <mesh position={[0.042, 0.22, 0.01]} castShadow>
          <boxGeometry args={[0.014, 0.34, 0.016]} />
          <meshStandardMaterial color="#d6b274" roughness={0.2} metalness={0.88} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Permukaan meja kerja studio kayu walnut hangat horizontal selebar ruang (`24 × 9.6`),
 * alas meja kulit berjahit, serta prop laptop aluminium, cangkir porselen latte art, dan pena kuningan (desktop saja).
 * Selalu dipasang di luar grup angkat cerita sehingga tidak pernah terangkat atau miring sepanjang scroll.
 */
export default function DeskSurface3D({ showProps = true }: { showProps?: boolean }) {
  const assets = useMemo(() => {
    const deskTex = createWalnutDeskTextures();
    const matTex = createLeatherDeskMatTextures();
    const backShadowTex = createBackHorizonShadowTexture();
    const matAoTex = createContactShadowTexture(0.2);

    const matShape = createRoundedRectShape(STUDIO_DESK.matW, STUDIO_DESK.matH, STUDIO_DESK.matRadius);
    const matGeo = new THREE.ExtrudeGeometry(matShape, {
      depth: 0.011,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.005,
      bevelSegments: 3,
      curveSegments: 12,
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

    return { deskTex, matTex, backShadowTex, matAoTex, matGeo };
  }, []);

  useEffect(() => {
    return () => {
      assets.deskTex.map.dispose();
      assets.deskTex.bumpMap.dispose();
      assets.deskTex.roughnessMap.dispose();
      assets.matTex.map.dispose();
      assets.matTex.bumpMap.dispose();
      assets.backShadowTex.dispose();
      assets.matAoTex.dispose();
      assets.matGeo.dispose();
    };
  }, [assets]);

  const { layers } = STUDIO_DESK;

  return (
    <group>
      {/* Permukaan utama meja kayu walnut PBR dengan bump + roughness map */}
      <mesh position={[0, STUDIO_DESK.tableCenterY, layers.tableZ - 0.004]} receiveShadow renderOrder={-13}>
        <planeGeometry args={[STUDIO_DESK.tableW, STUDIO_DESK.tableH]} />
        <meshPhysicalMaterial
          map={assets.deskTex.map}
          bumpMap={assets.deskTex.bumpMap}
          bumpScale={0.018}
          roughnessMap={assets.deskTex.roughnessMap}
          roughness={0.52}
          metalness={0.02}
          clearcoat={0.24}
          clearcoatRoughness={0.36}
        />
      </mesh>

      {/* Garis bevel tepi belakang meja yang bertemu dinding studio */}
      <mesh position={[0, STUDIO_DESK.backEdgeY - 0.04, layers.backEdgeZ]} renderOrder={-11}>
        <planeGeometry args={[STUDIO_DESK.tableW, 0.085]} />
        <meshStandardMaterial color="#9c7e5d" roughness={0.55} depthWrite={false} />
      </mesh>

      {/* Ambient occlusion di pangkal pertemuan meja & dinding */}
      <mesh position={[0, STUDIO_DESK.backEdgeY - 0.44, layers.backShadowZ]} renderOrder={-10}>
        <planeGeometry args={[STUDIO_DESK.tableW, 0.84]} />
        <meshBasicMaterial map={assets.backShadowTex} transparent depthWrite={false} toneMapped={false} />
      </mesh>

      {/* Bayangan kontak tipis di bawah desk mat */}
      <mesh position={[STUDIO_DESK.matX + 0.03, STUDIO_DESK.matY - 0.04, layers.tableZ - 0.001]} renderOrder={-9}>
        <planeGeometry args={[STUDIO_DESK.matW + 0.42, STUDIO_DESK.matH + 0.42]} />
        <meshBasicMaterial map={assets.matAoTex} transparent depthWrite={false} toneMapped={false} />
      </mesh>

      {/* Alas meja kulit ber-bevel dengan tekstur pebble-grain & jahitan tepi */}
      <mesh
        position={[STUDIO_DESK.matX, STUDIO_DESK.matY, DESK_TOP_Z - 0.016]}
        geometry={assets.matGeo}
        castShadow
        receiveShadow
        renderOrder={-8}
      >
        <meshStandardMaterial
          map={assets.matTex.map}
          bumpMap={assets.matTex.bumpMap}
          bumpScale={0.014}
          roughness={0.72}
          metalness={0.0}
        />
      </mesh>

      {/* Prop sudut meja (disembunyikan pada viewport mobile) */}
      {showProps && (
        <>
          <RealisticLaptopProp />
          <RealisticCoffeeMugProp />
          <BrassPenProp />
        </>
      )}
    </group>
  );
}
