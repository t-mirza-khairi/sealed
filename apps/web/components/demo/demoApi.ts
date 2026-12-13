"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

export type DemoState = {
  role: "client" | "freelancer" | null;
  brief_id: number;
  project_id: number | null;
  client_link: string | null;
};

export const AUTH_CHANGED_EVENT = "sealed:auth-changed";

export function notifyAuthChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
  }
}

export function hasDemoHintCookie(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie.split(";").some((entry) => entry.trim() === "sealed_demo=1");
}

export function clearDemoHintCookie(): void {
  if (typeof document === "undefined") return;
  document.cookie = "sealed_demo=; Path=/; SameSite=Lax; Max-Age=0";
}

async function postJson(url: string, body?: unknown): Promise<{ redirect: string }> {
  const res = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.redirect) {
    throw new Error(data?.message ?? "Mode coba belum dapat dibuka. Coba lagi sebentar.");
  }
  return data;
}

/** Tombol "Coba demo": buat Salinan Demo lalu buka Brief-nya sebagai Klien. */
export async function startDemo() {
  window.location.assign((await postJson("/api/demo")).redirect);
}

/** Toggle "Lihat sebagai": tukar sesi ke peran lain di Salinan Demo yang sama. */
export async function switchDemoRole(role: "client" | "freelancer") {
  window.location.assign((await postJson("/api/demo/switch", { role })).redirect);
}

/** Keadaan Salinan Demo sesi ini, atau `null` untuk akun biasa dan pengunjung tanpa sesi. */
export function useDemo(): DemoState | null {
  const pathname = usePathname();
  const [demo, setDemo] = useState<DemoState | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const onAuthChanged = () => setRefreshTick((n) => n + 1);
    window.addEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
  }, []);

  useEffect(() => {
    if (!hasDemoHintCookie()) {
      setDemo(null);
      return;
    }
    let alive = true;
    fetch("/api/demo", { credentials: "include", cache: "no-store" })
      .then((res) => {
        if (!res.ok) {
          clearDemoHintCookie();
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (alive) setDemo(data);
      })
      .catch(() => {
        if (alive) setDemo(null);
      });
    return () => {
      alive = false;
    };
  }, [pathname, refreshTick]);

  return demo;
}
