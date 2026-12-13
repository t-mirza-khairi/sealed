"use client";

import { useState } from "react";
import { startDemo } from "./demoApi";

export function TryDemoButton({ className }: { className?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setBusy(true);
    setError(null);
    try {
      await startDemo();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" onClick={handleClick} disabled={busy} aria-busy={busy} className={className}>
        {busy ? "Menyiapkan demo…" : "Coba demo"}
      </button>
      {error && (
        <p role="alert" className="text-xs text-[#b91c1c]">
          {error}
        </p>
      )}
    </>
  );
}
