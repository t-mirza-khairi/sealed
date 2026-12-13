"use client";

import Link from "next/link";
import { AlertCircle, RefreshCw } from "lucide-react";
import { Logo } from "@/components/Logo";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-svh items-center justify-center bg-[#f5f5f7] px-4 py-12 text-[#1d1d1f] [color-scheme:light]">
      <section
        role="alert"
        className="w-full max-w-md space-y-4 rounded-2xl border border-[#b91c1c]/40 bg-white p-8 text-center"
      >
        <div className="flex justify-center">
          <Logo className="text-xl text-[#1d1d1f]" />
        </div>
        <div className="mx-auto inline-flex size-11 items-center justify-center rounded-full bg-[#fef2f2] text-[#b91c1c]">
          <AlertCircle size={20} aria-hidden />
        </div>
        <h1 className="text-lg font-semibold text-[#1d1d1f]">
          Dashboard gagal dimuat
        </h1>
        <p className="text-xs leading-relaxed text-[#6e6e73]">
          {error.message?.trim() || "Terjadi kendala saat menyiapkan halaman dashboard."}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#1d1d1f] px-4 text-xs font-medium text-[#f5f5f7] transition-colors motion-reduce:transition-none hover:bg-[#48484d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
          >
            <RefreshCw size={14} aria-hidden />
            Coba lagi
          </button>
          <Link
            href="/login"
            className="inline-flex h-11 items-center justify-center rounded-lg border border-[#d2d2d7] bg-white px-4 text-xs font-medium text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7]"
          >
            Ke halaman Masuk
          </Link>
        </div>
      </section>
    </main>
  );
}
