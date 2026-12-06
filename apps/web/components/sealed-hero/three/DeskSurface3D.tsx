"use client";

import { useEffect, useLayoutEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useHeroTheme } from "./HeroThemeContext";
import {
  DESK_COFFEE_RING,
  DESK_PLANE_SIZE,
  DESK_SURFACE_Z,
  createCoffeeRingTexture,
  createDeskWoodTexture,
} from "./deskSurface";

/** Permukaan meja kerja prosedural (serat kayu + bekas cincin gelas kopi) di belakang bidang bayangan. */
export default function DeskSurface3D() {
  const theme = useHeroTheme();
  const invalidate = useThree((s) => s.invalidate);

  const woodTex = useMemo(
    () => createDeskWoodTexture({ grain: theme.deskGrain, highlight: theme.deskHighlight }),
    [theme.deskGrain, theme.deskHighlight],
  );

  useEffect(() => {
    return () => {
      woodTex.dispose();
    };
  }, [woodTex]);

  const staticAssets = useMemo(() => {
    const ringTex = createCoffeeRingTexture();
    const deskGeo = new THREE.PlaneGeometry(DESK_PLANE_SIZE[0], DESK_PLANE_SIZE[1]);
    const ringGeo = new THREE.PlaneGeometry(DESK_COFFEE_RING.size, DESK_COFFEE_RING.size);
    const deskMat = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      map: ringTex,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    return { ringTex, deskGeo, ringGeo, deskMat, ringMat };
  }, []);

  useEffect(() => {
    return () => {
      for (const asset of Object.values(staticAssets)) asset.dispose();
    };
  }, [staticAssets]);

  useLayoutEffect(() => {
    staticAssets.deskMat.map = woodTex;
    staticAssets.deskMat.needsUpdate = true;
    woodTex.needsUpdate = true;
    staticAssets.ringTex.needsUpdate = true;
    staticAssets.ringMat.color.set(theme.coffeeRing);
    staticAssets.ringMat.opacity = theme.coffeeRingOpacity;
    invalidate();
  }, [staticAssets, woodTex, theme.coffeeRing, theme.coffeeRingOpacity, invalidate]);

  return (
    <group>
      <mesh
        position={[0, 0, DESK_SURFACE_Z]}
        geometry={staticAssets.deskGeo}
        material={staticAssets.deskMat}
        renderOrder={-3}
      />
      <mesh
        position={DESK_COFFEE_RING.position}
        geometry={staticAssets.ringGeo}
        material={staticAssets.ringMat}
        renderOrder={-2}
      />
    </group>
  );
}
