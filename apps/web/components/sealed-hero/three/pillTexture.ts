import * as THREE from "three";

const SPARKLE_STAR =
  "M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z";

const ICONS = {
  sparkles: [SPARKLE_STAR, "M20 2v4M22 4h-4"],
  check: ["M20 6 9 17l-5-5"],
  download: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "M7 10l5 5 5-5", "M12 15V3"],
} as const;

export type PillIcon = keyof typeof ICONS;

/** Lebar (px kotak) dari tepi kiri kapsul sampai awal teks: cakram ikon + jarak. */
export const pillTextInsetPx = (heightPx: number) => heightPx + 4;

/**
 * Kapsul dua-tone: badan bergradasi dengan kilap atas, ikon di dalam cakram berwarna di kiri.
 * `dashed` menandai saran yang belum dikonfirmasi.
 */
export function createPillTexture({
  widthPx,
  heightPx,
  bg,
  border,
  discBg,
  discInk,
  icon,
  dashed = false,
  gloss = 0.28,
}: {
  widthPx: number;
  heightPx: number;
  bg: string;
  border: string;
  discBg: string;
  discInk: string;
  icon: PillIcon;
  dashed?: boolean;
  gloss?: number;
}): THREE.CanvasTexture {
  const s = 4;
  const canvas = document.createElement("canvas");
  canvas.width = widthPx * s;
  canvas.height = heightPx * s;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.scale(s, s);
    const x = 1;
    const y = 1;
    const w = widthPx - 2;
    const h = heightPx - 2;
    const r = h / 2;

    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = bg;
    ctx.fill();

    // Kilap atas dan bayang bawah tipis supaya kapsul terbaca sebagai benda, bukan stiker datar.
    ctx.save();
    ctx.clip();
    const sheen = ctx.createLinearGradient(0, y, 0, y + h);
    sheen.addColorStop(0, `rgba(255,255,255,${gloss})`);
    sheen.addColorStop(0.5, "rgba(255,255,255,0)");
    sheen.addColorStop(1, `rgba(0,0,0,${gloss * 0.35})`);
    ctx.fillStyle = sheen;
    ctx.fillRect(x, y, w, h);
    ctx.restore();

    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = border;
    ctx.setLineDash(dashed ? [4, 2.5] : []);
    ctx.stroke();
    ctx.setLineDash([]);

    const cx = x + r;
    const cy = y + r;
    const discR = r - 3;
    ctx.beginPath();
    ctx.arc(cx, cy, discR, 0, Math.PI * 2);
    ctx.fillStyle = discBg;
    ctx.fill();

    const iconPx = discR * 1.15;
    ctx.save();
    ctx.translate(cx - iconPx / 2, cy - iconPx / 2);
    ctx.scale(iconPx / 24, iconPx / 24);
    ctx.strokeStyle = discInk;
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const d of ICONS[icon]) ctx.stroke(new Path2D(d));
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
