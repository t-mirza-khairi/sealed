import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Logo } from "@/components/Logo";
import { EvidenceWorkspace } from "@/components/evidence/EvidenceWorkspace";
import type { EvidencePackage } from "@/components/evidence/types";

export const dynamic = "force-dynamic";

const API = process.env.API_URL ?? "http://localhost:8080";

type FetchResult =
  | { kind: "ok"; data: EvidencePackage }
  | { kind: "unauthenticated" }
  | { kind: "not_found" }
  | { kind: "error"; message: string };

async function fetchFreelancerEvidence(
  projectId: number,
  cookie: string,
): Promise<FetchResult> {
  try {
    const res = await fetch(`${API}/api/projects/${projectId}/evidence`, {
      cache: "no-store",
      headers: { cookie },
    });
    if (res.status === 401) return { kind: "unauthenticated" };
    if (res.status === 404 || res.status === 403) return { kind: "not_found" };
    const body = await res.json().catch(() => null);
    if (!res.ok || !body) {
      const msg =
        body && typeof body === "object" && "message" in body && typeof body.message === "string"
          ? body.message
          : "Paket Bukti belum dapat dimuat.";
      return { kind: "error", message: msg };
    }
    return { kind: "ok", data: body as EvidencePackage };
  } catch {
    return { kind: "error", message: "Tidak dapat terhubung ke server API." };
  }
}

export default async function FreelancerEvidencePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const projectId = Number(id);
  if (!Number.isSafeInteger(projectId) || projectId <= 0) {
    notFound();
  }

  const cookie = (await cookies()).toString();
  const result = await fetchFreelancerEvidence(projectId, cookie);

  if (result.kind === "unauthenticated") {
    redirect("/login");
  }
  if (result.kind === "not_found") {
    notFound();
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
          <div className="flex justify-center gap-2">
            <a
              href={`/projects/${projectId}/evidence`}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#1d1d1f] px-4 text-xs font-medium text-[#f5f5f7] hover:bg-[#48484d]"
            >
              <RefreshCw size={14} aria-hidden />
              Muat ulang
            </a>
            <Link
              href="/dashboard"
              className="inline-flex h-11 items-center rounded-lg border border-[#d2d2d7] bg-white px-4 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
            >
              Kembali ke Dashboard
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <div className="min-h-svh bg-[#f5f5f7] text-[#1d1d1f] [color-scheme:light] print:bg-white">
      <header className="border-b border-[#e5e5ea] bg-white print:hidden">
        <div className="mx-auto flex max-w-[1120px] items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard?tab=projects"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#e5e5ea] bg-white px-3 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477]"
            >
              <ArrowLeft size={14} aria-hidden />
              Proyek saya
            </Link>
            <Logo className="text-base text-[#1d1d1f]" />
          </div>
          <span className="rounded-[4px] border border-[#d2d2d7] bg-[#f5f5f7] px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.06em] text-[#3a3a3f] uppercase">
            Freelancer
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-[1120px] px-4 py-6 sm:px-6 sm:py-8 print:max-w-none print:p-0">
        <EvidenceWorkspace
          source={{ role: "freelancer", projectId }}
          audience="freelancer"
          initialPackage={result.data}
        />
      </main>
    </div>
  );
}
