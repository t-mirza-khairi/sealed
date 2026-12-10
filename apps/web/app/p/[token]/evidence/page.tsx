import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock, RefreshCw } from "lucide-react";
import { Logo } from "@/components/Logo";
import { EvidenceWorkspace } from "@/components/evidence/EvidenceWorkspace";
import type { EvidencePackage } from "@/components/evidence/types";

export const dynamic = "force-dynamic";

const API = process.env.API_URL ?? "http://localhost:8080";

type FetchResult =
  | { kind: "ok"; data: EvidencePackage }
  | { kind: "not_found" }
  | { kind: "draft"; message: string }
  | { kind: "error"; message: string };

async function fetchClientEvidence(token: string): Promise<FetchResult> {
  try {
    const res = await fetch(`${API}/api/p/${encodeURIComponent(token)}/evidence`, {
      cache: "no-store",
    });
    if (res.status === 404) return { kind: "not_found" };
    const body = await res.json().catch(() => null);
    const msg =
      body && typeof body === "object" && "message" in body && typeof body.message === "string"
        ? body.message
        : null;
    if (res.status === 409) {
      return { kind: "draft", message: msg ?? "Kontrak sedang disiapkan Freelancer." };
    }
    if (!res.ok || !body) {
      return { kind: "error", message: msg ?? "Paket Bukti belum dapat dimuat." };
    }
    return { kind: "ok", data: body as EvidencePackage };
  } catch {
    return { kind: "error", message: "Tidak dapat terhubung ke server API." };
  }
}

export default async function ClientEvidencePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const result = await fetchClientEvidence(token);

  if (result.kind === "not_found") {
    notFound();
  }

  if (result.kind === "draft") {
    return (
      <main className="flex min-h-svh items-center justify-center bg-[#f5f5f7] px-4 py-12 text-[#1d1d1f] [color-scheme:light]">
        <section className="w-full max-w-md space-y-4 rounded-2xl border border-[#e5e5ea] bg-white p-8 text-center">
          <div className="flex justify-center">
            <Logo className="text-xl text-[#1d1d1f]" />
          </div>
          <div className="mx-auto inline-flex size-11 items-center justify-center rounded-full border border-[#0051a8]/30 bg-[#eef4fc] text-[#0051a8]">
            <Clock size={20} aria-hidden />
          </div>
          <h1 className="text-xl font-semibold text-[#1d1d1f]">{result.message}</h1>
          <p className="text-sm leading-relaxed text-[#6e6e73]">
            Paket Bukti akan tampil setelah Kontrak dikirim dan disetujui.
          </p>
        </section>
      </main>
    );
  }

  if (result.kind === "error") {
    return (
      <main className="flex min-h-svh items-center justify-center bg-[#f5f5f7] px-4 py-12 text-[#1d1d1f] [color-scheme:light]">
        <section
          role="alert"
          className="w-full max-w-md space-y-4 rounded-2xl border border-[#b91c1c]/40 bg-white p-8 text-center"
        >
          <div className="flex justify-center">
            <Logo className="text-xl text-[#1d1d1f]" />
          </div>
          <h1 className="text-lg font-semibold text-[#b91c1c]">{result.message}</h1>
          <a
            href={`/p/${encodeURIComponent(token)}/evidence`}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#1d1d1f] px-4 text-sm font-medium text-[#f5f5f7] hover:bg-[#48484d]"
          >
            <RefreshCw size={15} aria-hidden />
            Muat ulang halaman
          </a>
        </section>
      </main>
    );
  }

  return (
    <div className="min-h-svh bg-[#f5f5f7] text-[#1d1d1f] [color-scheme:light] print:bg-white">
      <header className="border-b border-[#e5e5ea] bg-white print:hidden">
        <div className="mx-auto flex max-w-[960px] items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href={`/p/${encodeURIComponent(token)}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#e5e5ea] bg-white px-3 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0051a8]"
            >
              <ArrowLeft size={14} aria-hidden />
              Kembali ke proyek
            </Link>
            <Logo className="text-base text-[#1d1d1f]" />
          </div>
          <span className="rounded-[4px] border border-[#0051a8]/25 bg-[#eef4fc] px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.06em] text-[#0051a8] uppercase">
            Klien · Tanpa login
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-[960px] px-4 py-6 sm:px-6 sm:py-8 print:max-w-none print:p-0">
        <EvidenceWorkspace
          source={{ role: "client", token }}
          audience="client"
          initialPackage={result.data}
        />
      </main>
    </div>
  );
}
