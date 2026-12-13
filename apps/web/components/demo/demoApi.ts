"use client";

import { useEffect, useState } from "react";

export type DemoState = {
  role: "client" | "freelancer" | null;
  brief_id: number;
  project_id: number | null;
  client_link: string | null;
};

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
  const [demo, setDemo] = useState<DemoState | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/demo", { credentials: "include", cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => alive && setDemo(data))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return demo;
}
