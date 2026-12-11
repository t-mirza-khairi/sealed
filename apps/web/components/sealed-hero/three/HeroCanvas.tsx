"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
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
  storyStageLiftAt,
  studioCameraAt,
  studioIdleCameraOffset,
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
import StudioBackdrop3D from "./StudioBackdrop3D";
import { HERO_THEME, readHeroTheme, type HeroTheme } from "./theme";
import styles from "../hero.module.css";
import {
  FONT_SYNC_TIMEOUT_MS,
  WEBGL_FIRST_FRAME_TIMEOUT_MS,
  resolveCanvasReadyAction,
} from "../posters";
import { DESK_SHADOW_Z } from "./deskSurface";

const LIGHT_DISTANCE = 10;
const LIGHT_POS = keyLightPosition(LIGHT_DISTANCE);
const SCROLL_IDLE_MS = 180;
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
  const breatheWeightRef = useRef(0);
  const timeRef = useRef(0);

  const applyRig = useCallback(
    (p: number) => {
      const liftState = storyStageLiftAt(p, variantRef.current);
      // Di p = 0 (menempel di meja), matikan paralaks agar meja & kartu Brief diam mantap.
      // Setelah terangkat (p > 0), aktifkan paralaks lembut agar adegan terasa hidup saat kursor bergerak.
      const camOffset = studioIdleCameraOffset(motionRef.current.offset, liftState);
      const camPose = studioCameraAt(p, variantRef.current);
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
      breatheWeightRef.current = 0;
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
      if (!storyStageLiftAt(progress.get(), variantRef.current).isRestingOnDesk) {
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

  // SoftShadows memodifikasi shader shadow map di useEffect; pastikan frame pertama & ganti tema di-render ulang saat aktif.
  useEffect(() => {
    if (!active) return;
    const id = requestAnimationFrame(() => invalidate());
    return () => cancelAnimationFrame(id);
  }, [active, idleActive, variant, size.width, size.height, theme, invalidate]);

  useFrame((_, delta) => {
    const p = progress.get();
    motionRef.current.activeCard = activeCardAt(p);
    const liftState = storyStageLiftAt(p, variantRef.current);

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
      const raw = idleOffsetAt(currentPointerRef.current, timeRef.current, variantRef.current, true);
      motionRef.current.offset = {
        ...raw,
        activeCardY: raw.activeCardY * breatheWeightRef.current + 0,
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
 * dan menegakkannya menghadap pembaca, sementara meja studio & prop tetap diam menapak di tempat.
 */
function StoryStageLiftGroup({
  progress,
  variant,
  children,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
  children: ReactNode;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const variantRef = useRef(variant);
  variantRef.current = variant;

  const applyLift = useCallback(() => {
    const g = groupRef.current;
    if (!g) return;
    const { offsetX, offsetY, offsetZ, rotateXRad, rotateZRad } = storyStageLiftAt(
      progress.get(),
      variantRef.current,
    );
    g.position.set(offsetX, offsetY, offsetZ);
    g.rotation.set(rotateXRad, 0, rotateZRad);
  }, [progress]);

  useLayoutEffect(() => {
    applyLift();
  }, [applyLift, variant]);

  useFrame(applyLift);

  return <group ref={groupRef}>{children}</group>;
}

function FirstFrameWatcher({ onFirstFrame }: { onFirstFrame: () => void }) {
  const reportedRef = useRef(false);
  useFrame(() => {
    if (reportedRef.current) return;
    reportedRef.current = true;
    onFirstFrame();
  });
  return null;
}

/** Environment lighting studio terang prosedural dari Lightformer drei tanpa file HDR. */
function HeroEnvironment({ intensity }: { intensity: number }) {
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
      <Lightformer form="rect" intensity={3.0} color="#ffffff" position={[-5, 5, 6]} scale={[6, 4, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" intensity={1.8} color="#e2f7f4" position={[5, 4, 4]} scale={[5, 2.2, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" intensity={1.1} color="#fffaf2" position={[0, -5, 4]} scale={[8, 4, 1]} target={[0, 0, 0]} />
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
  onError,
}: {
  progress: MotionValue<number>;
  variant: PoseVariant;
  inView: boolean;
  qrDataUrl: string;
  visible?: boolean;
  preserveDrawingBuffer?: boolean;
  onReady?: () => void;
  onError?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const motionRef = useRef<HeroMotionState>({ ...INITIAL_HERO_MOTION });
  const finePointer = useSyncExternalStore(...FINE_POINTER_STORE);
  const pageVisible = useSyncExternalStore(subscribeVisibility, getPageVisible, getServerPageVisible);
  const active = inView && pageVisible;
  const idleActive = isIdleActive({ variant, finePointer, inView, pageVisible });
  const showDesktopProps = variant === "desktop";
  const [theme, setTheme] = useState<HeroTheme>(HERO_THEME);
  const settledRef = useRef(false);
  const briefReadyRef = useRef(false);
  const canvasCreatedRef = useRef(false);
  const frameRenderedRef = useRef(false);
  const mountedAtRef = useRef(0);
  const lostCleanupRef = useRef<(() => void) | null>(null);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const triggerFallback = useCallback(() => {
    if (settledRef.current) return;
    settledRef.current = true;
    onErrorRef.current?.();
  }, []);

  const evaluateReadiness = useCallback(() => {
    if (settledRef.current) return;
    const elapsedMs = mountedAtRef.current > 0 ? Date.now() - mountedAtRef.current : 0;
    const action = resolveCanvasReadyAction({
      canvasCreated: canvasCreatedRef.current,
      frameRendered: frameRenderedRef.current,
      briefReady: briefReadyRef.current,
      elapsedMs,
    });
    if (action === "fallback") {
      triggerFallback();
      return;
    }
    if (action !== "ready") return;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (settledRef.current) return;
        settledRef.current = true;
        onReadyRef.current?.();
      });
    });
  }, [triggerFallback]);

  useEffect(() => {
    if (!active || settledRef.current) return;
    mountedAtRef.current = Date.now();
    const fontTimer = window.setTimeout(evaluateReadiness, FONT_SYNC_TIMEOUT_MS);
    const fallbackTimer = window.setTimeout(evaluateReadiness, WEBGL_FIRST_FRAME_TIMEOUT_MS);
    return () => {
      window.clearTimeout(fontTimer);
      window.clearTimeout(fallbackTimer);
    };
  }, [active, evaluateReadiness]);

  useEffect(() => {
    return () => lostCleanupRef.current?.();
  }, []);

  useLayoutEffect(() => {
    setTheme(readHeroTheme(containerRef.current));
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden
      className={`absolute inset-0 brightness-[0.98] contrast-[1.04] ${visible ? "opacity-100" : "opacity-0"}`}
    >
      {/* Memakai "percentage" (PCFShadowMap) bukan "basic" agar SoftShadows memicu kompilasi ulang shader PCSS tanpa peringatan PCFSoftShadowMap. */}
      <Canvas
        className={styles.canvasAtelierStage}
        aria-hidden="true"
        shadows="percentage"
        frameloop={active ? "demand" : "never"}
        dpr={[1, 2]}
        gl={{
          antialias: true,
          alpha: true,
          preserveDrawingBuffer,
          toneMapping: THREE.NeutralToneMapping,
          toneMappingExposure: 1.05,
        }}
        camera={{ near: 0.1, far: 100 }}
        onCreated={({ gl }) => {
          lostCleanupRef.current?.();
          const el = gl.domElement;
          const onLost = (e: Event) => {
            e.preventDefault();
            triggerFallback();
          };
          el.addEventListener("webglcontextlost", onLost);
          lostCleanupRef.current = () => el.removeEventListener("webglcontextlost", onLost);

          if (gl.getContext().isContextLost()) {
            triggerFallback();
            return;
          }
          canvasCreatedRef.current = true;
          evaluateReadiness();
        }}
      >
        <FirstFrameWatcher
          onFirstFrame={() => {
            frameRenderedRef.current = true;
            evaluateReadiness();
          }}
        />
        <SoftShadows size={56} samples={12} focus={0} />
        <HeroThemeContext value={theme}>
          <HeroMotionContext value={motionRef}>
            <HeroEnvironment intensity={theme.environmentIntensity * 1.36} />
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
            <hemisphereLight color="#faf4e8" groundColor="#e0d9ce" intensity={theme.ambientIntensity * 0.9} />
            <directionalLight
              ref={lightRef}
              position={LIGHT_POS}
              color="#fff6e6"
              intensity={theme.keyLightIntensity * 1.2}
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
            <directionalLight position={[6.5, 4.5, 4.5]} color="#e6f5f2" intensity={0.34} />

            {/* Dinding atelier berjendela dan meja studio berada di luar StoryStageLiftGroup */}
            <StudioBackdrop3D />
            <DeskSurface3D showProps={showDesktopProps} />

            <mesh position={[0, 0, DESK_SHADOW_Z]} renderOrder={-1} receiveShadow>
              <planeGeometry args={[18, 18]} />
              <shadowMaterial color={theme.shadow} opacity={theme.shadowOpacity * 1.34} transparent depthWrite={false} />
            </mesh>

            <StoryStageLiftGroup progress={progress} variant={variant}>
              <BriefCard3D
                progress={progress}
                variant={variant}
                onReady={() => {
                  briefReadyRef.current = true;
                  evaluateReadiness();
                }}
              />
              <OfferCards3D progress={progress} variant={variant} />
              <ContractCard3D progress={progress} variant={variant} />
              <PreviewCard3D progress={progress} variant={variant} />
              <AddendumCard3D progress={progress} variant={variant} />
              <InvoiceCard3D qrDataUrl={qrDataUrl} progress={progress} variant={variant} />
              <EvidenceCard3D progress={progress} variant={variant} />
            </StoryStageLiftGroup>
          </HeroMotionContext>
        </HeroThemeContext>
      </Canvas>
    </div>
  );
}
