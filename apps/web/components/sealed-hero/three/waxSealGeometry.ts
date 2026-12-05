import * as THREE from "three";
import { WORLD_UNIT, elementToThree, type CardBox, type ElementPose, type SealPose, type Vec3 } from "../pose.ts";
import { PAPER_FRONT_Z, smoothValueNoise } from "./paperMaterial.ts";

export const SEAL_SIZE = 0.84;
export const SEAL_SCALE = 0.0084;
export const SEAL_SPOT = { x: 0, y: 0.18 } as const;
export const SEAL_BASE_Z = PAPER_FRONT_Z + 0.008;
export const SEAL_RESIDUE_Z = PAPER_FRONT_Z + 0.004;
export const SEAL_SHADOW_Z = PAPER_FRONT_Z + 0.0035;

export const SEAL_BOX: CardBox = { left: 108, top: 90, width: 84, height: 84 };
export const OPEN_PILL_BOX: CardBox = { left: 72, top: 316, width: 156, height: 30 };
export const OPEN_PILL_LABEL = "File asli terbuka";

export function svgToSeal(sx: number, sy: number): readonly [number, number] {
  return [(sx - 50) * SEAL_SCALE, (50 - sy) * SEAL_SCALE];
}

export const CRACK_ORIGIN = svgToSeal(49, 48);

export type SealFragmentThree = {
  position: Vec3;
  rotation: Vec3;
  scale: number;
  opacity: number;
  visible: boolean;
};

export type SealThree = {
  bodyVisible: boolean;
  bodyOpacity: number;
  lockVisible: boolean;
  lockOpacity: number;
  crackVisible: boolean;
  crackOpacity: number;
  crackScale: number;
  residueVisible: boolean;
  residueOpacity: number;
  shadow: {
    visible: boolean;
    offset: readonly [number, number];
    opacity: number;
  };
  fragments: readonly SealFragmentThree[];
};

/** Pemetaan pose segel lilin (`SealPose`) ke parameter mesh, retakan, residu, dan 6 fragmen di ruang three.js. */
export function sealToThree(seal: SealPose, previewOpacity: number): SealThree {
  const bodyOpacity = previewOpacity * seal.opacity;
  const lockOpacity = bodyOpacity * seal.lockOpacity;
  const crackOpacity = seal.opacity > 0 ? previewOpacity * Math.min(1, seal.crack * 2.5) : 0;
  const residueOpacity = previewOpacity * seal.residueOpacity;
  const shadowOpacity = previewOpacity * seal.shadow.opacity;

  return {
    bodyVisible: bodyOpacity > 0.001,
    bodyOpacity,
    lockVisible: lockOpacity > 0.001,
    lockOpacity,
    crackVisible: crackOpacity > 0.001,
    crackOpacity,
    crackScale: 0.15 + 0.85 * seal.crack,
    residueVisible: residueOpacity > 0.001,
    residueOpacity,
    shadow: {
      visible: shadowOpacity > 0.001,
      offset: [seal.shadow.offsetX * WORLD_UNIT + 0, -seal.shadow.offsetY * WORLD_UNIT + 0],
      opacity: shadowOpacity,
    },
    fragments: seal.fragments.map((f) => {
      const t = elementToThree(f);
      const opacity = previewOpacity * t.opacity;
      return {
        position: t.position,
        rotation: t.rotation,
        scale: t.scale,
        opacity,
        visible: opacity > 0.001,
      };
    }),
  };
}

export type OpenPillThree = {
  position: Vec3;
  scale: number;
  opacity: number;
  visible: boolean;
};

/** Pemetaan pose pill "File asli terbuka" di bawah kartu Preview ke ruang three.js. */
export function openPillToThree(openPill: ElementPose, previewOpacity: number): OpenPillThree {
  const t = elementToThree(openPill, OPEN_PILL_BOX);
  const opacity = previewOpacity * t.opacity;
  return {
    position: [t.position[0], t.position[1], PAPER_FRONT_Z + t.position[2]],
    scale: t.scale,
    opacity,
    visible: opacity > 0.001,
  };
}

type SvgPoint = readonly [number, number];

type RayDef = {
  readonly clip: readonly SvgPoint[];
  readonly crack: readonly SvgPoint[];
};

const RAYS: readonly RayDef[] = [
  {
    clip: [[49, 48], [45, 35], [41, 22], [34, -5]],
    crack: [[49, 48], [45, 35], [41, 22], [38, 11]],
  },
  {
    clip: [[49, 48], [61, 40], [75, 33], [105, 14]],
    crack: [[49, 48], [61, 40], [75, 33], [84, 26]],
  },
  {
    clip: [[49, 48], [63, 54], [79, 59], [106, 74]],
    crack: [[49, 48], [63, 54], [79, 59], [87, 64]],
  },
  {
    clip: [[49, 48], [52, 63], [49, 78], [53, 106]],
    crack: [[49, 48], [52, 63], [49, 78], [51, 90]],
  },
  {
    clip: [[49, 48], [36, 57], [23, 67], [-6, 84]],
    crack: [[49, 48], [36, 57], [23, 67], [16, 74]],
  },
  {
    clip: [[49, 48], [34, 44], [18, 39], [-6, 30]],
    crack: [[49, 48], [34, 44], [18, 39], [12, 37]],
  },
];

// Kontur organik 8-segmen Bezier kubik yang sama persis dengan SEAL_OUTLINE di WaxSeal.tsx.
const OUTLINE_CUBICS: readonly [SvgPoint, SvgPoint, SvgPoint][] = [
  [[61, 8], [72, 12], [80, 20]],
  [[88, 28], [92, 38], [91, 49]],
  [[90, 61], [88, 73], [79, 81]],
  [[70, 89], [60, 92], [49, 91]],
  [[37, 90], [25, 89], [17, 79]],
  [[9, 69], [8, 58], [10, 46]],
  [[12, 34], [14, 23], [23, 16]],
  [[32, 9], [38, 10], [49, 9]],
];

function vec2(pt: SvgPoint): THREE.Vector2 {
  const [x, y] = svgToSeal(pt[0], pt[1]);
  return new THREE.Vector2(x, y);
}

function ensureWinding(pts: THREE.Vector2[], clockwise: boolean): THREE.Vector2[] {
  const copy = pts.map((p) => p.clone());
  if (THREE.ShapeUtils.isClockWise(copy) !== clockwise) copy.reverse();
  return copy;
}

function sampleSealOutline(divisions = 96): THREE.Vector2[] {
  const path = new THREE.Path();
  const start = vec2([49, 9]);
  path.moveTo(start.x, start.y);
  for (const [c1, c2, end] of OUTLINE_CUBICS) {
    const p1 = vec2(c1);
    const p2 = vec2(c2);
    const p3 = vec2(end);
    path.bezierCurveTo(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y);
  }
  return ensureWinding(path.getSpacedPoints(divisions).slice(0, -1), false);
}

/** Cincin bibir lilin organik 3D dengan bevel halus dan lubang tengah untuk cekungan cap. */
export function createWaxRimGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape(sampleSealOutline());
  shape.closePath();

  const hole = new THREE.Path();
  hole.absarc(0, 0, 27 * SEAL_SCALE, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const bevelThickness = 0.018;
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness,
    bevelSize: 0.02,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geom.translate(0, 0, bevelThickness);
  return geom;
}

/** Cekungan tengah segel lilin yang lebih rendah dari bibir luar sebagai dasar emboss gembok. */
export function createWaxBasinGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 27 * SEAL_SCALE + 0.018, 0, Math.PI * 2, false);

  const bevelThickness = 0.006;
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.034,
    bevelEnabled: true,
    bevelThickness,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 24,
  });
  geom.translate(0, 0, bevelThickness);
  return geom;
}

/** Emboss gembok 3D (shackle + badan membulat dengan lubang kunci tembus) di atas cekungan segel. */
export function createWaxPadlockGeometry(): THREE.ExtrudeGeometry {
  const [, shackleCy] = svgToSeal(50, 40.5);
  const [, legBottomY] = svgToSeal(50, 47);
  const rOut = 8.6 * SEAL_SCALE;
  const rIn = 5.4 * SEAL_SCALE;

  const shacklePath = new THREE.Path();
  shacklePath.moveTo(-rOut, legBottomY);
  shacklePath.lineTo(-rOut, shackleCy);
  shacklePath.absarc(0, shackleCy, rOut, Math.PI, 0, true);
  shacklePath.lineTo(rOut, legBottomY);
  shacklePath.lineTo(rIn, legBottomY);
  shacklePath.lineTo(rIn, shackleCy);
  shacklePath.absarc(0, shackleCy, rIn, 0, Math.PI, false);
  shacklePath.lineTo(-rIn, legBottomY);
  const shackle = new THREE.Shape(ensureWinding(shacklePath.getPoints(12).slice(0, -1), false));
  shackle.closePath();

  const [bx0, byBottom] = svgToSeal(37.4, 63);
  const [bx1, byTop] = svgToSeal(62.6, 46);
  const br = 2.6 * SEAL_SCALE;
  const body = new THREE.Shape();
  body.moveTo(bx0 + br, byBottom);
  body.lineTo(bx1 - br, byBottom);
  body.quadraticCurveTo(bx1, byBottom, bx1, byBottom + br);
  body.lineTo(bx1, byTop - br);
  body.quadraticCurveTo(bx1, byTop, bx1 - br, byTop);
  body.lineTo(bx0 + br, byTop);
  body.quadraticCurveTo(bx0, byTop, bx0, byTop - br);
  body.lineTo(bx0, byBottom + br);
  body.quadraticCurveTo(bx0, byBottom, bx0 + br, byBottom);

  // Lubang kunci (CW) dari SVG cx=50, cy=52, r=2 + batang trapesium sampai y=58.2
  const [, keyCy] = svgToSeal(50, 52);
  const [, keyStemTopY] = svgToSeal(50, 53.5);
  const [, keyStemBottomY] = svgToSeal(50, 58.2);
  const keyR = 2 * SEAL_SCALE;
  const stemTopHalf = 1.2 * SEAL_SCALE;
  const stemBotHalf = 1.8 * SEAL_SCALE;
  const keyPts: THREE.Vector2[] = [];
  const arcSteps = 10;
  const startAngle = -Math.asin((keyCy - keyStemTopY) / keyR);
  const endAngle = Math.PI - startAngle;
  for (let i = 0; i <= arcSteps; i++) {
    const theta = startAngle + ((endAngle - startAngle) * i) / arcSteps;
    keyPts.push(new THREE.Vector2(Math.cos(theta) * keyR, keyCy + Math.sin(theta) * keyR));
  }
  keyPts.push(new THREE.Vector2(-stemTopHalf, keyStemTopY));
  keyPts.push(new THREE.Vector2(-stemBotHalf, keyStemBottomY));
  keyPts.push(new THREE.Vector2(stemBotHalf, keyStemBottomY));
  keyPts.push(new THREE.Vector2(stemTopHalf, keyStemTopY));
  const keyhole = new THREE.Path(ensureWinding(keyPts, true));
  keyhole.closePath();
  body.holes.push(keyhole);

  const bevelThickness = 0.004;
  const geom = new THREE.ExtrudeGeometry([shackle, body], {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness,
    bevelSize: 0.0035,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geom.translate(0, 0, bevelThickness);
  return geom;
}

/** 6 garis retak radial bergerigi berpusat di asal (relatif ke `CRACK_ORIGIN`) untuk diskalakan oleh `crackScale`. */
export function createWaxCracksGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const [ox, oy] = CRACK_ORIGIN;

  for (const ray of RAYS) {
    const pts = ray.crack.map(([sx, sy]) => {
      const [x, y] = svgToSeal(sx, sy);
      return [x - ox, y - oy] as const;
    });
    const segCount = pts.length - 1;
    for (let i = 0; i < segCount; i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[i + 1];
      const dx = bx - ax;
      const dy = by - ay;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const w0 = 0.008 * (1 - (i / segCount) * 0.45);
      const w1 = 0.008 * (1 - ((i + 1) / segCount) * 0.55);

      const axL = ax + nx * w0;
      const ayL = ay + ny * w0;
      const axR = ax - nx * w0;
      const ayR = ay - ny * w0;
      const bxL = bx + nx * w1;
      const byL = by + ny * w1;
      const bxR = bx - nx * w1;
      const byR = by - ny * w1;

      positions.push(axL, ayL, 0, axR, ayR, 0, bxL, byL, 0);
      positions.push(axR, ayR, 0, bxR, byR, 0, bxL, byL, 0);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

type OutlineHit = {
  readonly point: THREE.Vector2;
  readonly edgeIndex: number;
  readonly edgeParam: number;
};

function intersectSegment(
  a: THREE.Vector2,
  b: THREE.Vector2,
  c: THREE.Vector2,
  d: THREE.Vector2,
): { t: number; u: number; point: THREE.Vector2 } | null {
  const rX = b.x - a.x;
  const rY = b.y - a.y;
  const sX = d.x - c.x;
  const sY = d.y - c.y;
  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) < 1e-10) return null;
  const qpx = c.x - a.x;
  const qpy = c.y - a.y;
  const t = (qpx * sY - qpy * sX) / denom;
  const u = (qpx * rY - qpy * rX) / denom;
  if (t < 0 || t > 1 || u < -1e-6 || u > 1 + 1e-6) return null;
  return {
    t,
    u: Math.max(0, Math.min(1, u)),
    point: new THREE.Vector2(a.x + t * rX, a.y + t * rY),
  };
}

function findRayOutlineHit(ray: RayDef, outline: readonly THREE.Vector2[]): OutlineHit {
  const segA = vec2(ray.crack[2]);
  const segB = vec2(ray.clip[3]);
  const n = outline.length;
  let best: OutlineHit | null = null;
  let bestT = Infinity;

  for (let k = 0; k < n; k++) {
    const hit = intersectSegment(segA, segB, outline[k], outline[(k + 1) % n]);
    if (hit && hit.t < bestT) {
      bestT = hit.t;
      best = { point: hit.point, edgeIndex: k, edgeParam: hit.u };
    }
  }
  if (!best) throw new Error("Ray did not intersect wax seal outline");
  return best;
}

function polygonCentroid(pts: readonly THREE.Vector2[]): readonly [number, number] {
  let area2 = 0;
  let cx = 0;
  let cy = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const cross = a.x * b.y - b.x * a.y;
    area2 += cross;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }
  if (Math.abs(area2) < 1e-9) {
    let sx = 0;
    let sy = 0;
    for (const p of pts) {
      sx += p.x;
      sy += p.y;
    }
    return [sx / n, sy / n];
  }
  return [cx / (3 * area2), cy / (3 * area2)];
}

export type WaxShardGeometry = {
  readonly index: number;
  readonly centroid: readonly [number, number];
  readonly geometry: THREE.ExtrudeGeometry;
};

/** 6 keping segel lilin 3D terpisah di sepanjang garis retak radial, berpusat pada centroid masing-masing. */
export function createWaxShardGeometries(): readonly WaxShardGeometry[] {
  const outline = sampleSealOutline(144);
  const n = outline.length;
  const hits = RAYS.map((ray) => findRayOutlineHit(ray, outline));

  return RAYS.map((ray, i) => {
    const nextIdx = (i + 1) % RAYS.length;
    const nextRay = RAYS[nextIdx];
    const hitA = hits[i];
    const hitB = hits[nextIdx];

    const pts: THREE.Vector2[] = [
      vec2(ray.crack[0]),
      vec2(ray.crack[1]),
      vec2(ray.crack[2]),
      hitA.point.clone(),
    ];

    // Berjalan searah jarum jam (indeks menurun di outline CCW) dari hitA ke hitB.
    if (hitA.edgeIndex !== hitB.edgeIndex || hitB.edgeParam > hitA.edgeParam) {
      let k = hitA.edgeIndex;
      for (let step = 0; step < n; step++) {
        pts.push(outline[k].clone());
        if (k === (hitB.edgeIndex + 1) % n) break;
        k = (k - 1 + n) % n;
      }
    }

    pts.push(hitB.point.clone(), vec2(nextRay.crack[2]), vec2(nextRay.crack[1]));

    const ccw = ensureWinding(pts, false);
    const centroid = polygonCentroid(ccw);
    const localPts = ccw.map((p) => new THREE.Vector2(p.x - centroid[0], p.y - centroid[1]));
    const shape = new THREE.Shape(localPts);
    shape.closePath();

    const bevelThickness = 0.014;
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness,
      bevelSize: 0.01,
      bevelSegments: 2,
      curveSegments: 8,
    });
    geometry.translate(0, 0, bevelThickness);

    return { index: i, centroid, geometry };
  });
}

export type WaxResidueGeometries = {
  readonly stainRing: THREE.ShapeGeometry;
  readonly crumbs: readonly {
    readonly position: readonly [number, number];
    readonly geometry: THREE.ExtrudeGeometry;
  }[];
};

const RESIDUE_CRUMB_SPECS: readonly { svg: SvgPoint; rx: number; ry: number; rot: number }[] = [
  { svg: [23.5, 35.5], rx: 2.6, ry: 2.1, rot: -0.4 },
  { svg: [75, 30.5], rx: 2.4, ry: 2.0, rot: 0.5 },
  { svg: [76.5, 68], rx: 2.8, ry: 2.2, rot: -0.2 },
  { svg: [36.5, 81.5], rx: 2.7, ry: 2.1, rot: 0.35 },
  { svg: [52, 49], rx: 2.2, ry: 1.9, rot: -0.55 },
];

/** Residu lilin di permukaan kertas setelah segel pecah: cincin noda datar + 5 serpihan 3D kecil. */
export function createWaxResidueGeometries(): WaxResidueGeometries {
  const outer = sampleSealOutline(72).map((p) => p.multiplyScalar(0.84));
  const stainShape = new THREE.Shape(outer);
  stainShape.closePath();
  const innerHole = new THREE.Path();
  innerHole.absarc(0, 0, 21 * SEAL_SCALE, 0, Math.PI * 2, true);
  stainShape.holes.push(innerHole);
  const stainRing = new THREE.ShapeGeometry(stainShape, 10);

  const crumbs = RESIDUE_CRUMB_SPECS.map((spec, idx) => {
    const position = svgToSeal(spec.svg[0], spec.svg[1]);
    const pts: THREE.Vector2[] = [];
    const steps = 12;
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2;
      const wobble = 1 + 0.16 * Math.sin(a * 3 + idx * 1.7);
      const lx = Math.cos(a) * spec.rx * SEAL_SCALE * wobble;
      const ly = Math.sin(a) * spec.ry * SEAL_SCALE * wobble;
      const cosR = Math.cos(spec.rot);
      const sinR = Math.sin(spec.rot);
      pts.push(new THREE.Vector2(lx * cosR - ly * sinR, lx * sinR + ly * cosR));
    }
    const shape = new THREE.Shape(ensureWinding(pts, false));
    shape.closePath();
    const bevelThickness = 0.003;
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: 0.006,
      bevelEnabled: true,
      bevelThickness,
      bevelSize: 0.003,
      bevelSegments: 2,
      curveSegments: 6,
    });
    geometry.translate(0, 0, bevelThickness);
    return { position, geometry };
  });

  return { stainRing, crumbs };
}

/** Peta bump prosedural deterministik untuk riak halus lilin tuang. */
export function generateWaxBumpTextureData(size = 128): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const low = smoothValueNoise(u * 4, v * 4, 103, 4);
      const mid = smoothValueNoise(u * 10, v * 10, 211, 10);
      const fine = smoothValueNoise(u * 24, v * 24, 307, 24);
      const val = low * 0.55 + mid * 0.3 + fine * 0.15;
      const byte = Math.max(0, Math.min(255, Math.round(val * 255)));
      const idx = (y * size + x) * 4;
      data[idx] = byte;
      data[idx + 1] = byte;
      data[idx + 2] = byte;
      data[idx + 3] = 255;
    }
  }
  return data;
}

let cachedWaxBumpTexture: THREE.DataTexture | null = null;

/** Singleton `bumpMap` lilin agar segel utuh dan 6 fragmennya berbagi satu tekstur GPU. */
export function getWaxBumpTexture(): THREE.DataTexture {
  if (!cachedWaxBumpTexture) {
    const size = 128;
    const tex = new THREE.DataTexture(generateWaxBumpTextureData(size), size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    cachedWaxBumpTexture = tex;
  }
  return cachedWaxBumpTexture;
}
