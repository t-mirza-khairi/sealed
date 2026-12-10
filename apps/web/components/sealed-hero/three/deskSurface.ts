import * as THREE from "three";
import { createRoundedRectShape, smoothValueNoise } from "./paperMaterial.ts";

/** Bidang penerima bayangan berada tepat di atas permukaan meja studio. */
export const DESK_SHADOW_Z = -0.06;

/** Z puncak meja kerja studio horizontal, tepat di bawah bidang bayangan agar tidak z-fighting. */
export const DESK_TOP_Z = -0.064;

/** Pengulangan default tekstur serat kayu prosedural. */
export const DESK_WOOD_REPEAT = [10, 4.5] as const;

/** Dimensi, posisi prop sudut, dan palet meja kerja studio horizontal (Varian B). */
export const STUDIO_DESK = {
  tableTop: "#f9fafb",
  tableBackEdge: "#dde2e8",
  tableFrontLip: "#cbd3dc",
  wallShadowTint: "#8c9fa0",
  grain: "#cbd2dc",
  grainHighlight: "#ffffff",
  grainOpacity: 0.18,
  grainRepeat: DESK_WOOD_REPEAT,
  tableW: 24,
  tableH: 9.6,
  backEdgeY: 2.65,
  tableCenterY: 2.65 - 9.6 / 2,
  matFill: "#e2f4f1",
  matBorder: "#b4e1d9",
  matW: 4.5,
  matH: 3.1,
  matX: 0,
  matY: 0.85,
  matRadius: 0.16,
  matBorderPad: 0.05,
  matBorderRadius: 0.18,
  laptop: {
    pos: [-2.72, 1.42] as readonly [number, number],
    rotZ: -0.22,
    scale: 0.74,
    baseW: 2.25,
    baseD: 1.56,
    baseH: 0.055,
    lidW: 2.2,
    lidH: 1.42,
    lidT: 0.036,
    zOffset: 0.012,
  },
  mug: {
    pos: [2.52, 1.48] as readonly [number, number],
    scale: 0.9,
    saucerRadius: 0.55,
    cupOuterRadius: 0.36,
    cupHeight: 0.455,
  },
  layers: {
    tableZ: DESK_TOP_Z - 0.012,
    grainZ: DESK_TOP_Z - 0.01,
    backEdgeZ: DESK_TOP_Z - 0.008,
    backShadowZ: DESK_TOP_Z - 0.007,
    matBorderZ: DESK_TOP_Z - 0.005,
    matZ: DESK_TOP_Z - 0.002,
  },
} as const;

export type DeskWoodColors = {
  readonly grain: string;
  readonly highlight: string;
};

function parseHexRgb(hex: string): readonly [number, number, number] {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

/**
 * Tekstur serat kayu meja kerja yang tileable dan deterministik dengan kanal alpha translucent,
 * sehingga warna dasar meja studio tetap menyatu halus tanpa garis sambung.
 */
export function generateDeskWoodTextureData(size = 512, colors: DeskWoodColors): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  const grainRgb = parseHexRgb(colors.grain);
  const highlightRgb = parseHexRgb(colors.highlight);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Kedua pengali sumbu harus kelipatan bulat `period` karena `hash2D` membungkus X dan Y dengan period sama.
      const plank = smoothValueNoise(u * 2, v * 4, 211, 2);
      const warp = smoothValueNoise(u * 4, v * 4, 223, 4);
      const ring = 0.5 + 0.5 * Math.sin((v * 5 + warp * 1.4) * Math.PI * 2);
      const fiber = smoothValueNoise(u * 6, v * 48, 241, 6);
      const pore = smoothValueNoise(u * 16, v * 64, 257, 16);

      const tone = ring * 0.42 + fiber * 0.34 + plank * 0.14 + pore * 0.1;
      const idx = (y * size + x) * 4;

      if (tone < 0.48) {
        const strength = (0.48 - tone) / 0.48;
        data[idx] = grainRgb[0];
        data[idx + 1] = grainRgb[1];
        data[idx + 2] = grainRgb[2];
        data[idx + 3] = Math.round(strength * 78);
      } else if (tone > 0.52) {
        const strength = (tone - 0.52) / 0.48;
        data[idx] = highlightRgb[0];
        data[idx + 1] = highlightRgb[1];
        data[idx + 2] = highlightRgb[2];
        data[idx + 3] = Math.round(strength * 48);
      } else {
        data[idx] = grainRgb[0];
        data[idx + 1] = grainRgb[1];
        data[idx + 2] = grainRgb[2];
        data[idx + 3] = 2;
      }
    }
  }

  return data;
}

export function createDeskWoodTexture(colors: DeskWoodColors, size = 512): THREE.DataTexture {
  const tex = new THREE.DataTexture(generateDeskWoodTextureData(size, colors), size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(...DESK_WOOD_REPEAT);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** Geometri alas meja (desk mat) mint matte dan garis pinggirnya. */
export function createDeskMatGeometries(): {
  matGeo: THREE.ShapeGeometry;
  matBorderGeo: THREE.ShapeGeometry;
} {
  const matGeo = new THREE.ShapeGeometry(
    createRoundedRectShape(STUDIO_DESK.matW, STUDIO_DESK.matH, STUDIO_DESK.matRadius),
    10,
  );
  const matBorderGeo = new THREE.ShapeGeometry(
    createRoundedRectShape(
      STUDIO_DESK.matW + STUDIO_DESK.matBorderPad,
      STUDIO_DESK.matH + STUDIO_DESK.matBorderPad,
      STUDIO_DESK.matBorderRadius,
    ),
    10,
  );
  return { matGeo, matBorderGeo };
}

/** Geometri bodi dasar dan tutup layar laptop terbuka untuk prop sudut kiri meja. */
export function createLaptopGeometries(): {
  baseGeo: THREE.ExtrudeGeometry;
  lidGeo: THREE.ExtrudeGeometry;
} {
  const { baseW, baseD, baseH, lidW, lidH, lidT } = STUDIO_DESK.laptop;
  const baseGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(baseW, baseD, 0.09), {
    depth: baseH,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 8,
  });
  const lidGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(lidW, lidH, 0.08), {
    depth: lidT,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 8,
  });
  lidGeo.translate(0, lidH / 2, -lidT / 2);
  return { baseGeo, lidGeo };
}

const CUP_PROFILE: readonly (readonly [number, number])[] = [
  [0.0, 0.025],
  [0.24, 0.025],
  [0.29, 0.05],
  [0.33, 0.18],
  [0.355, 0.38],
  [0.36, 0.44],
  [0.34, 0.455],
  [0.315, 0.44],
  [0.295, 0.16],
  [0.24, 0.08],
  [0.0, 0.08],
];

const SAUCER_PROFILE: readonly (readonly [number, number])[] = [
  [0.0, 0.0],
  [0.32, 0.0],
  [0.44, 0.012],
  [0.54, 0.042],
  [0.55, 0.052],
  [0.525, 0.056],
  [0.42, 0.028],
  [0.28, 0.022],
  [0.0, 0.022],
];

/** Geometri cangkir keramik berongga dan tatakan (saucer) berdiri menghadap +Z di atas meja. */
export function createCoffeeMugGeometries(): {
  cupGeo: THREE.LatheGeometry;
  saucerGeo: THREE.LatheGeometry;
} {
  const cupGeo = new THREE.LatheGeometry(
    CUP_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)),
    48,
  );
  cupGeo.rotateX(Math.PI / 2);

  const saucerGeo = new THREE.LatheGeometry(
    SAUCER_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)),
    48,
  );
  saucerGeo.rotateX(Math.PI / 2);

  return { cupGeo, saucerGeo };
}
