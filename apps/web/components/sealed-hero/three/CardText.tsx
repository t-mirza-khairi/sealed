"use client";

import type { ComponentProps } from "react";
import { Text } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useHeroTheme } from "./HeroThemeContext";

export const FONT_REGULAR = "/fonts/inter-latin-400-normal.woff";
export const FONT_MEDIUM = "/fonts/inter-latin-500-normal.woff";

export type CardTextTone = "ink" | "muted";

type CardTextProps = Omit<ComponentProps<typeof Text>, "font" | "color"> & {
  weight?: "regular" | "medium";
  tone?: CardTextTone;
  font?: string;
  color?: ComponentProps<typeof Text>["color"];
};

/** Pembungkus `<Text>` Troika dengan default font/tone tema, `toneMapped={false}`, `FrontSide`, dan `invalidate()` saat sinkronisasi. */
export default function CardText({
  weight = "regular",
  tone = "ink",
  font,
  color,
  anchorX = "left",
  anchorY = "top",
  onSync,
  ...props
}: CardTextProps) {
  const theme = useHeroTheme();
  const invalidate = useThree((s) => s.invalidate);
  const resolvedFont = font ?? (weight === "medium" ? FONT_MEDIUM : FONT_REGULAR);
  const resolvedColor = color ?? (tone === "muted" ? theme.cardMuted : theme.cardInk);

  return (
    <Text
      font={resolvedFont}
      color={resolvedColor}
      anchorX={anchorX}
      anchorY={anchorY}
      {...props}
      onSync={(troika) => {
        const mesh = troika as THREE.Mesh;
        const mat = mesh?.material;
        if (mat && !Array.isArray(mat)) {
          let dirty = false;
          if (mat.toneMapped) {
            mat.toneMapped = false;
            dirty = true;
          }
          if (mat.side !== THREE.FrontSide) {
            mat.side = THREE.FrontSide;
            dirty = true;
          }
          if (dirty) mat.needsUpdate = true;
        }
        onSync?.(troika);
        invalidate();
      }}
    />
  );
}
