import { smoothValueNoise } from "./paperMaterial.ts";

export interface StudioWallBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

export interface StudioWindowOpening {
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
  readonly top: number;
}

export interface StudioWallSlab {
  readonly id: "left" | "right" | "bottom" | "top";
  readonly cx: number;
  readonly cy: number;
  readonly width: number;
  readonly height: number;
}

export const CREAM_WALL_PAINT = {
  rgb: [231, 222, 206] as const,
  variation: 13,
  stippleAmp: 14,
  rollerStretch: 1.35,
  revealColor: "#d6cab6",
  soffitColor: "#c4b7a2",
  baseboardColor: "#f3efe7",
  sillColor: "#e5ded2",
  roughness: 0.89,
  bumpScale: 0.021,
} as const;

export const STUDIO_WALL_BOUNDS: StudioWallBounds = {
  minX: -14,
  maxX: 14,
  minY: -0.8,
  maxY: 8.0,
} as const;

export const STUDIO_WINDOW_OPENING: StudioWindowOpening = {
  left: -0.4,
  right: 3.5,
  bottom: 0.24,
  top: 3.95,
} as const;

export const OUTDOOR_PHOTO_PLANE = {
  cx: (STUDIO_WINDOW_OPENING.left + STUDIO_WINDOW_OPENING.right) / 2 + 0.5,
  cy: 0.65,
  z: -1.55,
  width: 8.8,
  height: 4.95,
} as const;

export function computeStudioWallSlabs(
  wall: StudioWallBounds,
  win: StudioWindowOpening,
): StudioWallSlab[] {
  const wallH = wall.maxY - wall.minY;
  const wallCy = (wall.minY + wall.maxY) / 2;
  const winW = win.right - win.left;
  const winCx = (win.left + win.right) / 2;

  return [
    {
      id: "left",
      cx: (wall.minX + win.left) / 2,
      cy: wallCy,
      width: win.left - wall.minX,
      height: wallH,
    },
    {
      id: "right",
      cx: (win.right + wall.maxX) / 2,
      cy: wallCy,
      width: wall.maxX - win.right,
      height: wallH,
    },
    {
      id: "bottom",
      cx: winCx,
      cy: (wall.minY + win.bottom) / 2,
      width: winW,
      height: win.bottom - wall.minY,
    },
    {
      id: "top",
      cx: winCx,
      cy: (win.top + wall.maxY) / 2,
      width: winW,
      height: wall.maxY - win.top,
    },
  ];
}

export function generateCreamPaintTextureData(size = 512): {
  color: Uint8Array;
  bump: Uint8Array;
  roughness: Uint8Array;
} {
  const [br, bg, bb] = CREAM_WALL_PAINT.rgb;
  const color = new Uint8Array(size * size * 4);
  const bump = new Uint8Array(size * size * 4);
  const roughness = new Uint8Array(size * size * 4);

  const seedBase = 257;
  const clampByte = (val: number) => Math.max(0, Math.min(255, Math.round(val)));

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const broad = smoothValueNoise(u * 4, v * 2, seedBase, 4) - 0.5;
      const roller = smoothValueNoise(u * 12, v * 4, seedBase + 17, 12) - 0.5;
      const skim = smoothValueNoise(u * 24, v * 24, seedBase + 37, 24) - 0.5;
      const stipple1 = smoothValueNoise(u * 64, v * 64, seedBase + 71, 64) - 0.5;
      const stipple2 = smoothValueNoise(u * 128, v * 128, seedBase + 113, 128) - 0.5;

      const tonalDelta =
        (broad * 0.52 + roller * 0.28 + skim * 0.14 + stipple1 * 0.06) * CREAM_WALL_PAINT.variation * 2.2;
      const microTone = stipple2 * CREAM_WALL_PAINT.stippleAmp * 0.35;

      const idx = (y * size + x) * 4;
      color[idx] = clampByte(br + tonalDelta + microTone);
      color[idx + 1] = clampByte(bg + tonalDelta + microTone);
      color[idx + 2] = clampByte(bb + tonalDelta + microTone);
      color[idx + 3] = 255;

      const bByte = clampByte(
        128 +
          broad * 26 +
          skim * 34 +
          stipple1 * CREAM_WALL_PAINT.stippleAmp * 3.8 +
          stipple2 * CREAM_WALL_PAINT.stippleAmp * 2.9,
      );
      bump[idx] = bByte;
      bump[idx + 1] = bByte;
      bump[idx + 2] = bByte;
      bump[idx + 3] = 255;

      const rByte = clampByte(
        Math.max(150, Math.min(248, 216 - broad * 24 - roller * 18 - stipple1 * 26 + stipple2 * 14)),
      );
      roughness[idx] = rByte;
      roughness[idx + 1] = rByte;
      roughness[idx + 2] = rByte;
      roughness[idx + 3] = 255;
    }
  }

  return { color, bump, roughness };
}
