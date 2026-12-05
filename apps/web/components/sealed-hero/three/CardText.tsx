"use client";

import { Text } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import type * as THREE from "three";
import { useHeroTheme } from "./HeroThemeContext";

export const FONT_REGULAR = "/fonts/inter-latin-400-normal.woff";
export const FONT_MEDIUM = "/fonts/inter-latin-500-normal.woff";

export type CardTextTone = "ink" | "muted";

export default function CardText({
  children,
  weight = "regular",
  tone = "ink",
  fontSize,
  position,
  anchorX = "left",
  maxWidth,
}: {
  children: string;
  weight?: "regular" | "medium";
  tone?: CardTextTone;
  fontSize: number;
  position: readonly [number, number, number];
  anchorX?: "left" | "center" | "right";
  maxWidth?: number;
}) {
  const theme = useHeroTheme();
  const invalidate = useThree((s) => s.invalidate);
  const color = tone === "ink" ? theme.cardInk : theme.cardMuted;

  return (
    <Text
      font={weight === "medium" ? FONT_MEDIUM : FONT_REGULAR}
      fontSize={fontSize}
      color={color}
      anchorX={anchorX}
      anchorY="top"
      maxWidth={maxWidth}
      position={[position[0], position[1], position[2]]}
      onSync={(troika: THREE.Mesh) => {
        const mat = troika?.material;
        if (mat && !Array.isArray(mat) && mat.toneMapped) {
          mat.toneMapped = false;
          mat.needsUpdate = true;
        }
        invalidate();
      }}
    >
      {children}
    </Text>
  );
}
