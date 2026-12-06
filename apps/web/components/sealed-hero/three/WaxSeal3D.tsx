"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { poseAt, type PoseVariant } from "../pose";
import { getPinShadowTexture, syncSolidOpacity } from "./previewLayout";
import {
  CRACK_ORIGIN,
  SEAL_BASE_Z,
  SEAL_RESIDUE_Z,
  SEAL_SHADOW_Z,
  SEAL_SPOT,
  createWaxBasinGeometry,
  createWaxCracksGeometry,
  createWaxPadlockGeometry,
  createWaxResidueGeometries,
  createWaxRimGeometry,
  createWaxShardGeometries,
  getWaxBumpTexture,
  sealToThree,
} from "./waxSealGeometry";

/** Segel lilin 3D di atas kartu Preview: lilin mengilap, emboss gembok, retak, 6 keping pecah, dan residu lilin. */
export default function WaxSeal3D({
  progress,
  variant,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
}) {
  const variantRef = useRef(variant);
  variantRef.current = variant;

  const shadowRef = useRef<THREE.Mesh>(null);
  const residueGroupRef = useRef<THREE.Group>(null);
  const bodyGroupRef = useRef<THREE.Group>(null);
  const padlockRef = useRef<THREE.Mesh>(null);
  const crackGroupRef = useRef<THREE.Group>(null);
  const shardRefs = useRef<(THREE.Mesh | null)[]>([]);

  const shadowTex = useMemo(() => getPinShadowTexture(), []);
  const waxBump = useMemo(() => getWaxBumpTexture(), []);

  const assets = useMemo(() => {
    const shadowGeo = new THREE.PlaneGeometry(0.98, 0.98);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      color: "#3a1408",
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });

    const rimGeo = createWaxRimGeometry();
    const basinGeo = createWaxBasinGeometry();
    const padlockGeo = createWaxPadlockGeometry();
    const cracksGeo = createWaxCracksGeometry();
    const shards = createWaxShardGeometries();
    const residue = createWaxResidueGeometries();

    const rimMat = new THREE.MeshPhysicalMaterial({
      color: "#c8451e",
      roughness: 0.25,
      metalness: 0.02,
      clearcoat: 0.92,
      clearcoatRoughness: 0.14,
      sheen: 0.25,
      sheenRoughness: 0.5,
      sheenColor: "#f49772",
      bumpMap: waxBump,
      bumpScale: 0.004,
      envMapIntensity: 1.15,
    });
    const basinMat = new THREE.MeshPhysicalMaterial({
      color: "#a53514",
      roughness: 0.3,
      metalness: 0.02,
      clearcoat: 0.78,
      clearcoatRoughness: 0.18,
      bumpMap: waxBump,
      bumpScale: 0.003,
      envMapIntensity: 0.95,
    });
    const padlockMat = new THREE.MeshPhysicalMaterial({
      color: "#dc5d33",
      roughness: 0.22,
      metalness: 0.02,
      clearcoat: 0.95,
      clearcoatRoughness: 0.12,
      sheen: 0.3,
      sheenColor: "#fbd6c6",
      bumpMap: waxBump,
      bumpScale: 0.002,
      envMapIntensity: 1.2,
    });

    const crackDarkMat = new THREE.MeshBasicMaterial({
      color: "#3a0e03",
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    const crackHighlightMat = new THREE.MeshBasicMaterial({
      color: "#f3a27e",
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });

    const shardFaceMat = new THREE.MeshPhysicalMaterial({
      color: "#c8451e",
      roughness: 0.26,
      metalness: 0.02,
      clearcoat: 0.9,
      clearcoatRoughness: 0.14,
      sheen: 0.22,
      sheenColor: "#f49772",
      bumpMap: waxBump,
      bumpScale: 0.004,
      envMapIntensity: 1.15,
      transparent: true,
      depthWrite: false,
    });
    const shardEdgeMat = new THREE.MeshPhysicalMaterial({
      color: "#7a220b",
      roughness: 0.55,
      metalness: 0,
      clearcoat: 0.22,
      clearcoatRoughness: 0.4,
      bumpMap: waxBump,
      bumpScale: 0.006,
      envMapIntensity: 0.35,
      transparent: true,
      depthWrite: false,
    });

    const stainMat = new THREE.MeshBasicMaterial({
      color: "#d85a30",
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    const crumbMat = new THREE.MeshPhysicalMaterial({
      color: "#b4411c",
      roughness: 0.28,
      metalness: 0.02,
      clearcoat: 0.85,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.0,
      transparent: true,
      depthWrite: false,
    });

    return {
      shadowGeo,
      shadowMat,
      rimGeo,
      basinGeo,
      padlockGeo,
      cracksGeo,
      shards,
      residue,
      rimMat,
      basinMat,
      padlockMat,
      crackDarkMat,
      crackHighlightMat,
      shardFaceMat,
      shardEdgeMat,
      stainMat,
      crumbMat,
    };
  }, [shadowTex, waxBump]);

  useEffect(() => {
    return () => {
      assets.shadowGeo.dispose();
      assets.shadowMat.dispose();
      assets.rimGeo.dispose();
      assets.basinGeo.dispose();
      assets.padlockGeo.dispose();
      assets.cracksGeo.dispose();
      for (const s of assets.shards) s.geometry.dispose();
      assets.residue.stainRing.dispose();
      for (const c of assets.residue.crumbs) c.geometry.dispose();
      assets.rimMat.dispose();
      assets.basinMat.dispose();
      assets.padlockMat.dispose();
      assets.crackDarkMat.dispose();
      assets.crackHighlightMat.dispose();
      assets.shardFaceMat.dispose();
      assets.shardEdgeMat.dispose();
      assets.stainMat.dispose();
      assets.crumbMat.dispose();
    };
  }, [assets]);

  const applySealPose = useCallback(() => {
    const s = poseAt(progress.get(), variantRef.current);
    const mapped = sealToThree(s.seal, s.preview.opacity);

    const shadow = shadowRef.current;
    if (shadow) {
      shadow.visible = mapped.shadow.visible;
      shadow.position.set(mapped.shadow.offset[0], mapped.shadow.offset[1], SEAL_SHADOW_Z);
      assets.shadowMat.opacity = mapped.shadow.opacity;
    }

    const residueGroup = residueGroupRef.current;
    if (residueGroup) {
      residueGroup.visible = mapped.residueVisible;
      assets.stainMat.opacity = 0.22 * mapped.residueOpacity;
      assets.crumbMat.opacity = 0.78 * mapped.residueOpacity;
    }

    const bodyGroup = bodyGroupRef.current;
    if (bodyGroup) {
      bodyGroup.visible = mapped.bodyVisible;
      syncSolidOpacity(assets.rimMat, mapped.bodyOpacity);
      syncSolidOpacity(assets.basinMat, mapped.bodyOpacity);
    }

    const padlock = padlockRef.current;
    if (padlock) {
      padlock.visible = mapped.lockVisible;
      syncSolidOpacity(assets.padlockMat, mapped.lockOpacity);
    }

    const crackGroup = crackGroupRef.current;
    if (crackGroup) {
      crackGroup.visible = mapped.crackVisible;
      crackGroup.scale.set(mapped.crackScale, mapped.crackScale, 1);
      assets.crackDarkMat.opacity = mapped.crackOpacity;
      assets.crackHighlightMat.opacity = 0.7 * mapped.crackOpacity;
    }

    const shardMatsOpacity = mapped.fragments[0]?.opacity ?? 0;
    assets.shardFaceMat.opacity = shardMatsOpacity;
    assets.shardEdgeMat.opacity = shardMatsOpacity;

    for (let i = 0; i < assets.shards.length; i++) {
      const mesh = shardRefs.current[i];
      const f = mapped.fragments[i];
      if (!mesh || !f) continue;
      const [cx, cy] = assets.shards[i].centroid;
      mesh.visible = f.visible;
      mesh.position.set(cx + f.position[0], cy + f.position[1], f.position[2]);
      mesh.rotation.set(f.rotation[0], f.rotation[1], f.rotation[2], "XYZ");
      mesh.scale.setScalar(f.scale);
    }
  }, [assets, progress]);

  useLayoutEffect(() => {
    applySealPose();
  }, [applySealPose, variant]);

  useFrame(applySealPose);

  const shardMaterials = useMemo(() => [assets.shardFaceMat, assets.shardEdgeMat], [assets.shardFaceMat, assets.shardEdgeMat]);

  return (
    <group userData={{ ownOpacity: true }} position={[SEAL_SPOT.x, SEAL_SPOT.y, 0]}>
      <mesh
        ref={shadowRef}
        geometry={assets.shadowGeo}
        material={assets.shadowMat}
        renderOrder={3}
        castShadow={false}
        receiveShadow={false}
      />

      <group ref={residueGroupRef} position={[0, 0, SEAL_RESIDUE_Z]}>
        <mesh geometry={assets.residue.stainRing} material={assets.stainMat} renderOrder={4} />
        {assets.residue.crumbs.map((crumb, idx) => (
          <mesh
            key={idx}
            geometry={crumb.geometry}
            material={assets.crumbMat}
            position={[crumb.position[0], crumb.position[1], 0.001]}
            renderOrder={4}
          />
        ))}
      </group>

      <group ref={bodyGroupRef} position={[0, 0, SEAL_BASE_Z]}>
        <mesh geometry={assets.rimGeo} material={assets.rimMat} receiveShadow />
        <mesh geometry={assets.basinGeo} material={assets.basinMat} receiveShadow />
        <mesh ref={padlockRef} geometry={assets.padlockGeo} material={assets.padlockMat} position={[0, 0, 0.044]} />
        <group ref={crackGroupRef} position={[CRACK_ORIGIN[0], CRACK_ORIGIN[1], 0.074]}>
          <mesh
            geometry={assets.cracksGeo}
            material={assets.crackHighlightMat}
            position={[0.005, -0.005, -0.001]}
            renderOrder={6}
          />
          <mesh geometry={assets.cracksGeo} material={assets.crackDarkMat} renderOrder={6} />
        </group>
      </group>

      <group position={[0, 0, SEAL_BASE_Z]}>
        {assets.shards.map((shard) => (
          <mesh
            key={shard.index}
            ref={(el) => {
              shardRefs.current[shard.index] = el;
            }}
            geometry={shard.geometry}
            material={shardMaterials}
            renderOrder={7}
          />
        ))}
      </group>
    </group>
  );
}
