"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/Logo";
import type { Role } from "@/components/dashboard/types";
import { destinationAfterRoleChoice } from "@/components/onboarding/onboardingModel";

const CHOICES: { role: Role; title: string; description: string }[] = [
  { role: "client", title: "Saya Klien", description: "Memposting Brief dan memilih Penawaran." },
  { role: "freelancer", title: "Saya Freelancer", description: "Menawar Brief dan mengerjakan proyek." },
];

export function RoleChooser() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function choose(role: Role) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const destination = destinationAfterRoleChoice(res.status);
      if (destination) {
        router.push(destination);
        router.refresh();
        return;
      }
      const body = (await res.json().catch(() => null)) as { message?: string } | null;
      setError(body?.message ?? "Gagal menyimpan Peran, coba lagi.");
    } catch {
      setError("Server tidak terjangkau.");
    }
    setBusy(false);
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-[#f5f5f7] px-4 py-12 text-[#1d1d1f] [color-scheme:light]">
      <section className="w-full max-w-xl space-y-6">
        <div className="flex justify-center">
          <Logo className="text-xl text-[#1d1d1f]" />
        </div>
        <h1 className="text-center text-xl font-semibold">Pilih Peran kamu</h1>
        <div className="grid gap-4 sm:grid-cols-2">
          {CHOICES.map((choice) => (
            <button
              key={choice.role}
              type="button"
              disabled={busy}
              onClick={() => choose(choice.role)}
              className="rounded-2xl border border-[#d2d2d7] bg-white p-6 text-left transition-colors motion-reduce:transition-none hover:border-[#1d1d1f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f] disabled:opacity-60"
            >
              <span className="block text-base font-semibold">{choice.title}</span>
              <span className="mt-2 block text-sm text-[#6e6e73]">{choice.description}</span>
            </button>
          ))}
        </div>
        <p className="text-center text-xs text-[#6e6e73]">Peran tidak bisa diganti nanti.</p>
        {error && (
          <p role="alert" className="text-center text-sm text-[#b91c1c]">
            {error}
          </p>
        )}
      </section>
    </main>
  );
}
