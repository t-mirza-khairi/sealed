"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { DESK_TOP_Z, STUDIO_DESK } from "./deskSurface";
import { createRoundedRectShape } from "./paperMaterial";

const SPACE_BLACK = {
  bodyHex: "#2d3035",
  trackpadHex: "#282b30",
  trackpadRimHex: "#181a1e",
  lipCutoutHex: "#1a1c20",
  metalness: 0.86,
  roughness: 0.27,
  speakerDot: "rgba(10, 11, 13, 0.72)",
  lidAngle: Math.PI * 0.41,
} as const;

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

/** Tekstur aluminium anodized bead-blasted halus agar logam MacBook Pro tidak tampak seperti plastik. */
function createAnodizedAluminumTextures(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const S = 256;
  const cMap = document.createElement("canvas");
  cMap.width = S;
  cMap.height = S;
  const ctx = cMap.getContext("2d")!;

  const cRough = document.createElement("canvas");
  cRough.width = S;
  cRough.height = S;
  const rctx = cRough.getContext("2d")!;

  ctx.fillStyle = SPACE_BLACK.bodyHex;
  ctx.fillRect(0, 0, S, S);
  rctx.fillStyle = "#888888";
  rctx.fillRect(0, 0, S, S);

  const rng = mulberry32(6047);
  for (let i = 0; i < 4800; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const light = rng() > 0.5;
    ctx.fillStyle = light ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.035)";
    ctx.fillRect(x, y, 1.5, 1.5);
    rctx.fillStyle = light ? "rgba(175,175,175,0.22)" : "rgba(95,95,95,0.22)";
    rctx.fillRect(x, y, 1.5, 1.5);
  }

  const map = new THREE.CanvasTexture(cMap);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(cRough);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 2);
  roughnessMap.anisotropy = 4;

  return { map, roughnessMap };
}

/** Tekstur contact AO lembut di bawah kaki karet MacBook Pro. */
function createMacBookShadowTexture(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createRadialGradient(128, 128, 24, 128, 128, 124);
  grad.addColorStop(0, "rgba(16, 15, 14, 0.42)");
  grad.addColorStop(0.58, "rgba(16, 15, 14, 0.2)");
  grad.addColorStop(1, "rgba(16, 15, 14, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/** Tekstur dek keyboard MacBook Pro M-series: sumur hitam penuh, kisi speaker presisi, Touch ID, dan legenda backlit. */
function createMacBookKeyboardTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const spec = SPACE_BLACK;
  const W = 1024;
  const H = 390;
  const cMap = document.createElement("canvas");
  cMap.width = W;
  cMap.height = H;
  const ctx = cMap.getContext("2d")!;

  const cBump = document.createElement("canvas");
  cBump.width = W;
  cBump.height = H;
  const bctx = cBump.getContext("2d")!;

  ctx.fillStyle = spec.bodyHex;
  ctx.fillRect(0, 0, W, H);
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, W, H);

  // Kisi speaker mikro presisi di sisi kiri & kanan sumur keyboard
  const drawSpeakerGrille = (startX: number, cols: number) => {
    const startY = 26;
    const rows = 34;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const px = startX + col * 7.2 + (r % 2) * 1.4;
        const py = startY + r * 10.1;
        ctx.fillStyle = spec.speakerDot;
        ctx.beginPath();
        ctx.arc(px, py, 1.55, 0, Math.PI * 2);
        ctx.fill();

        bctx.fillStyle = "#161616";
        bctx.beginPath();
        bctx.arc(px, py, 1.7, 0, Math.PI * 2);
        bctx.fill();
      }
    }
  };
  drawSpeakerGrille(18, 9);
  drawSpeakerGrille(W - 84, 9);

  // Sumur keyboard hitam anodized penuh khas MacBook Pro M-series
  const wellX = 104;
  const wellY = 14;
  const wellW = W - 208;
  const wellH = H - 28;
  ctx.fillStyle = "#111215";
  ctx.beginPath();
  ctx.roundRect(wellX, wellY, wellW, wellH, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.45)";
  ctx.lineWidth = 2;
  ctx.stroke();

  bctx.fillStyle = "#222222";
  bctx.beginPath();
  bctx.roundRect(wellX, wellY, wellW, wellH, 12);
  bctx.fill();

  type KeyDef = { w: number; label?: string; touchId?: boolean; halfArrows?: boolean };
  const rows: Array<{ h: number; keys: KeyDef[] }> = [
    {
      h: 42,
      keys: [
        { w: 1.45, label: "esc" },
        { w: 1, label: "F1" },
        { w: 1, label: "F2" },
        { w: 1, label: "F3" },
        { w: 1, label: "F4" },
        { w: 1, label: "F5" },
        { w: 1, label: "F6" },
        { w: 1, label: "F7" },
        { w: 1, label: "F8" },
        { w: 1, label: "F9" },
        { w: 1, label: "F10" },
        { w: 1, label: "F11" },
        { w: 1, label: "F12" },
        { w: 1.15, touchId: true },
      ],
    },
    {
      h: 48,
      keys: [
        { w: 1, label: "~" },
        { w: 1, label: "1" },
        { w: 1, label: "2" },
        { w: 1, label: "3" },
        { w: 1, label: "4" },
        { w: 1, label: "5" },
        { w: 1, label: "6" },
        { w: 1, label: "7" },
        { w: 1, label: "8" },
        { w: 1, label: "9" },
        { w: 1, label: "0" },
        { w: 1, label: "-" },
        { w: 1, label: "=" },
        { w: 1.6, label: "delete" },
      ],
    },
    {
      h: 48,
      keys: [
        { w: 1.55, label: "tab" },
        { w: 1, label: "Q" },
        { w: 1, label: "W" },
        { w: 1, label: "E" },
        { w: 1, label: "R" },
        { w: 1, label: "T" },
        { w: 1, label: "Y" },
        { w: 1, label: "U" },
        { w: 1, label: "I" },
        { w: 1, label: "O" },
        { w: 1, label: "P" },
        { w: 1, label: "[" },
        { w: 1, label: "]" },
        { w: 1.05, label: "\\" },
      ],
    },
    {
      h: 48,
      keys: [
        { w: 1.8, label: "caps" },
        { w: 1, label: "A" },
        { w: 1, label: "S" },
        { w: 1, label: "D" },
        { w: 1, label: "F" },
        { w: 1, label: "G" },
        { w: 1, label: "H" },
        { w: 1, label: "J" },
        { w: 1, label: "K" },
        { w: 1, label: "L" },
        { w: 1, label: ";" },
        { w: 1, label: "'" },
        { w: 1.85, label: "return" },
      ],
    },
    {
      h: 48,
      keys: [
        { w: 2.3, label: "shift" },
        { w: 1, label: "Z" },
        { w: 1, label: "X" },
        { w: 1, label: "C" },
        { w: 1, label: "V" },
        { w: 1, label: "B" },
        { w: 1, label: "N" },
        { w: 1, label: "M" },
        { w: 1, label: "," },
        { w: 1, label: "." },
        { w: 1, label: "/" },
        { w: 2.35, label: "shift" },
      ],
    },
    {
      h: 52,
      keys: [
        { w: 1, label: "fn" },
        { w: 1, label: "⌃" },
        { w: 1, label: "⌥" },
        { w: 1.35, label: "⌘" },
        { w: 5.25, label: "" },
        { w: 1.35, label: "⌘" },
        { w: 1, label: "⌥" },
        { w: 1, label: "◀" },
        { w: 1, halfArrows: true },
        { w: 1, label: "▶" },
      ],
    },
  ];

  const pad = 12;
  const gap = 7;
  let curY = wellY + pad;

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (const row of rows) {
    const sumW = row.keys.reduce((acc, k) => acc + k.w, 0);
    const availW = wellW - pad * 2 - gap * (row.keys.length - 1);
    let curX = wellX + pad;

    for (const key of row.keys) {
      const kw = (key.w / sumW) * availW;

      const drawCap = (x: number, y: number, w: number, h: number, label?: string, isTouchId?: boolean) => {
        // Pendar backlight putih tipis di sekeliling bawah tombol
        ctx.fillStyle = "rgba(232, 240, 250, 0.14)";
        ctx.beginPath();
        ctx.roundRect(x - 1, y - 1, w + 2, h + 2, 6);
        ctx.fill();

        const kg = ctx.createLinearGradient(x, y, x, y + h);
        kg.addColorStop(0, "#24272c");
        kg.addColorStop(0.16, "#1b1d21");
        kg.addColorStop(1, "#15171b");
        ctx.fillStyle = kg;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 5);
        ctx.fill();

        ctx.strokeStyle = "rgba(255,255,255,0.08)";
        ctx.lineWidth = 1;
        ctx.stroke();

        bctx.fillStyle = "#e6e6e6";
        bctx.beginPath();
        bctx.roundRect(x + 1, y + 1, w - 2, h - 2, 5);
        bctx.fill();

        if (isTouchId) {
          const cx = x + w / 2;
          const cy = y + h / 2;
          ctx.strokeStyle = "rgba(210, 216, 224, 0.34)";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(cx, cy, Math.min(w, h) * 0.31, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = "#121316";
          ctx.beginPath();
          ctx.arc(cx, cy, Math.min(w, h) * 0.27, 0, Math.PI * 2);
          ctx.fill();
        } else if (label) {
          ctx.fillStyle = "rgba(236, 240, 246, 0.72)";
          ctx.font = label.length > 2 ? "500 10.5px -apple-system, BlinkMacSystemFont, sans-serif" : "500 13px -apple-system, BlinkMacSystemFont, sans-serif";
          ctx.fillText(label, x + w / 2, y + h / 2 + 0.5);
        }
      };

      if (key.halfArrows) {
        const hh = (row.h - 4) / 2;
        drawCap(curX, curY, kw, hh, "▲");
        drawCap(curX, curY + hh + 4, kw, hh, "▼");
      } else {
        drawCap(curX, curY, kw, row.h, key.label, key.touchId);
      }

      curX += kw + gap;
    }
    curY += row.h + gap;
  }

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

/** Tekstur layar Liquid Retina XDR MacBook Pro lengkap dengan camera notch, menu bar macOS, jendela Sealed, dan Dock. */
function createMacBookScreenTexture(): THREE.CanvasTexture {
  const W = 1024;
  const H = 660;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;

  // 1. Wallpaper macOS bergradasi kaya khas Apple Silicon
  const wp = ctx.createLinearGradient(0, 0, W, H);
  wp.addColorStop(0, "#0f2e36");
  wp.addColorStop(0.45, "#195a61");
  wp.addColorStop(0.78, "#45a9a2");
  wp.addColorStop(1, "#e7f3f0");
  ctx.fillStyle = wp;
  ctx.fillRect(0, 0, W, H);

  // Gelombang cahaya organik di wallpaper
  const glow = ctx.createRadialGradient(W * 0.72, H * 0.24, 30, W * 0.72, H * 0.24, 420);
  glow.addColorStop(0, "rgba(255, 255, 255, 0.32)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // 2. macOS Menu Bar + Camera Notch khas MacBook Pro
  ctx.fillStyle = "rgba(18, 28, 32, 0.34)";
  ctx.fillRect(0, 0, W, 32);

  ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
  ctx.font = "600 13.5px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText("   Sealed   File   Edit   View   Window", 20, 16);

  ctx.textAlign = "right";
  ctx.font = "500 13px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText("100%   Kam 11.52", W - 20, 16);

  // Camera Notch hitam di tengah atas layar + lensa 1080p FaceTime HD
  const notchW = 148;
  const notchH = 34;
  const notchX = (W - notchW) / 2;
  ctx.fillStyle = "#08090b";
  ctx.beginPath();
  ctx.moveTo(notchX - 8, 0);
  ctx.lineTo(notchX + notchW + 8, 0);
  ctx.lineTo(notchX + notchW, notchH - 8);
  ctx.quadraticCurveTo(notchX + notchW, notchH, notchX + notchW - 10, notchH);
  ctx.lineTo(notchX + 10, notchH);
  ctx.quadraticCurveTo(notchX, notchH, notchX, notchH - 8);
  ctx.closePath();
  ctx.fill();

  // Lensa kamera biru safir halus di tengah notch
  ctx.fillStyle = "#162033";
  ctx.beginPath();
  ctx.arc(W / 2, 16, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#3a5b8c";
  ctx.beginPath();
  ctx.arc(W / 2 - 1.4, 14.6, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // 3. Jendela aplikasi macOS (Sealed Workspace)
  const winX = 64;
  const winY = 58;
  const winW = W - 128;
  const winH = H - 148;

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.34)";
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.roundRect(winX, winY, winW, winH, 16);
  ctx.fill();
  ctx.restore();

  // Header jendela macOS + tombol lampu lalu lintas
  ctx.fillStyle = "#f5f5f7";
  ctx.beginPath();
  ctx.roundRect(winX, winY, winW, 44, [16, 16, 0, 0]);
  ctx.fill();

  const dots = ["#ff5f57", "#febc2e", "#28c840"];
  dots.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(winX + 24 + i * 22, winY + 22, 6.5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Pill URL / judul proyek di titlebar
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.roundRect(winX + 280, winY + 10, 336, 24, 7);
  ctx.fill();
  ctx.fillStyle = "#48484d";
  ctx.font = "500 12px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("sealed.id  —  Logo Kedai Kopi Senja", winX + 448, winY + 22);

  // Isi jendela: kanvas pratinjau + panel inspektor Sealed
  const contentY = winY + 44;
  const contentH = winH - 44;
  const canvasW = Math.round(winW * 0.64);

  ctx.fillStyle = "#f8fafb";
  ctx.fillRect(winX, contentY, canvasW, contentH);

  ctx.strokeStyle = "rgba(29,29,31,0.045)";
  ctx.lineWidth = 1;
  for (let gx = winX + 24; gx < winX + canvasW; gx += 28) {
    ctx.beginPath();
    ctx.moveTo(gx, contentY);
    ctx.lineTo(gx, contentY + contentH);
    ctx.stroke();
  }
  for (let gy = contentY + 24; gy < contentY + contentH; gy += 28) {
    ctx.beginPath();
    ctx.moveTo(winX, gy);
    ctx.lineTo(winX + canvasW, gy);
    ctx.stroke();
  }

  const artX = winX + 78;
  const artY = contentY + 42;
  const artW = canvasW - 156;
  const artH = contentH - 84;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.roundRect(artX, artY, artW, artH, 12);
  ctx.fill();
  ctx.strokeStyle = "#e5e5ea";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const cx = artX + artW / 2;
  const cy = artY + artH / 2 - 14;
  ctx.fillStyle = "rgba(74, 208, 190, 0.16)";
  ctx.beginPath();
  ctx.arc(cx, cy, 74, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#4ad0be";
  ctx.beginPath();
  ctx.arc(cx - 10, cy - 8, 42, Math.PI * 0.5, Math.PI * 1.5);
  ctx.fill();

  ctx.fillStyle = "#1d1d1f";
  ctx.beginPath();
  ctx.arc(cx + 10, cy + 10, 42, -Math.PI * 0.5, Math.PI * 0.5);
  ctx.fill();

  ctx.fillStyle = "#1d1d1f";
  ctx.font = "700 18px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("KOPI SENJA", cx, artY + artH - 42);

  ctx.fillStyle = "#c9342b";
  ctx.beginPath();
  ctx.arc(cx + 84, cy - 48, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 13px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText("1", cx + 84, cy - 47);

  // Panel inspektor kanan (Sealed Penjaga Scope)
  const sideX = winX + canvasW;
  const sideW = winW - canvasW;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(sideX, contentY, sideW, contentH);
  ctx.fillStyle = "#e5e5ea";
  ctx.fillRect(sideX, contentY, 1.5, contentH);

  ctx.textAlign = "left";
  ctx.fillStyle = "#1d1d1f";
  ctx.font = "700 15px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText("Paket Revisi #1", sideX + 24, contentY + 38);

  // Chip Saran AI (garis tepi teal putus-putus sesuai DESIGN.md)
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.roundRect(sideX + 24, contentY + 60, 178, 30, 15);
  ctx.fill();
  ctx.strokeStyle = "#4ad0be";
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 3]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#11786c";
  ctx.font = "600 12px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText("Saran AI: Di luar scope", sideX + 40, contentY + 75);

  ctx.fillStyle = "#5c5c61";
  ctx.fillRect(sideX + 24, contentY + 114, sideW - 56, 9);
  ctx.fillRect(sideX + 24, contentY + 134, sideW - 92, 9);
  ctx.fillRect(sideX + 24, contentY + 154, sideW - 120, 9);

  ctx.fillStyle = "#f5f5f7";
  ctx.beginPath();
  ctx.roundRect(sideX + 24, contentY + 190, sideW - 48, 92, 12);
  ctx.fill();
  ctx.fillStyle = "#1d1d1f";
  ctx.font = "600 13px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText("Milestone 1 · Terkunci", sideX + 40, contentY + 218);
  ctx.fillStyle = "#158477";
  ctx.font = "700 16px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText("Rp1.200.000", sideX + 40, contentY + 248);

  ctx.fillStyle = "#158477";
  ctx.beginPath();
  ctx.roundRect(sideX + 24, contentY + contentH - 72, sideW - 48, 44, 22);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "600 13.5px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Konfirmasi Label", sideX + sideW / 2, contentY + contentH - 50);

  // 4. macOS Glass Dock di bawah layar
  const dockW = 390;
  const dockH = 54;
  const dockX = (W - dockW) / 2;
  const dockY = H - dockH - 14;
  ctx.fillStyle = "rgba(255, 255, 255, 0.42)";
  ctx.beginPath();
  ctx.roundRect(dockX, dockY, dockW, dockH, 16);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
  ctx.lineWidth = 1;
  ctx.stroke();

  const dockColors = ["#2b8cff", "#34c759", "#158477", "#ff9f0a", "#ff375f", "#af52de", "#5ac8fa", "#3a3a3c"];
  dockColors.forEach((col, i) => {
    const ix = dockX + 18 + i * 45;
    const iy = dockY + 9;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.roundRect(ix, iy, 36, 36, 9);
    ctx.fill();
    if (i === 2) {
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.beginPath();
      ctx.arc(ix + 18, dockY + dockH - 4, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // 5. Pantulan kaca layar anti-reflektif diagonal sangat halus
  const glare = ctx.createLinearGradient(0, 0, W * 0.75, H * 0.85);
  glare.addColorStop(0, "rgba(255, 255, 255, 0.14)");
  glare.addColorStop(0.28, "rgba(255, 255, 255, 0.04)");
  glare.addColorStop(0.45, "rgba(255, 255, 255, 0)");
  glare.addColorStop(1, "rgba(0, 0, 0, 0.05)");
  ctx.fillStyle = glare;
  ctx.fillRect(0, 0, W, H);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * MacBook Pro 14" Space Black (Apple Silicon) realistis:
 * bodi CNC aluminium anodized bead-blasted, thumb-scoop, port samping, sumur keyboard hitam penuh
 * dengan backlit & Touch ID, Force Touch trackpad kaca, engsel clutch tersembunyi, dan layar Liquid Retina XDR ber-notch.
 */
export default function MacBookPro3D() {
  const { pos, rotZ, scale, baseW, baseD, baseH, lidW, lidH, zOffset } = STUDIO_DESK.laptop;
  const spec = SPACE_BLACK;
  const lidT = 0.024;
  const bodyH = baseH * 0.92;

  const assets = useMemo(() => {
    const baseGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(baseW, baseD, 0.085), {
      depth: bodyH,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 3,
      curveSegments: 12,
    });
    const lidGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(lidW, lidH, 0.075), {
      depth: lidT,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 3,
      curveSegments: 12,
    });
    lidGeo.translate(0, lidH / 2, -lidT / 2);

    const metal = createAnodizedAluminumTextures();
    const kb = createMacBookKeyboardTextures();
    const screenTex = createMacBookScreenTexture();
    const aoTex = createMacBookShadowTexture();
    return { baseGeo, lidGeo, metal, kb, screenTex, aoTex };
  }, [baseW, baseD, bodyH, lidW, lidH, lidT]);

  useEffect(() => {
    return () => {
      assets.baseGeo.dispose();
      assets.lidGeo.dispose();
      assets.metal.map.dispose();
      assets.metal.roughnessMap.dispose();
      assets.kb.map.dispose();
      assets.kb.bumpMap.dispose();
      assets.screenTex.dispose();
      assets.aoTex.dispose();
    };
  }, [assets]);

  return (
    <group
      position={[pos[0], pos[1], DESK_TOP_Z + zOffset + 0.004]}
      rotation={[0, 0, rotZ]}
      scale={scale}
    >
      {/* Bayangan kontak rapat di atas meja kayu */}
      <mesh position={[0.04, -0.04, -zOffset - 0.001]} renderOrder={-3}>
        <planeGeometry args={[baseW + 0.56, baseD + 0.56]} />
        <meshBasicMaterial map={assets.aoTex} transparent depthWrite={false} toneMapped={false} />
      </mesh>

      {/* 4 kaki karet tipis khas MacBook Pro M-series */}
      {[
        [-baseW * 0.4, -baseD * 0.39],
        [baseW * 0.4, -baseD * 0.39],
        [-baseW * 0.4, baseD * 0.39],
        [baseW * 0.4, baseD * 0.39],
      ].map(([fx, fy], idx) => (
        <mesh key={idx} position={[fx, fy, -0.007]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.075, 0.078, 0.014, 24]} />
          <meshStandardMaterial color="#151619" roughness={0.82} />
        </mesh>
      ))}

      {/* Pelat perut bawah CNC gelap lembut untuk siluet melayang tipis */}
      <mesh position={[0, 0, 0.001]}>
        <boxGeometry args={[baseW - 0.08, baseD - 0.08, 0.01]} />
        <meshStandardMaterial color={spec.lipCutoutHex} roughness={0.42} metalness={0.7} />
      </mesh>

      {/* Sasis utama CNC aluminium anodized */}
      <mesh geometry={assets.baseGeo} castShadow receiveShadow>
        <meshPhysicalMaterial
          map={assets.metal.map}
          roughnessMap={assets.metal.roughnessMap}
          roughness={spec.roughness}
          metalness={spec.metalness}
          clearcoat={0.18}
          clearcoatRoughness={0.32}
        />
      </mesh>

      {/* Cekungan jari (thumb scoop) di tepi depan tengah */}
      <mesh position={[0, -baseD / 2 + 0.006, bodyH + 0.004]}>
        <boxGeometry args={[0.38, 0.032, 0.014]} />
        <meshStandardMaterial color={spec.lipCutoutHex} roughness={0.36} metalness={0.72} />
      </mesh>

      {/* Port sisi kanan (HDMI + USB-C + slot SDXC) yang menghadap ke panggung utama */}
      <mesh position={[baseW / 2 + 0.007, 0.24, bodyH * 0.52]}>
        <boxGeometry args={[0.006, 0.14, 0.022]} />
        <meshStandardMaterial color="#0e1013" roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh position={[baseW / 2 + 0.007, 0.04, bodyH * 0.52]}>
        <boxGeometry args={[0.006, 0.08, 0.018]} />
        <meshStandardMaterial color="#0e1013" roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh position={[baseW / 2 + 0.007, -0.15, bodyH * 0.52]}>
        <boxGeometry args={[0.006, 0.17, 0.012]} />
        <meshStandardMaterial color="#0e1013" roughness={0.5} metalness={0.4} />
      </mesh>

      {/* Dek keyboard penuh (sumur hitam + kisi speaker + Touch ID + backlit) */}
      <mesh position={[0, 0.16, bodyH + 0.0092]} receiveShadow>
        <planeGeometry args={[baseW - 0.09, 0.84]} />
        <meshStandardMaterial
          map={assets.kb.map}
          bumpMap={assets.kb.bumpMap}
          bumpScale={0.014}
          roughness={0.52}
          metalness={0.18}
        />
      </mesh>

      {/* Force Touch Trackpad kaca besar flush-recessed */}
      <mesh position={[0, -0.45, bodyH + 0.0086]} receiveShadow>
        <planeGeometry args={[0.92, 0.51]} />
        <meshStandardMaterial color={spec.trackpadRimHex} roughness={0.35} metalness={0.55} />
      </mesh>
      <mesh position={[0, -0.45, bodyH + 0.0095]} receiveShadow>
        <planeGeometry args={[0.9, 0.49]} />
        <meshPhysicalMaterial
          color={spec.trackpadHex}
          roughness={0.16}
          metalness={0.28}
          clearcoat={0.72}
          clearcoatRoughness={0.15}
        />
      </mesh>

      {/* Engsel clutch hitam matte & ventilasi belakang tersembunyi */}
      <mesh position={[0, baseD / 2 - 0.044, bodyH + 0.011]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.02, 0.02, 1.54, 24]} />
        <meshStandardMaterial color="#141518" roughness={0.34} metalness={0.58} />
      </mesh>

      {/* Tutup layar tipis Liquid Retina XDR + bezel hitam kaca + notch kamera */}
      <group position={[0, baseD / 2 - 0.04, bodyH + 0.012]} rotation={[spec.lidAngle, 0, 0]}>
        <mesh geometry={assets.lidGeo} castShadow receiveShadow>
          <meshPhysicalMaterial
            map={assets.metal.map}
            roughnessMap={assets.metal.roughnessMap}
            roughness={spec.roughness}
            metalness={spec.metalness}
            clearcoat={0.2}
            clearcoatRoughness={0.28}
          />
        </mesh>
        {/* Kaca bezel hitam penuh edge-to-edge */}
        <mesh position={[0, lidH / 2, lidT / 2 + 0.0068]}>
          <planeGeometry args={[lidW - 0.024, lidH - 0.024]} />
          <meshPhysicalMaterial
            color="#090a0c"
            roughness={0.06}
            metalness={0.08}
            clearcoat={0.96}
            clearcoatRoughness={0.05}
          />
        </mesh>
        {/* Panel display Liquid Retina XDR dengan bezel sangat tipis & notch kamera terintegrasi */}
        <mesh position={[0, lidH / 2 + 0.008, lidT / 2 + 0.0086]}>
          <planeGeometry args={[lidW - 0.072, lidH - 0.095]} />
          <meshBasicMaterial map={assets.screenTex} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}
