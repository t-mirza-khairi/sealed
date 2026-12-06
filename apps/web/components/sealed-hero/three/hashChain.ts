import * as THREE from "three";
import type { Vec3 } from "../pose.ts";
import { clamp01 } from "../timeline.ts";
import { PAPER_FRONT_Z } from "./paperMaterial.ts";

export const HASH_THREAD_RADIUS = 0.012;
export const HASH_THREAD_TUBULAR_SEGMENTS = 24;
export const HASH_THREAD_RADIAL_SEGMENTS = 6;

const THREAD_Z_OFFSET = 0.012;
const THREAD_ARC_Y = 0.032;
const THREAD_ARC_Z = 0.018;

export type FolderSheetPose = {
  readonly width: number;
  readonly height: number;
  readonly x: number;
  readonly top: number;
  readonly z: number;
  readonly tilt: number;
};

export type FolderSheets = {
  readonly contract: FolderSheetPose;
  readonly addendum: FolderSheetPose;
  readonly receipt: FolderSheetPose;
};

export type HashChainAnchors = {
  readonly contract: Vec3;
  readonly addendum: Vec3;
  readonly receipt: Vec3;
};

function sheetAnchor(sheet: FolderSheetPose, folderHeight: number, localX: number, topInset: number): Vec3 {
  const localY = sheet.height / 2 - topInset;
  const cos = Math.cos(sheet.tilt);
  const sin = Math.sin(sheet.tilt);
  const cx = sheet.x;
  const cy = folderHeight / 2 - sheet.top - sheet.height / 2;
  return [
    cx + localX * cos - localY * sin,
    cy + localX * sin + localY * cos,
    PAPER_FRONT_Z + sheet.z + THREAD_Z_OFFSET,
  ];
}

/** Hitung titik ujung benang hash di ruang lokal map dari pose dokumen terselip di `FOLDER.sheets`. */
export function hashChainAnchors(sheets: FolderSheets, folderHeight: number): HashChainAnchors {
  return {
    contract: sheetAnchor(sheets.contract, folderHeight, -0.1, 0.025),
    addendum: sheetAnchor(sheets.addendum, folderHeight, -0.14, 0.035),
    receipt: sheetAnchor(sheets.receipt, folderHeight, 0, 0.035),
  };
}

/** Kurva benang tipis penghubung dua titik dokumen di map Paket Bukti. */
export function createHashThreadGeometry(from: Vec3, to: Vec3): THREE.TubeGeometry {
  const mid = new THREE.Vector3(
    (from[0] + to[0]) / 2,
    (from[1] + to[1]) / 2 + THREAD_ARC_Y,
    Math.max(from[2], to[2]) + THREAD_ARC_Z,
  );
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(...from),
    mid,
    new THREE.Vector3(...to),
  );
  return new THREE.TubeGeometry(curve, HASH_THREAD_TUBULAR_SEGMENTS, HASH_THREAD_RADIUS, HASH_THREAD_RADIAL_SEGMENTS, false);
}

/** Jumlah indeks yang digambar untuk progres 0–1 (selalu kelipatan satu cincin segmen). */
export function hashThreadDrawCount(geometry: THREE.BufferGeometry, progress: number): number {
  const total = geometry.index?.count ?? 0;
  if (total === 0) return 0;
  const ringIndices = HASH_THREAD_RADIAL_SEGMENTS * 6;
  const rings = Math.round(clamp01(progress) * (total / ringIndices));
  return Math.min(total, rings * ringIndices);
}
