export const TASKBAR_HEIGHT = 68;
export const NOTCH_HALF_WIDTH = 46;
export const NOTCH_DEPTH = 34;

export function computeTabCenterX(
  barWidth: number,
  count: number,
  activeIndex: number,
): number {
  if (count <= 0 || barWidth <= 0) return Math.max(0, barWidth / 2);
  const clamped = Math.max(0, Math.min(count - 1, activeIndex));
  return ((clamped + 0.5) / count) * barWidth;
}

export function buildCurvedTaskbarPath(
  barWidth: number,
  centerX: number,
  height = TASKBAR_HEIGHT,
): string {
  const w = Math.max(1, Math.round(barWidth));
  const cx = Number(centerX.toFixed(2));
  const left = Number((cx - NOTCH_HALF_WIDTH).toFixed(2));
  const right = Number((cx + NOTCH_HALF_WIDTH).toFixed(2));
  const c1x = Number((cx - 26).toFixed(2));
  const c2x = Number((cx - 24).toFixed(2));
  const c3x = Number((cx + 24).toFixed(2));
  const c4x = Number((cx + 26).toFixed(2));

  return [
    `M -60 0`,
    `L ${left} 0`,
    `C ${c1x} 0 ${c2x} ${NOTCH_DEPTH} ${cx} ${NOTCH_DEPTH}`,
    `C ${c3x} ${NOTCH_DEPTH} ${c4x} 0 ${right} 0`,
    `L ${w + 60} 0`,
    `L ${w + 60} ${height}`,
    `L -60 ${height}`,
    `Z`,
  ].join(" ");
}
