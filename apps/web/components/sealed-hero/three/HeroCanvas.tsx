"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import styles from "../hero.module.css";
import {
  SCENE_SIZE,
  cameraToThree,
  keyLightPosition,
  poseAt,
  stageFovForViewport,
  stageScaleForViewport,
  type PoseVariant,
} from "../pose";
import BriefCard3D from "./BriefCard3D";

const LIGHT_POS = keyLightPosition(12);
const DARK_QUERY = "(prefers-color-scheme: dark)";

function subscribeDark(onChange: () => void) {
  const mql = window.matchMedia(DARK_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

const getDark = () => window.matchMedia(DARK_QUERY).matches;
const getServerDark = () => false;

function CameraRig({
  progress,
  variant,
  inView,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
  inView: boolean;
}) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);

  const variantRef = useRef(variant);
  variantRef.current = variant;
  const inViewRef = useRef(inView);
  inViewRef.current = inView;
  const sizeRef = useRef(size);
  sizeRef.current = size;

  const applyCamera = useCallback(() => {
    const cam = cameraToThree(poseAt(progress.get(), variantRef.current).camera);
    camera.position.set(cam.position[0], cam.position[1], cam.position[2]);
    camera.rotation.set(cam.rotation[0], cam.rotation[1], cam.rotation[2], cam.order);

    if (camera instanceof THREE.PerspectiveCamera) {
      const { width, height } = sizeRef.current;
      camera.fov = stageFovForViewport(width, height);
      const scale = stageScaleForViewport(width, height);
      const oxPx = (cam.perspectiveOriginX / 100 - 0.5) * SCENE_SIZE * scale;
      const oyPx = (cam.perspectiveOriginY / 100 - 0.5) * SCENE_SIZE * scale;
      camera.setViewOffset(width, height, -oxPx, -oyPx, width, height);
    }
  }, [camera, progress]);

  useLayoutEffect(() => {
    applyCamera();
  }, [applyCamera, size.width, size.height, variant]);

  useEffect(() => {
    return progress.on("change", () => {
      if (inViewRef.current) invalidate();
    });
  }, [progress, invalidate]);

  useEffect(() => {
    if (inView) invalidate();
  }, [inView, variant, size.width, size.height, invalidate]);

  useFrame(applyCamera);

  return null;
}

export default function HeroCanvas({
  progress,
  variant,
  inView,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
  inView: boolean;
}) {
  const dark = useSyncExternalStore(subscribeDark, getDark, getServerDark);
  return (
    <div aria-hidden className={`absolute inset-0 ${styles.desk}`}>
      <Canvas
        aria-hidden="true"
        frameloop={inView ? "demand" : "never"}
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: true }}
        camera={{ near: 0.1, far: 100 }}
      >
        <CameraRig progress={progress} variant={variant} inView={inView} />
        <ambientLight intensity={dark ? 1.4 : 2.1} />
        <directionalLight position={LIGHT_POS} intensity={dark ? 1.8 : 2.4} />
        {/* Di belakang z = -1.6 (posisi Brief saat keluar) agar kartu tidak terpotong bidang meja. */}
        <mesh position={[0, 0, -2.4]}>
          <planeGeometry args={[60, 60]} />
          <meshStandardMaterial color={dark ? "#141210" : "#e8e2d8"} roughness={1} />
        </mesh>
        <BriefCard3D progress={progress} variant={variant} />
      </Canvas>
    </div>
  );
}
