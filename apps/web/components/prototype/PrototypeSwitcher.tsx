"use client";

import { useCallback, useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";

export type PrototypeVariantOption = {
  key: string;
  name: string;
};

type PrototypeSwitcherProps = {
  variants: PrototypeVariantOption[];
  current: string;
  stateSummary?: string;
};

/**
 * Bilah pengalih varian mengambang khusus prototype UI.
 * Disembunyikan otomatis pada build produksi (`NODE_ENV === "production"`).
 */
export function PrototypeSwitcher({ variants, current, stateSummary }: PrototypeSwitcherProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const currentIndex = Math.max(
    0,
    variants.findIndex((item) => item.key.toUpperCase() === current.toUpperCase()),
  );
  const activeOption = variants[currentIndex] ?? variants[0];

  const selectVariant = useCallback(
    (nextIndex: number) => {
      const target = variants[nextIndex];
      if (!target) return;
      const params = new URLSearchParams(searchParams.toString());
      params.set("variant", target.key);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams, variants],
  );

  const goPrev = useCallback(() => {
    const nextIndex = (currentIndex - 1 + variants.length) % variants.length;
    selectVariant(nextIndex);
  }, [currentIndex, selectVariant, variants.length]);

  const goNext = useCallback(() => {
    const nextIndex = (currentIndex + 1) % variants.length;
    selectVariant(nextIndex);
  }, [currentIndex, selectVariant, variants.length]);

  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [goNext, goPrev]);

  if (process.env.NODE_ENV === "production") {
    return null;
  }

  return (
    <aside
      aria-label="Pengalih varian prototype"
      className="fixed bottom-5 left-1/2 z-50 flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/15 bg-[#1d1d1f]/95 px-2 py-1.5 text-[#f5f5f7] shadow-[0_14px_34px_-8px_rgba(0,0,0,0.45)] backdrop-blur-md"
    >
      <button
        type="button"
        onClick={goPrev}
        aria-label="Varian sebelumnya"
        title="Varian sebelumnya (←)"
        className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#d2d2d7] transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4ad0be]"
      >
        <ChevronLeft size={18} strokeWidth={2} aria-hidden />
      </button>

      <div className="flex min-w-0 items-center gap-2.5 px-2 text-xs sm:text-sm">
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-semibold text-white">
          <span className="inline-block size-2 rounded-full bg-[#4ad0be]" aria-hidden />
          {activeOption ? `${activeOption.key} (${activeOption.name})` : current}
        </span>
        {stateSummary && (
          <span className="hidden max-w-[340px] truncate border-l border-white/15 pl-2.5 font-mono text-[11px] text-[#aaaaaa] md:inline">
            {stateSummary}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={goNext}
        aria-label="Varian berikutnya"
        title="Varian berikutnya (→)"
        className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#d2d2d7] transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4ad0be]"
      >
        <ChevronRight size={18} strokeWidth={2} aria-hidden />
      </button>
    </aside>
  );
}
