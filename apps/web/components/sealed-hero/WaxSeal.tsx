"use client";

import { useId } from "react";
import { motion, type MotionValue } from "motion/react";
import type { ShadowPose } from "./pose";
import { usePose } from "./useStageProgress";

const SEAL_OUTLINE =
  "M49 9 C61 8 72 12 80 20 C88 28 92 38 91 49 C90 61 88 73 79 81 C70 89 60 92 49 91 C37 90 25 89 17 79 C9 69 8 58 10 46 C12 34 14 23 23 16 C32 9 38 10 49 9 Z";

type Point = readonly [number, number];
type Ray = {
  /** Titik tengah → luar sampai batas kliping, terakhir berhenti di tepi segel untuk garis retak. */
  clip: readonly Point[];
  crack: readonly Point[];
  corner: readonly Point[];
};

const RAYS: readonly Ray[] = [
  {
    clip: [[49, 48], [45, 35], [41, 22], [34, -5]],
    crack: [[49, 48], [45, 35], [41, 22], [38, 11]],
    corner: [[106, -5]],
  },
  {
    clip: [[49, 48], [61, 40], [75, 33], [105, 14]],
    crack: [[49, 48], [61, 40], [75, 33], [84, 26]],
    corner: [[106, 14], [106, 74]],
  },
  {
    clip: [[49, 48], [63, 54], [79, 59], [106, 74]],
    crack: [[49, 48], [63, 54], [79, 59], [87, 64]],
    corner: [[106, 106]],
  },
  {
    clip: [[49, 48], [52, 63], [49, 78], [53, 106]],
    crack: [[49, 48], [52, 63], [49, 78], [51, 90]],
    corner: [[-6, 106]],
  },
  {
    clip: [[49, 48], [36, 57], [23, 67], [-6, 84]],
    crack: [[49, 48], [36, 57], [23, 67], [16, 74]],
    corner: [],
  },
  {
    clip: [[49, 48], [34, 44], [18, 39], [-6, 30]],
    crack: [[49, 48], [34, 44], [18, 39], [12, 37]],
    corner: [[-6, -5]],
  },
];

const toPath = (pts: readonly Point[]) =>
  pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x} ${y}`).join(" ");

const CRACK_PATHS = RAYS.map((r) => toPath(r.crack));

const SHARDS = RAYS.map((ray, i) => {
  const next = RAYS[(i + 1) % RAYS.length];
  const poly = [...ray.clip, ...ray.corner, ...[...next.clip].reverse()];
  return {
    index: i,
    polygon: poly.map(([x, y]) => `${x},${y}`).join(" "),
    edgeA: CRACK_PATHS[i],
    edgeB: CRACK_PATHS[(i + 1) % RAYS.length],
  };
});

function toDropShadow(s: ShadowPose): string {
  if (s.opacity <= 0) return "none";
  return `drop-shadow(${s.offsetX.toFixed(2)}px ${s.offsetY.toFixed(2)}px ${s.blur.toFixed(2)}px rgba(58, 20, 8, ${s.opacity.toFixed(3)}))`;
}

function WaxBody({ prefix }: { prefix: string }) {
  const outerId = `${prefix}-outer`;
  const basinId = `${prefix}-basin`;
  const basinClipId = `${prefix}-basin-clip`;

  return (
    <>
      <defs>
        <radialGradient id={outerId} cx="36%" cy="32%" r="68%" fx="30%" fy="26%">
          <stop offset="0%" stopColor="#EB7E55" />
          <stop offset="48%" stopColor="#D85A30" />
          <stop offset="82%" stopColor="#B4411C" />
          <stop offset="100%" stopColor="#7D260D" />
        </radialGradient>
        <radialGradient id={basinId} cx="60%" cy="62%" r="72%">
          <stop offset="0%" stopColor="#C94B22" />
          <stop offset="68%" stopColor="#AA3816" />
          <stop offset="100%" stopColor="#7A230B" />
        </radialGradient>
        <clipPath id={basinClipId}>
          <circle cx="50" cy="50" r="27" />
        </clipPath>
      </defs>

      <path d={SEAL_OUTLINE} fill={`url(#${outerId})`} />

      {/* Kilap tepi bibir lilin di arah key light kiri atas */}
      <path
        d="M20 42 A33 33 0 0 1 56 17"
        fill="none"
        stroke="#FFF1EA"
        strokeWidth="3.2"
        strokeLinecap="round"
        opacity="0.38"
      />
      <ellipse cx="29" cy="25" rx="4.2" ry="2.2" transform="rotate(-32 29 25)" fill="#FFF6F0" opacity="0.65" />

      {/* Lekukan cap tengah dengan inner shadow di sisi kiri atas */}
      <circle cx="50" cy="50" r="28.5" fill="none" stroke="#8F2D10" strokeWidth="1.2" opacity="0.55" />
      <circle cx="50" cy="50" r="27" fill={`url(#${basinId})`} />
      <g clipPath={`url(#${basinClipId})`}>
        <path
          d="M23 50 A27 27 0 0 1 77 50 A25 25 0 0 0 25 50 Z"
          transform="rotate(-42 50 50)"
          fill="#5C1706"
          opacity="0.65"
        />
        <path
          d="M29 66 A25 25 0 0 0 70 36"
          fill="none"
          stroke="#F39A78"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.45"
        />
      </g>
    </>
  );
}

function PadlockEmboss({ prefix }: { prefix: string }) {
  const faceId = `${prefix}-lock`;
  const shackle = "M43 46 V40.5 A7 7 0 0 1 57 40.5 V46";
  const body =
    "M40 46 H60 A2.6 2.6 0 0 1 62.6 48.6 V60.4 A2.6 2.6 0 0 1 60 63 H40 A2.6 2.6 0 0 1 37.4 60.4 V48.6 A2.6 2.6 0 0 1 40 46 Z";
  const keyhole = "M50 52 A2 2 0 1 0 50.01 52 Z M48.8 53.5 H51.2 L51.8 58.2 H48.2 Z";

  const drawPass = (color: string, opacity: number, dx: number, dy: number) => (
    <g transform={`translate(${dx} ${dy})`} opacity={opacity}>
      <path d={shackle} fill="none" stroke={color} strokeWidth="3.2" strokeLinecap="round" />
      <path d={body} fill={color} />
    </g>
  );

  return (
    <g>
      <defs>
        <linearGradient id={faceId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F18D66" />
          <stop offset="55%" stopColor="#DF6339" />
          <stop offset="100%" stopColor="#B8421B" />
        </linearGradient>
      </defs>
      {drawPass("#6D1F0A", 0.72, 1.3, 1.5)}
      {drawPass("#FCE3D8", 0.8, -0.9, -0.9)}
      <g>
        <path d={shackle} fill="none" stroke={`url(#${faceId})`} strokeWidth="3.2" strokeLinecap="round" />
        <path d={body} fill={`url(#${faceId})`} />
        <path d={keyhole} fill="#7A230B" opacity="0.82" />
      </g>
    </g>
  );
}

function SealFragment({
  shard,
  prefix,
  lockOpacity,
}: {
  shard: (typeof SHARDS)[number];
  prefix: string;
  lockOpacity: MotionValue<number>;
}) {
  // Translasi & drop-shadow di luar rotasi 3D agar bayangan tetap jatuh ke kanan bawah sesuai KEY_LIGHT.
  const moveTransform = usePose((s) => {
    const f = s.seal.fragments[shard.index];
    return f ? `translate3d(${f.x}px, ${f.y}px, ${f.z}px) scale(${f.scale})` : "none";
  });
  const spinTransform = usePose((s) => {
    const f = s.seal.fragments[shard.index];
    return f ? `perspective(1100px) rotateX(${f.rotateX}deg) rotateY(${f.rotateY}deg) rotateZ(${f.rotateZ}deg)` : "none";
  });
  const opacity = usePose((s) => s.seal.fragments[shard.index]?.opacity ?? 0);
  const filter = usePose((s) => (s.seal.fragments[shard.index] ? toDropShadow(s.seal.fragments[shard.index].shadow) : "none"));
  const clipId = `${prefix}-shard-${shard.index}`;

  return (
    <motion.div className="absolute inset-0" style={{ transform: moveTransform, opacity, filter }}>
      <motion.div className="size-full" style={{ transform: spinTransform }}>
        <svg viewBox="0 0 100 100" className="size-full overflow-visible">
          <defs>
            <clipPath id={clipId}>
              <polygon points={shard.polygon} />
            </clipPath>
          </defs>
          <g clipPath={`url(#${clipId})`}>
            <WaxBody prefix={`${prefix}-b${shard.index}`} />
            <motion.g style={{ opacity: lockOpacity }}>
              <PadlockEmboss prefix={`${prefix}-l${shard.index}`} />
            </motion.g>
            <path d={shard.edgeA} fill="none" stroke="#5A1A07" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
            <path d={shard.edgeB} fill="none" stroke="#5A1A07" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
          </g>
        </svg>
      </motion.div>
    </motion.div>
  );
}

export default function WaxSeal() {
  const id = useId();
  const bodyOpacity = usePose((s) => s.seal.opacity);
  const sealFilter = usePose((s) => toDropShadow(s.seal.shadow));
  const crackOpacity = usePose((s) => (s.seal.opacity > 0 ? Math.min(1, s.seal.crack * 2.5) : 0));
  const crackTransform = usePose((s) => `scale(${0.15 + 0.85 * s.seal.crack})`);
  const lockOpacity = usePose((s) => s.seal.lockOpacity);
  const residueOpacity = usePose((s) => s.seal.residueOpacity);

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute left-1/2 top-[44%] -ml-[42px] -mt-[42px] size-[84px] [transform-style:preserve-3d]"
    >
      {/* Sisa lilin yang tertinggal di permukaan kertas setelah segel pecah */}
      <motion.div className="absolute inset-0 [transform:translateZ(1px)]" style={{ opacity: residueOpacity }}>
        <svg viewBox="0 0 100 100" className="size-full">
          <path
            d="M49 14 C60 13 70 18 76 26 C81 33 84 44 82 54 C79 65 74 75 63 80 C52 85 38 84 28 76 C19 69 14 57 16 44 C18 32 25 22 36 17 C41 15 45 14 49 14 Z M49 27 C39 27 30 35 29 47 C28 59 37 69 50 70 C62 71 71 62 71 49 C71 36 62 27 49 27 Z"
            fill="#D85A30"
            opacity="0.18"
          />
          <path d="M22 34 C25 32 28 35 26 39 C23 41 20 38 22 34 Z" fill="#B4411C" opacity="0.65" />
          <path d="M74 27 C77 28 79 31 76 34 C73 34 71 30 74 27 Z" fill="#D85A30" opacity="0.6" />
          <path d="M77 65 C80 66 79 71 75 71 C72 69 73 65 77 65 Z" fill="#B4411C" opacity="0.62" />
          <path d="M35 79 C39 78 41 82 38 84 C34 85 32 81 35 79 Z" fill="#B4411C" opacity="0.58" />
          <path d="M51 47 C54 46 56 49 53 52 C50 53 48 50 51 47 Z" fill="#9E3413" opacity="0.52" />
          <circle cx="23.5" cy="35.5" r="0.9" fill="#FCE3D8" opacity="0.45" />
          <circle cx="75.2" cy="29.2" r="0.8" fill="#FCE3D8" opacity="0.4" />
        </svg>
      </motion.div>

      {/* Badan segel lilin utuh + emboss gembok + garis retak radial */}
      <motion.div
        className="absolute inset-0 [transform:translateZ(4px)]"
        style={{ opacity: bodyOpacity, filter: sealFilter }}
      >
        <svg viewBox="0 0 100 100" className="size-full overflow-visible">
          <WaxBody prefix={`${id}-body`} />
          <motion.g style={{ opacity: lockOpacity }}>
            <PadlockEmboss prefix={`${id}-emboss`} />
          </motion.g>
        </svg>
        <motion.div
          className="absolute inset-0 origin-[49%_48%]"
          style={{ opacity: crackOpacity, transform: crackTransform }}
        >
          <svg viewBox="0 0 100 100" className="size-full overflow-visible">
            {CRACK_PATHS.map((d, i) => (
              <g key={i}>
                <path
                  d={d}
                  transform="translate(0.8 0.8)"
                  fill="none"
                  stroke="#F3A27E"
                  strokeWidth="0.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity="0.7"
                />
                <path
                  d={d}
                  fill="none"
                  stroke="#4A1405"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            ))}
          </svg>
        </motion.div>
      </motion.div>

      {/* 6 fragmen tak beraturan yang terlempar dengan rotasi 3D dan gravitasi */}
      <div className="absolute inset-0 [transform:translateZ(4px)] [transform-style:preserve-3d]">
        {SHARDS.map((shard) => (
          <SealFragment key={shard.index} shard={shard} prefix={id} lockOpacity={lockOpacity} />
        ))}
      </div>
    </div>
  );
}
