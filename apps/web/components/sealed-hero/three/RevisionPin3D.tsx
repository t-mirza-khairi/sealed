"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import { elementToThree, poseAt, type PoseVariant } from "../pose";
import { useHeroTheme } from "./HeroThemeContext";
import { PAPER_FRONT_Z } from "./paperMaterial";
import { PIN_BOX, PIN_SPOT, getPinShadowTexture, pinShadowToThree } from "./previewLayout";

function syncSolidOpacity(mat: THREE.Material, opacity: number) {
  const transparent = opacity < 0.999;
  if (mat.transparent !== transparent) {
    mat.transparent = transparent;
    mat.depthWrite = !transparent;
    mat.needsUpdate = true;
  }
  mat.opacity = opacity;
}

/** Pin Permintaan 3D: kepala ungu mengilap + jarum logam, jatuh ke Preview dengan bayangan lembut di kartu. */
export default function RevisionPin3D({
  progress,
  variant,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
}) {
  const theme = useHeroTheme();
  const invalidate = useThree((s) => s.invalidate);
  const shadowRef = useRef<THREE.Mesh>(null);
  const pinGroupRef = useRef<THREE.Group>(null);
  const variantRef = useRef(variant);
  variantRef.current = variant;

  const shadowTex = useMemo(() => getPinShadowTexture(), []);
  const assets = useMemo(() => {
    const shadowGeo = new THREE.PlaneGeometry(0.18, 0.18);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      color: theme.shadow,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    const needleGeo = new THREE.CylinderGeometry(0.011, 0.004, 0.18, 12);
    const needleMat = new THREE.MeshStandardMaterial({
      color: "#d6d3d1",
      metalness: 0.85,
      roughness: 0.25,
    });
    const headGeo = new THREE.SphereGeometry(0.09, 28, 20);
    const headMat = new THREE.MeshPhysicalMaterial({
      color: "#6358c8",
      roughness: 0.16,
      metalness: 0.05,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      sheen: 0.35,
      sheenColor: "#c9c4f5",
    });
    return { shadowGeo, shadowMat, needleGeo, needleMat, headGeo, headMat };
    // Tema shadow disinkronkan di useLayoutEffect agar material tidak dibuat ulang.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shadowTex]);

  useEffect(() => {
    return () => {
      assets.shadowGeo.dispose();
      assets.shadowMat.dispose();
      assets.needleGeo.dispose();
      assets.needleMat.dispose();
      assets.headGeo.dispose();
      assets.headMat.dispose();
    };
  }, [assets]);

  useLayoutEffect(() => {
    assets.shadowMat.color.set(theme.shadow);
    invalidate();
  }, [assets, theme.shadow, invalidate]);

  const applyPinPose = useCallback(() => {
    const s = poseAt(progress.get(), variantRef.current);
    const shadowMesh = shadowRef.current;
    if (shadowMesh) {
      const sh = pinShadowToThree(s.pin.shadow, s.preview.opacity);
      shadowMesh.visible = sh.visible;
      shadowMesh.position.set(PIN_SPOT.x + sh.offset[0], PIN_SPOT.y + sh.offset[1], PAPER_FRONT_Z + 0.003);
      shadowMesh.scale.setScalar(sh.scale);
      assets.shadowMat.opacity = sh.opacity;
    }

    const pinGroup = pinGroupRef.current;
    if (pinGroup) {
      const pinThree = elementToThree(s.pin, PIN_BOX);
      const pinOpacity = s.preview.opacity * pinThree.opacity;
      pinGroup.visible = pinOpacity > 0.001;
      pinGroup.position.set(pinThree.position[0], pinThree.position[1], PAPER_FRONT_Z + pinThree.position[2]);
      pinGroup.rotation.z = pinThree.rotation[2];
      syncSolidOpacity(assets.needleMat, pinOpacity);
      syncSolidOpacity(assets.headMat, pinOpacity);
    }
  }, [assets, progress]);

  useLayoutEffect(() => {
    applyPinPose();
  }, [applyPinPose, variant]);

  useFrame(applyPinPose);

  return (
    <group userData={{ ownOpacity: true }}>
      <mesh
        ref={shadowRef}
        geometry={assets.shadowGeo}
        material={assets.shadowMat}
        renderOrder={3}
        castShadow={false}
        receiveShadow={false}
      />
      <group ref={pinGroupRef}>
        <mesh
          geometry={assets.needleGeo}
          material={assets.needleMat}
          position={[0, 0, 0.03]}
          rotation={[Math.PI / 2, 0, 0]}
          castShadow={false}
        />
        <mesh
          geometry={assets.headGeo}
          material={assets.headMat}
          position={[0, 0, 0.16]}
          castShadow={false}
        />
      </group>
    </group>
  );
}
