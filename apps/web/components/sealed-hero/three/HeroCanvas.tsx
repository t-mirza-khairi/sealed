"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { Lightformer, SoftShadows } from "@react-three/drei";
import { Canvas, createPortal, useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import {
  SCENE_SIZE,
  ZERO_IDLE_OFFSET,
  activeCardAt,
  applyCameraIdleOffset,
  cameraToThree,
  idleOffsetAt,
  isIdleActive,
  keyLightPosition,
  poseAt,
  stageFovForViewport,
  stageScaleForViewport,
  type PoseVariant,
} from "../pose";
import AddendumCard3D from "./AddendumCard3D";
import BriefCard3D from "./BriefCard3D";
import ContractCard3D from "./ContractCard3D";
import DeskSurface3D from "./DeskSurface3D";
import EvidenceCard3D from "./EvidenceCard3D";
import { HeroMotionContext, INITIAL_HERO_MOTION, type HeroMotionState } from "./HeroMotionContext";
import { HeroThemeContext } from "./HeroThemeContext";
import InvoiceCard3D from "./InvoiceCard3D";
import OfferCards3D from "./OfferCards3D";
import PreviewCard3D from "./PreviewCard3D";
import { HERO_THEME, readHeroTheme, type HeroTheme } from "./theme";
import { DESK_SHADOW_Z } from "./deskSurface";

const LIGHT_DISTANCE = 10;
const LIGHT_POS = keyLightPosition(LIGHT_DISTANCE);
const SCROLL_IDLE_MS = 180;
const DARK_QUERY = "(prefers-color-scheme: dark)";
const FINE_POINTER_QUERY = "(pointer: fine)";

function createMediaQueryStore(query: string, serverSnapshot: boolean) {
  return [
    (onChange: () => void) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => serverSnapshot,
  ] as const;
}

const DARK_STORE = createMediaQueryStore(DARK_QUERY, false);
const FINE_POINTER_STORE = createMediaQueryStore(FINE_POINTER_QUERY, false);

function subscribeVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

const getPageVisible = () => document.visibilityState === "visible";
const getServerPageVisible = () => true;

function CameraRig({
  progress,
  variant,
  active,
  idleActive,
  theme,
  containerRef,
  lightRef,
  motionRef,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
  active: boolean;
  idleActive: boolean;
  theme: HeroTheme;
  containerRef: RefObject<HTMLDivElement | null>;
  lightRef: RefObject<THREE.DirectionalLight | null>;
  motionRef: RefObject<HeroMotionState>;
}) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);

  const variantRef = useRef(variant);
  variantRef.current = variant;
  const activeRef = useRef(active);
  activeRef.current = active;
  const idleActiveRef = useRef(idleActive);
  idleActiveRef.current = idleActive;
  const sizeRef = useRef(size);
  sizeRef.current = size;

  const targetPointerRef = useRef({ x: 0, y: 0 });
  const currentPointerRef = useRef({ x: 0, y: 0 });
  const scrollIdleRef = useRef(true);
  const breatheWeightRef = useRef(1);
  const timeRef = useRef(0);

  const applyRig = useCallback(
    (p: number) => {
      const offset = motionRef.current.offset;
      const cam = cameraToThree(applyCameraIdleOffset(poseAt(p, variantRef.current).camera, offset));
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

      if (lightRef.current) {
        const lightPos = keyLightPosition(LIGHT_DISTANCE, offset);
        lightRef.current.position.set(lightPos[0], lightPos[1], lightPos[2]);
      }
    },
    [camera, lightRef, motionRef],
  );

  useLayoutEffect(() => {
    const p = progress.get();
    motionRef.current.activeCard = activeCardAt(p);
    applyRig(p);
  }, [applyRig, motionRef, progress, size.width, size.height, variant]);

  useEffect(() => {
    let idleTimer: number | undefined;
    const unsubscribe = progress.on("change", () => {
      scrollIdleRef.current = false;
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        scrollIdleRef.current = true;
        if (idleActiveRef.current) invalidate();
      }, SCROLL_IDLE_MS);
      if (activeRef.current) invalidate();
    });
    return () => {
      unsubscribe();
      window.clearTimeout(idleTimer);
    };
  }, [progress, invalidate]);

  useEffect(() => {
    if (!idleActive) {
      targetPointerRef.current = { x: 0, y: 0 };
      currentPointerRef.current = { x: 0, y: 0 };
      scrollIdleRef.current = true;
      breatheWeightRef.current = 1;
      timeRef.current = 0;
      motionRef.current.offset = ZERO_IDLE_OFFSET;
      if (activeRef.current) invalidate();
      return;
    }

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      targetPointerRef.current = {
        x: ((e.clientX - rect.left) / rect.width) * 2 - 1,
        y: ((e.clientY - rect.top) / rect.height) * 2 - 1,
      };
      invalidate();
    };

    const resetPointer = () => {
      targetPointerRef.current = { x: 0, y: 0 };
      invalidate();
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", resetPointer);
    window.addEventListener("blur", resetPointer);
    invalidate();

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", resetPointer);
      window.removeEventListener("blur", resetPointer);
    };
  }, [idleActive, containerRef, motionRef, invalidate]);

  // SoftShadows memodifikasi shader shadow map di useEffect; pastikan frame pertama & ganti tema di-render ulang saat aktif.
  useEffect(() => {
    if (!active) return;
    const id = requestAnimationFrame(() => invalidate());
    return () => cancelAnimationFrame(id);
  }, [active, idleActive, variant, size.width, size.height, theme, invalidate]);

  useFrame((_, delta) => {
    const p = progress.get();
    motionRef.current.activeCard = activeCardAt(p);
    if (idleActiveRef.current) {
      const dt = Math.min(delta, 0.1);
      const alpha = 1 - Math.exp(-dt * 8);
      currentPointerRef.current.x += (targetPointerRef.current.x - currentPointerRef.current.x) * alpha;
      currentPointerRef.current.y += (targetPointerRef.current.y - currentPointerRef.current.y) * alpha;
      const targetWeight = scrollIdleRef.current ? 1 : 0;
      breatheWeightRef.current += (targetWeight - breatheWeightRef.current) * alpha;
      if (breatheWeightRef.current < 0.005 && !scrollIdleRef.current) {
        breatheWeightRef.current = 0;
        timeRef.current = 0;
      } else {
        timeRef.current += dt;
      }
      const raw = idleOffsetAt(currentPointerRef.current, timeRef.current, variantRef.current, true);
      motionRef.current.offset = {
        ...raw,
        activeCardY: raw.activeCardY * breatheWeightRef.current + 0,
      };
      invalidate();
    } else {
      motionRef.current.offset = ZERO_IDLE_OFFSET;
    }
    applyRig(p);
  });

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
  showDeskSurface = true,
  forceDarkRoom = false,
  onReady,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
  inView: boolean;
  qrDataUrl: string;
  visible?: boolean;
  preserveDrawingBuffer?: boolean;
  showDeskSurface?: boolean;
  forceDarkRoom?: boolean;
  onReady?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const motionRef = useRef<HeroMotionState>({ ...INITIAL_HERO_MOTION });
  const dark = useSyncExternalStore(...DARK_STORE);
  const effectiveDark = forceDarkRoom || dark;
  const finePointer = useSyncExternalStore(...FINE_POINTER_STORE);
  const pageVisible = useSyncExternalStore(subscribeVisibility, getPageVisible, getServerPageVisible);
  const active = inView && pageVisible;
  const idleActive = isIdleActive({ variant, finePointer, inView, pageVisible });
  const [theme, setTheme] = useState<HeroTheme>(() => HERO_THEME[effectiveDark ? "dark" : "light"]);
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
    setTheme(readHeroTheme(forceDarkRoom ? null : containerRef.current, effectiveDark));
  }, [effectiveDark, forceDarkRoom]);

  return (
    <div ref={containerRef} aria-hidden className={`absolute inset-0 ${visible ? "opacity-100" : "opacity-0"}`}>
      {/* Memakai "percentage" (PCFShadowMap) bukan "basic" agar SoftShadows memicu kompilasi ulang shader PCSS tanpa peringatan PCFSoftShadowMap. */}
      <Canvas
        aria-hidden="true"
        shadows="percentage"
        frameloop={active ? "demand" : "never"}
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
          <HeroMotionContext value={motionRef}>
            <HeroEnvironment intensity={theme.environmentIntensity} />
            <CameraRig
              progress={progress}
              variant={variant}
              active={active}
              idleActive={idleActive}
              theme={theme}
              containerRef={containerRef}
              lightRef={lightRef}
              motionRef={motionRef}
            />
            <ambientLight intensity={theme.ambientIntensity} />
            <directionalLight
              ref={lightRef}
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
            {theme.rimLightIntensity > 0 && (
              <directionalLight position={[-LIGHT_POS[0], -LIGHT_POS[1], LIGHT_POS[2] * 0.4]} color="#cfe4ff" intensity={theme.rimLightIntensity} />
            )}
            {showDeskSurface && <DeskSurface3D />}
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
          </HeroMotionContext>
        </HeroThemeContext>
      </Canvas>
    </div>
  );
}
