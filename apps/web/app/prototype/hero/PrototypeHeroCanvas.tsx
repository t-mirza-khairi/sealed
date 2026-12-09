"use client";

// THROWAWAY PROTOTYPE — Canvas Three.js Light Mode: meja & prop tetap diam horizontal,
// hanya panggung item cerita (Brief -> Paket Bukti) yang terangkat saat di-scroll.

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
  stageFovForViewport,
  stageScaleForViewport,
  type PoseVariant,
} from "@/components/sealed-hero/pose";
import AddendumCard3D from "@/components/sealed-hero/three/AddendumCard3D";
import ContractCard3D from "@/components/sealed-hero/three/ContractCard3D";
import EvidenceCard3D from "@/components/sealed-hero/three/EvidenceCard3D";
import { HeroMotionContext, INITIAL_HERO_MOTION, type HeroMotionState } from "@/components/sealed-hero/three/HeroMotionContext";
import { HeroThemeContext } from "@/components/sealed-hero/three/HeroThemeContext";
import InvoiceCard3D from "@/components/sealed-hero/three/InvoiceCard3D";
import OfferCards3D from "@/components/sealed-hero/three/OfferCards3D";
import PreviewCard3D from "@/components/sealed-hero/three/PreviewCard3D";
import { DESK_SHADOW_Z } from "@/components/sealed-hero/three/deskSurface";
import MinimalBriefCard3D from "./MinimalBriefCard3D";
import StudioDesk3D from "./StudioDesk3D";
import {
  PROTOTYPE_TEAL_THEME,
  storyStageLiftAt,
  variantCameraAt,
  type HeroVariantId,
} from "./prototypeHeroTheme";

const LIGHT_DISTANCE = 10;
const LIGHT_POS = keyLightPosition(LIGHT_DISTANCE);
const SCROLL_IDLE_MS = 180;
const FINE_POINTER_QUERY = "(pointer: fine)";

function subscribeFinePointer(onChange: () => void) {
  const mql = window.matchMedia(FINE_POINTER_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}
const getFinePointer = () => window.matchMedia(FINE_POINTER_QUERY).matches;
const getServerFinePointer = () => false;

function subscribeVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}
const getPageVisible = () => document.visibilityState === "visible";
const getServerPageVisible = () => true;

function PrototypeCameraRig({
  progress,
  poseVariant,
  variantId,
  active,
  idleActive,
  containerRef,
  lightRef,
  motionRef,
}: {
  progress: MotionValue<number>;
  poseVariant: PoseVariant;
  variantId: HeroVariantId;
  active: boolean;
  idleActive: boolean;
  containerRef: RefObject<HTMLDivElement | null>;
  lightRef: RefObject<THREE.DirectionalLight | null>;
  motionRef: RefObject<HeroMotionState>;
}) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);

  const poseVariantRef = useRef(poseVariant);
  poseVariantRef.current = poseVariant;
  const variantIdRef = useRef(variantId);
  variantIdRef.current = variantId;
  const activeRef = useRef(active);
  activeRef.current = active;
  const idleActiveRef = useRef(idleActive);
  idleActiveRef.current = idleActive;
  const sizeRef = useRef(size);
  sizeRef.current = size;

  const targetPointerRef = useRef({ x: 0, y: 0 });
  const currentPointerRef = useRef({ x: 0, y: 0 });
  const scrollIdleRef = useRef(true);
  const breatheWeightRef = useRef(0);
  const timeRef = useRef(0);

  const applyRig = useCallback(
    (p: number) => {
      const liftState = storyStageLiftAt(p, poseVariantRef.current, variantIdRef.current);
      // Di p = 0 (menempel di meja), matikan paralaks agar meja & Brief diam mantap.
      // Setelah terangkat (p > 0), aktifkan paralaks kamera halus (0.5x) agar adegan terasa hidup saat menggerakkan kursor.
      const camOffset = liftState.isRestingOnDesk
        ? ZERO_IDLE_OFFSET
        : {
            ...motionRef.current.offset,
            cameraRotateX: motionRef.current.offset.cameraRotateX * 0.45,
            cameraRotateY: motionRef.current.offset.cameraRotateY * 0.55,
          };
      const camPose = variantCameraAt(p, poseVariantRef.current, variantIdRef.current);
      const cam = cameraToThree(applyCameraIdleOffset(camPose, camOffset));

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
        const lightOffset = liftState.isRestingOnDesk ? ZERO_IDLE_OFFSET : motionRef.current.offset;
        const lightPos = keyLightPosition(LIGHT_DISTANCE, lightOffset);
        lightRef.current.position.set(lightPos[0], lightPos[1], lightPos[2]);
      }
    },
    [camera, lightRef, motionRef],
  );

  useLayoutEffect(() => {
    const p = progress.get();
    motionRef.current.activeCard = activeCardAt(p);
    applyRig(p);
  }, [applyRig, motionRef, progress, size.width, size.height, poseVariant, variantId]);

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
      if (!storyStageLiftAt(progress.get(), poseVariantRef.current, variantIdRef.current).isRestingOnDesk) {
        invalidate();
      }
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
  }, [idleActive, containerRef, motionRef, progress, invalidate]);

  useEffect(() => {
    if (!active) return;
    const id = requestAnimationFrame(() => invalidate());
    return () => cancelAnimationFrame(id);
  }, [active, idleActive, poseVariant, variantId, size.width, size.height, invalidate]);

  useFrame((_, delta) => {
    const p = progress.get();
    motionRef.current.activeCard = activeCardAt(p);
    const liftState = storyStageLiftAt(p, poseVariantRef.current, variantIdRef.current);

    if (idleActiveRef.current && !liftState.isRestingOnDesk) {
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
      const raw = idleOffsetAt(currentPointerRef.current, timeRef.current, poseVariantRef.current, true);
      motionRef.current.offset = {
        ...raw,
        activeCardY: raw.activeCardY * breatheWeightRef.current,
      };
      invalidate();
    } else {
      breatheWeightRef.current = 0;
      motionRef.current.offset = ZERO_IDLE_OFFSET;
    }

    applyRig(p);
  });

  return null;
}

/**
 * Mengangkat HANYA item cerita (Brief -> Paket Bukti) dari permukaan meja horizontal
 * dan menegakkannya menghadap pembaca, sementara StudioDesk3D & prop tetap diam menapak di tempat.
 */
function StoryStageLiftGroup({
  progress,
  poseVariant,
  variantId,
  children,
}: {
  progress: MotionValue<number>;
  poseVariant: PoseVariant;
  variantId: HeroVariantId;
  children: React.ReactNode;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const poseVariantRef = useRef(poseVariant);
  poseVariantRef.current = poseVariant;
  const variantIdRef = useRef(variantId);
  variantIdRef.current = variantId;

  const applyLift = useCallback(() => {
    const g = groupRef.current;
    if (!g) return;
    const { offsetX, offsetY, offsetZ, rotateXRad, rotateZRad } = storyStageLiftAt(
      progress.get(),
      poseVariantRef.current,
      variantIdRef.current,
    );
    g.position.set(offsetX, offsetY, offsetZ);
    g.rotation.set(rotateXRad, 0, rotateZRad);
  }, [progress]);

  useLayoutEffect(() => {
    applyLift();
  }, [applyLift, poseVariant, variantId]);

  useFrame(applyLift);

  return <group ref={groupRef}>{children}</group>;
}

/** Pencahayaan studio terang prosedural (Light Mode). */
function StudioEnvironment() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const [virtualScene] = useState(() => {
    const s = new THREE.Scene();
    s.background = new THREE.Color("#eef3f4");
    return s;
  });

  useLayoutEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envTarget = pmrem.fromScene(virtualScene, 0.04, 0.1, 100);
    pmrem.dispose();
    const prev = scene.environment;
    scene.environment = envTarget.texture;
    scene.environmentIntensity = PROTOTYPE_TEAL_THEME.environmentIntensity;
    invalidate();
    return () => {
      scene.environment = prev;
      envTarget.dispose();
    };
  }, [gl, scene, virtualScene, invalidate]);

  return createPortal(
    <group>
      <Lightformer form="rect" intensity={3.0} color="#ffffff" position={[-5, 5, 6]} scale={[6, 4, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" intensity={1.8} color="#e2f7f4" position={[5, 4, 4]} scale={[5, 2.2, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" intensity={1.1} color="#fffaf2" position={[0, -5, 4]} scale={[8, 4, 1]} target={[0, 0, 0]} />
    </group>,
    virtualScene,
  );
}

export default function PrototypeHeroCanvas({
  progress,
  poseVariant,
  variantId,
  inView,
  qrDataUrl,
  visible = true,
  onReady,
}: {
  progress: MotionValue<number>;
  poseVariant: PoseVariant;
  variantId: HeroVariantId;
  inView: boolean;
  qrDataUrl: string;
  visible?: boolean;
  onReady?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const motionRef = useRef<HeroMotionState>({ ...INITIAL_HERO_MOTION });
  const finePointer = useSyncExternalStore(subscribeFinePointer, getFinePointer, getServerFinePointer);
  const pageVisible = useSyncExternalStore(subscribeVisibility, getPageVisible, getServerPageVisible);
  const active = inView && pageVisible;
  const idleActive = isIdleActive({ variant: poseVariant, finePointer, inView, pageVisible });
  const showDesktopProps = poseVariant === "desktop";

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
    const timer = window.setTimeout(() => {
      if (readyNotifiedRef.current) return;
      readyNotifiedRef.current = true;
      onReadyRef.current?.();
    }, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden
      className={`absolute inset-0 transition-opacity duration-300 motion-reduce:transition-none ${
        visible ? "opacity-100" : "opacity-0"
      }`}
    >
      <Canvas
        aria-hidden="true"
        shadows="percentage"
        frameloop={active ? "demand" : "never"}
        dpr={[1, 2]}
        gl={{
          antialias: true,
          alpha: true,
          toneMapping: THREE.NeutralToneMapping,
          toneMappingExposure: 1,
        }}
        camera={{ near: 0.1, far: 100 }}
        onCreated={() => {
          canvasCreatedRef.current = true;
          scheduleReady();
        }}
      >
        <SoftShadows size={65} samples={16} focus={0} />
        <HeroThemeContext value={PROTOTYPE_TEAL_THEME}>
          <HeroMotionContext value={motionRef}>
            <StudioEnvironment />
            <PrototypeCameraRig
              progress={progress}
              poseVariant={poseVariant}
              variantId={variantId}
              active={active}
              idleActive={idleActive}
              containerRef={containerRef}
              lightRef={lightRef}
              motionRef={motionRef}
            />
            <ambientLight intensity={PROTOTYPE_TEAL_THEME.ambientIntensity} />
            <directionalLight
              ref={lightRef}
              position={LIGHT_POS}
              color={PROTOTYPE_TEAL_THEME.keyLightColor}
              intensity={PROTOTYPE_TEAL_THEME.keyLightIntensity}
              castShadow
              shadow-mapSize={[1024, 1024]}
              shadow-camera-near={2}
              shadow-camera-far={22}
              shadow-camera-left={-7.5}
              shadow-camera-right={7.5}
              shadow-camera-top={7.5}
              shadow-camera-bottom={-7.5}
              shadow-bias={-0.0005}
              shadow-normalBias={0.02}
            />

            {/* Meja & prop berada di luar StoryStageLiftGroup: selalu diam menapak horizontal */}
            <StudioDesk3D variantId={variantId} showProps={showDesktopProps} />

            {/* Bidang penerima bayangan di atas alas meja */}
            <mesh position={[0, 0, DESK_SHADOW_Z]} renderOrder={-1} receiveShadow>
              <planeGeometry args={[18, 18]} />
              <shadowMaterial
                color={PROTOTYPE_TEAL_THEME.shadow}
                opacity={PROTOTYPE_TEAL_THEME.shadowOpacity}
                transparent
                depthWrite={false}
              />
            </mesh>

            {/* Hanya panggung item cerita yang terangkat dan berdiri menghadap pembaca saat scroll */}
            <StoryStageLiftGroup progress={progress} poseVariant={poseVariant} variantId={variantId}>
              <MinimalBriefCard3D
                progress={progress}
                variant={poseVariant}
                onReady={() => {
                  briefReadyRef.current = true;
                  scheduleReady();
                }}
              />
              <OfferCards3D progress={progress} variant={poseVariant} />
              <ContractCard3D progress={progress} variant={poseVariant} />
              <PreviewCard3D progress={progress} variant={poseVariant} />
              <AddendumCard3D progress={progress} variant={poseVariant} />
              <InvoiceCard3D qrDataUrl={qrDataUrl} progress={progress} variant={poseVariant} />
              <EvidenceCard3D progress={progress} variant={poseVariant} />
            </StoryStageLiftGroup>
          </HeroMotionContext>
        </HeroThemeContext>
      </Canvas>
    </div>
  );
}
