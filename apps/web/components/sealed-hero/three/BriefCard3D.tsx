"use client";

import { useRef } from "react";
import { Text } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import type * as THREE from "three";
import { CARD_BOXES, boxSizeToThree, type PoseVariant, type ScenePose } from "../pose";
import { useHeroTheme } from "./HeroThemeContext";
import PaperCard3D from "./PaperCard3D";
import { PAPER_FRONT_Z } from "./paperMaterial";

const FONT_REGULAR = "/fonts/inter-latin-400-normal.woff";
const FONT_MEDIUM = "/fonts/inter-latin-500-normal.woff";

type BriefLine = {
  text: string;
  yOffset: number;
  fontSize: number;
  font: string;
  tone: "ink" | "muted";
};

const [CARD_W, CARD_H] = boxSizeToThree(CARD_BOXES.brief);
const PAD = 0.14;
const TEXT_X = -CARD_W / 2 + PAD;
const TEXT_TOP = CARD_H / 2 - PAD;

const LINES: readonly BriefLine[] = [
  { text: "Brief · Papan Brief", yOffset: 0, fontSize: 0.12, font: FONT_REGULAR, tone: "muted" },
  { text: "Logo kedai Kopi Senja", yOffset: 0.18, fontSize: 0.14, font: FONT_MEDIUM, tone: "ink" },
  { text: "Anggaran Rp1.200.000 · 7 hari", yOffset: 0.5, fontSize: 0.12, font: FONT_REGULAR, tone: "muted" },
  { text: "Klien: UMKM, Semarang", yOffset: 0.68, fontSize: 0.12, font: FONT_REGULAR, tone: "muted" },
];

const selectBrief = (s: ScenePose) => s.brief;

export default function BriefCard3D({
  progress,
  variant,
  onReady,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
  onReady?: () => void;
}) {
  const theme = useHeroTheme();
  const invalidate = useThree((s) => s.invalidate);
  const syncedRef = useRef(new Set<string>());
  const reportedRef = useRef(false);

  return (
    <PaperCard3D box={CARD_BOXES.brief} pose={selectBrief} progress={progress} variant={variant}>
      {LINES.map((line) => (
        <Text
          key={line.text}
          font={line.font}
          fontSize={line.fontSize}
          color={line.tone === "ink" ? theme.cardInk : theme.cardMuted}
          anchorX="left"
          anchorY="top"
          maxWidth={CARD_W - PAD * 2}
          position={[TEXT_X, TEXT_TOP - line.yOffset, PAPER_FRONT_Z]}
          onSync={(troika: THREE.Mesh) => {
            const mat = troika?.material;
            if (mat && !Array.isArray(mat) && mat.toneMapped) {
              mat.toneMapped = false;
              mat.needsUpdate = true;
            }
            invalidate();
            syncedRef.current.add(line.text);
            if (!reportedRef.current && syncedRef.current.size >= LINES.length) {
              reportedRef.current = true;
              onReady?.();
            }
          }}
        >
          {line.text}
        </Text>
      ))}
    </PaperCard3D>
  );
}
