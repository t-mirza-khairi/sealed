"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";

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
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  return (
    <button
      type="button"
      onClick={logout}
      disabled={busy}
      className={`inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#d2d2d7] bg-white px-3.5 text-xs font-medium text-[#1d1d1f] transition-colors motion-reduce:transition-none hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      <LogOut size={15} aria-hidden />
      <span>{busy ? "Keluar..." : "Keluar"}</span>
    </button>
  );
}
