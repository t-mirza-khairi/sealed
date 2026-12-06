"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/Logo";

// Form bersama halaman daftar dan masuk; cookie sesi dipasang API lewat rewrite /api/*.
export default function AuthForm({ mode }: { mode: "register" | "login" }) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (res.ok) {
        router.push("/dashboard");
        router.refresh();
        return;
      }
      const body = (await res.json().catch(() => null)) as { message?: string } | null;
      setMessage(body?.message ?? "Gagal, coba lagi.");
    } catch {
      setMessage("Server tidak terjangkau.");
    }
    setBusy(false);
  }

  const isRegister = mode === "register";
  return (
    <main className="mx-auto max-w-sm p-8">
      <Link href="/" className="mb-8 inline-block text-xl"><Logo /></Link>
      <h1 className="text-2xl font-semibold">{isRegister ? "Daftar" : "Masuk"}</h1>
      <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
        <label className="flex flex-col gap-1">
          Email
          <input name="email" type="email" required autoComplete="email" className="rounded border p-2" />
        </label>
        <label className="flex flex-col gap-1">
          Password
          <input
            name="password"
            type="password"
            required
            minLength={isRegister ? 8 : undefined}
            autoComplete={isRegister ? "new-password" : "current-password"}
            className="rounded border p-2"
          />
        </label>
        {isRegister && (
          <fieldset className="flex gap-4">
            <legend className="mb-1">Saya mendaftar sebagai</legend>
            <label className="flex items-center gap-1">
              <input type="radio" name="role" value="freelancer" required /> Freelancer
            </label>
            <label className="flex items-center gap-1">
              <input type="radio" name="role" value="client" /> Klien
            </label>
          </fieldset>
        )}
        {message && (
          <p role="alert" className="text-red-700 dark:text-red-400">
            {message}
          </p>
        )}
        <button type="submit" disabled={busy} className="rounded bg-[var(--page-ink)] p-2 text-[var(--page-bg)] disabled:opacity-50">
          {isRegister ? "Daftar" : "Masuk"}
        </button>
      </form>
      {isRegister ? (
        <p className="mt-4 text-sm">
          Dengan mendaftar, kamu menyetujui <Link href="/privacy" className="underline">kebijakan privasi</Link>.
          Sudah punya akun? <Link href="/login" className="underline">Masuk</Link>
        </p>
      ) : (
        <p className="mt-4 text-sm">
          Belum punya akun? <Link href="/register" className="underline">Daftar</Link>
        </p>
      )}
    </main>
  );
}
