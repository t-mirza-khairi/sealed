"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

// Form bersama halaman daftar dan masuk; cookie sesi dipasang API lewat rewrite /api/*.
export default function FormAkun({ mode }: { mode: "daftar" | "masuk" }) {
  const router = useRouter();
  const [pesan, setPesan] = useState<string | null>(null);
  const [sibuk, setSibuk] = useState(false);

  async function kirim(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSibuk(true);
    setPesan(null);
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const res = await fetch(`/api/akun/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (res.ok) {
        router.push("/");
        router.refresh();
        return;
      }
      setPesan(((await res.json().catch(() => null)) as { pesan?: string } | null)?.pesan ?? "Gagal, coba lagi.");
    } catch {
      setPesan("API tidak terjangkau.");
    }
    setSibuk(false);
  }

  const daftar = mode === "daftar";
  return (
    <main className="mx-auto max-w-sm p-8">
      <h1 className="text-2xl font-semibold">{daftar ? "Daftar" : "Masuk"}</h1>
      <form onSubmit={kirim} className="mt-6 flex flex-col gap-4">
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
            minLength={daftar ? 8 : undefined}
            autoComplete={daftar ? "new-password" : "current-password"}
            className="rounded border p-2"
          />
        </label>
        {daftar && (
          <fieldset className="flex gap-4">
            <legend className="mb-1">Saya mendaftar sebagai</legend>
            <label className="flex items-center gap-1">
              <input type="radio" name="peran" value="freelancer" required /> Freelancer
            </label>
            <label className="flex items-center gap-1">
              <input type="radio" name="peran" value="klien" /> Klien
            </label>
          </fieldset>
        )}
        {pesan && (
          <p role="alert" className="text-red-700">
            {pesan}
          </p>
        )}
        <button type="submit" disabled={sibuk} className="rounded bg-black p-2 text-white disabled:opacity-50">
          {daftar ? "Daftar" : "Masuk"}
        </button>
      </form>
      {daftar ? (
        <p className="mt-4 text-sm">
          Dengan mendaftar, kamu menyetujui <Link href="/kebijakan-privasi" className="underline">kebijakan privasi</Link>.
          Sudah punya akun? <Link href="/masuk" className="underline">Masuk</Link>
        </p>
      ) : (
        <p className="mt-4 text-sm">
          Belum punya akun? <Link href="/daftar" className="underline">Daftar</Link>
        </p>
      )}
    </main>
  );
}
