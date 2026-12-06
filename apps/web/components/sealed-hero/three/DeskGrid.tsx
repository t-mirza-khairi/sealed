"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useHeroTheme } from "./HeroThemeContext";

const SIZE = 14;
const TEX_PX = 1024;
const CELLS = 40;

/** Kisi titik putih dengan pudar radial ke tepi; warna akhirnya dari `color` material. */
function createDotTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = TEX_PX;
  const ctx = canvas.getContext("2d")!;
  const cell = TEX_PX / CELLS;
  const mid = TEX_PX / 2;
  for (let i = 0; i < CELLS; i++) {
    for (let j = 0; j < CELLS; j++) {
      const x = (i + 0.5) * cell;
      const y = (j + 0.5) * cell;
      const fade = Math.max(0, 1 - Math.hypot(x - mid, y - mid) / mid) ** 1.4;
      if (fade <= 0) continue;
      ctx.fillStyle = `rgba(255,255,255,${fade})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

/** Meja tempat kartu berpijak: kisi titik tipis yang ikut perspektif kamera. */
export default function DeskGrid({ z }: { z: number }) {
  const theme = useHeroTheme();
  const texture = useMemo(createDotTexture, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh position={[0, 0, z]} renderOrder={-2}>
      <planeGeometry args={[SIZE, SIZE]} />
      <meshBasicMaterial
        map={texture}
        color={theme.gridDot}
        opacity={theme.gridOpacity}
        transparent
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}
