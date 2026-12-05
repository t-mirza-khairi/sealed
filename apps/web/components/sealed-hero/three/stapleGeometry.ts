import * as THREE from "three";

/**
 * Staples logam yang menancap di lembar: punggung kawat datar sepanjang x setinggi `height`
 * di atas muka kertas (z = 0), kedua ujungnya menekuk turun masuk kertas.
 */
export function createStapleGeometry(length: number, height: number, radius: number): THREE.TubeGeometry {
  const end = length / 2;
  const inner = end - height;
  const v = (x: number, z: number) => new THREE.Vector3(x, 0, z);
  const path = new THREE.CurvePath<THREE.Vector3>();
  path.add(new THREE.QuadraticBezierCurve3(v(-end, 0), v(-end, height), v(-inner, height)));
  path.add(new THREE.LineCurve3(v(-inner, height), v(inner, height)));
  path.add(new THREE.QuadraticBezierCurve3(v(inner, height), v(end, height), v(end, 0)));
  return new THREE.TubeGeometry(path, 48, radius, 8, false);
}
