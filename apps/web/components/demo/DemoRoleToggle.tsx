"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { switchDemoRole, useDemo } from "./demoApi";
import { hasMobileBottomTaskbar } from "./demoLayout";

const ROLES = [
  { role: "client", label: "Klien" },
  { role: "freelancer", label: "Freelancer" },
] as const;

/** Bar "Lihat sebagai" yang hanya muncul untuk sesi Salinan Demo. */
export function DemoRoleToggle() {
  const pathname = usePathname();
  const demo = useDemo();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!demo) return null;

  const displayRole = pathname?.startsWith("/p/") ? "client" : demo.role;
  const aboveTaskbar = hasMobileBottomTaskbar(pathname);

  async function choose(role: "client" | "freelancer") {
    setBusy(true);
    setError(null);
    try {
      await switchDemoRole(role);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      {/* Ruang kosong di dasar halaman supaya bar fixed tidak menutupi tombol terakhir. */}
      <div aria-hidden className={aboveTaskbar ? "h-52 lg:h-28 print:hidden" : "h-28 print:hidden"} />
      <div
        className={`pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4 pb-[env(safe-area-inset-bottom)] print:hidden ${
          aboveTaskbar ? "bottom-[104px] lg:bottom-4" : "bottom-4"
        }`}
      >
        <div className="pointer-events-auto flex flex-col items-center gap-1.5 rounded-2xl border border-[#d2d2d7] bg-white/95 px-4 py-2.5 text-[#1d1d1f] shadow-lg backdrop-blur-md">
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-[#6e6e73]">Lihat sebagai</span>
            <div role="group" aria-label="Lihat sebagai" className="flex rounded-full bg-[#f5f5f7] p-0.5">
              {ROLES.map(({ role, label }) => {
                const active = displayRole === role;
                return (
                  <button
                    key={role}
                    type="button"
                    aria-pressed={active}
                    disabled={busy || active}
                    onClick={() => choose(role)}
                    className={`min-h-9 cursor-pointer rounded-full px-4 text-xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] disabled:cursor-default ${
                      active ? "bg-[#1d1d1f] text-[#f5f5f7]" : "text-[#1d1d1f] hover:bg-white"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
          <p className="text-[0.7rem] text-[#6e6e73]">Salinan Demo milikmu, dihapus otomatis setelah 24 jam.</p>
          {error && (
            <p role="alert" className="text-xs text-[#b91c1c]">
              {error}
            </p>
          )}
        </div>
      </div>
    </>
  );
}
