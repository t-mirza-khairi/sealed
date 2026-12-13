"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { clearDemoHintCookie, notifyAuthChanged } from "@/components/demo/demoApi";

type LogoutButtonProps = {
  className?: string;
};

/**
 * Tombol Keluar sesi autentikasi (`POST /api/auth/logout`).
 * Mengikuti target klik minimal 44px (`h-11`) dan gaya Flat-Chrome DESIGN.md.
 */
export default function LogoutButton({ className = "" }: LogoutButtonProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function logout() {
    if (busy) return;
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } finally {
      clearDemoHintCookie();
      notifyAuthChanged();
      router.push("/login");
      router.refresh();
    }
  }

  return (
    <button
      type="button"
      onClick={logout}
      disabled={busy}
      className={`inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--page-ink)] bg-[var(--page-ink)] px-3.5 text-xs font-medium text-white transition-colors motion-reduce:transition-none hover:bg-[#3a3a3f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--page-ink)] disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      <LogOut size={15} className="text-[#e5e5ea]" aria-hidden />
      <span>{busy ? "Keluar..." : "Keluar"}</span>
    </button>
  );
}
