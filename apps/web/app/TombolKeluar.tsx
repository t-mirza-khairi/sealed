"use client";

import { useRouter } from "next/navigation";

export default function TombolKeluar() {
  const router = useRouter();
  async function keluar() {
    await fetch("/api/akun/keluar", { method: "POST" });
    router.refresh();
  }
  return (
    <button onClick={keluar} className="rounded border px-3 py-1">
      Keluar
    </button>
  );
}
