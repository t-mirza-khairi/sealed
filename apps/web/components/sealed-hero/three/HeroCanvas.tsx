"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Lightformer, SoftShadows } from "@react-three/drei";
import { Canvas, createPortal, useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import {
  SCENE_SIZE,
  cameraToThree,
  keyLightPosition,
  poseAt,
  stageFovForViewport,
  stageScaleForViewport,
  type PoseVariant,
} from "../pose";
import AddendumCard3D from "./AddendumCard3D";
import BriefCard3D from "./BriefCard3D";
import ContractCard3D from "./ContractCard3D";
import EvidenceCard3D from "./EvidenceCard3D";
import { HeroThemeContext } from "./HeroThemeContext";
import InvoiceCard3D from "./InvoiceCard3D";
import OfferCards3D from "./OfferCards3D";
import PreviewCard3D from "./PreviewCard3D";
import { HERO_THEME, readHeroTheme, type HeroTheme } from "./theme";

const LIGHT_POS = keyLightPosition(10);
const DESK_SHADOW_Z = -0.06;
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
  theme,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
  inView: boolean;
  theme: HeroTheme;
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

  // SoftShadows memodifikasi shader shadow map di useEffect; pastikan frame pertama & ganti tema di-render ulang.
  useEffect(() => {
    const id = requestAnimationFrame(() => invalidate());
    return () => cancelAnimationFrame(id);
  }, [inView, variant, size.width, size.height, theme, invalidate]);

  useFrame(applyCamera);

  return null;
}

/** Environment lighting prosedural dari Lightformer drei tanpa file HDR; intensitas mengikuti tema. */
function HeroEnvironment({ intensity }: { intensity: number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const [virtualScene] = useState(() => {
    const s = new THREE.Scene();
    s.background = new THREE.Color("#1a1816");
    return s;
  });

  useLayoutEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envTarget = pmrem.fromScene(virtualScene, 0.04, 0.1, 100);
    pmrem.dispose();
    const prev = scene.environment;
    scene.environment = envTarget.texture;
    invalidate();
    return () => {
      scene.environment = prev;
      envTarget.dispose();
    };
  }, [gl, scene, virtualScene, invalidate]);

  useLayoutEffect(() => {
    const prev = scene.environmentIntensity;
    scene.environmentIntensity = intensity;
    invalidate();
    return () => {
      scene.environmentIntensity = prev;
    };
  }, [scene, intensity, invalidate]);

  return createPortal(
    <group>
      <Lightformer form="rect" intensity={2.8} color="#fff8ee" position={[-5, 5, 6]} scale={[5, 3, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" intensity={1.8} color="#eef4ff" position={[5, 4, 4]} scale={[4, 1.4, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" intensity={1.2} color="#ffffff" position={[0.8, 2.2, 7]} scale={[3.5, 1.2, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" intensity={0.6} color="#f0e4d2" position={[0, -5, 4]} scale={[8, 4, 1]} target={[0, 0, 0]} />
    </group>,
    virtualScene,
  );
}

export default function HeroCanvas({
  progress,
  variant,
  inView,
  qrDataUrl,
  visible = true,
  preserveDrawingBuffer = false,
  onReady,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
  inView: boolean;
  qrDataUrl: string;
  visible?: boolean;
  preserveDrawingBuffer?: boolean;
  onReady?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const dark = useSyncExternalStore(subscribeDark, getDark, getServerDark);
  const [theme, setTheme] = useState<HeroTheme>(() => HERO_THEME[dark ? "dark" : "light"]);
  const readyNotifiedRef = useRef(false);
  const briefReadyRef = useRef(false);
  const canvasCreatedRef = useRef(false);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  const scheduleReady = useCallback(() => {
    if (readyNotifiedRef.current || !briefReadyRef.current || !canvasCreatedRef.current) return;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (readyNotifiedRef.current) return;
        readyNotifiedRef.current = true;
        onReadyRef.current?.();
      });
    });
  }, []);

  useEffect(() => {
    // Pengaman bila font SDF gagal dimuat sehingga onSync tidak kunjung selesai.
    const timer = window.setTimeout(() => {
      if (readyNotifiedRef.current) return;
      readyNotifiedRef.current = true;
      onReadyRef.current?.();
    }, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  useLayoutEffect(() => {
    setTheme(readHeroTheme(containerRef.current, dark));
  }, [dark]);

  return (
    <div ref={containerRef} aria-hidden className={`absolute inset-0 ${visible ? "opacity-100" : "opacity-0"}`}>
      {/* Memakai "percentage" (PCFShadowMap) bukan "basic" agar SoftShadows memicu kompilasi ulang shader PCSS tanpa peringatan PCFSoftShadowMap. */}
      <Canvas
        aria-hidden="true"
        shadows="percentage"
        frameloop={inView ? "demand" : "never"}
        dpr={[1, 2]}
        gl={{
          antialias: true,
          alpha: true,
          preserveDrawingBuffer,
          toneMapping: THREE.NeutralToneMapping,
          toneMappingExposure: 1,
        }}
        camera={{ near: 0.1, far: 100 }}
        onCreated={() => {
          canvasCreatedRef.current = true;
          scheduleReady();
        }}
      >
        <SoftShadows size={75} samples={20} focus={0} />
        <HeroThemeContext value={theme}>
          <HeroEnvironment intensity={theme.environmentIntensity} />
          <CameraRig progress={progress} variant={variant} inView={inView} theme={theme} />
          <ambientLight intensity={theme.ambientIntensity} />
          <directionalLight
            position={LIGHT_POS}
            color={theme.keyLightColor}
            intensity={theme.keyLightIntensity}
            castShadow
            shadow-mapSize={[1024, 1024]}
            shadow-camera-near={5}
            shadow-camera-far={17}
            shadow-camera-left={-5.5}
            shadow-camera-right={5.5}
            shadow-camera-top={5.5}
            shadow-camera-bottom={-5.5}
            shadow-bias={-0.0005}
            shadow-normalBias={0.02}
          />
          <mesh position={[0, 0, DESK_SHADOW_Z]} renderOrder={-1} receiveShadow>
            <planeGeometry args={[14, 14]} />
            <shadowMaterial color={theme.shadow} opacity={theme.shadowOpacity} transparent depthWrite={false} />
          </mesh>
          <BriefCard3D
            progress={progress}
            variant={variant}
            onReady={() => {
              briefReadyRef.current = true;
              scheduleReady();
            }}
          />
          <OfferCards3D progress={progress} variant={variant} />
          <ContractCard3D progress={progress} variant={variant} />
          <PreviewCard3D progress={progress} variant={variant} />
          <AddendumCard3D progress={progress} variant={variant} />
          <InvoiceCard3D qrDataUrl={qrDataUrl} progress={progress} variant={variant} />
          <EvidenceCard3D progress={progress} variant={variant} />
        </HeroThemeContext>
      </Canvas>
    </div>
  );
}
