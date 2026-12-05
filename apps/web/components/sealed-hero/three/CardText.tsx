"use client";

import type { ComponentProps } from "react";
import { Text } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";

export const FONT_REGULAR = "/fonts/inter-latin-400-normal.woff";
export const FONT_MEDIUM = "/fonts/inter-latin-500-normal.woff";

type CardTextProps = ComponentProps<typeof Text>;

/** Pembungkus `<Text>` Troika dengan `toneMapped={false}`, `FrontSide`, dan `invalidate()` saat sinkronisasi. */
export default function CardText({ onSync, ...props }: CardTextProps) {
  const invalidate = useThree((s) => s.invalidate);

  return (
    <Text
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
