/** Dua setengah lingkaran: biru tetap, hitam ikut `currentColor` agar terbaca di mode gelap. */
export function LogoMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 57 93" aria-hidden className={className}>
      <path d="M25 0A25 25 0 0 0 25 50Z" fill="#007aff" />
      <path d="M32 43A25 25 0 0 1 32 93Z" fill="currentColor" />
    </svg>
  );
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-[0.35em] font-extrabold leading-none tracking-[-0.04em] ${className}`}>
      <LogoMark className="h-[1.4em] w-auto" />
      sealed
    </span>
  );
}
