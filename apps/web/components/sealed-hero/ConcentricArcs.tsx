/** Lengkung konsentris teal lembut di latar studio Light Mode, selaras dengan panel visual /login. */
export function ConcentricArcs({
  align = "right",
  className = "",
  opacity = 1,
}: {
  align?: "right" | "center" | "topRight";
  className?: string;
  opacity?: number;
}) {
  const cx = align === "center" ? 280 : 520;
  const cy = align === "topRight" ? 110 : 320;

  return (
    <div aria-hidden className={`pointer-events-none select-none overflow-hidden ${className}`} style={{ opacity }}>
      <svg
        viewBox="0 0 560 640"
        preserveAspectRatio={align === "center" ? "xMidYMid slice" : "xMaxYMid slice"}
        className="block size-full"
      >
        <circle cx={cx} cy={cy} r="465" fill="var(--hero-arc-outer, #d9f4f0)" />
        <circle cx={cx} cy={cy} r="360" fill="var(--hero-arc-mid, #98e3d9)" />
        <circle cx={cx} cy={cy} r="255" fill="var(--hero-arc-inner, #4ad0be)" opacity="0.55" />
      </svg>
    </div>
  );
}
