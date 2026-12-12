import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Logo } from "@/components/Logo";
import { BriefDetailWorkspace } from "@/components/brief/BriefDetailWorkspace";
import { briefBackLink, type BriefDetailApiResponse } from "@/components/brief/briefModel";
import { extractApiErrorMessage } from "@/components/dashboard/dashboardModel";
import type { CurrentUser } from "@/components/dashboard/types";

export const dynamic = "force-dynamic";

const API = process.env.API_URL ?? "http://localhost:8080";

type FetchResult<T> =
  | { kind: "ok"; data: T }
  | { kind: "unauthenticated" }
  | { kind: "not_found" }
  | { kind: "error"; message: string };

async function fetchJson<T>(path: string, cookie: string): Promise<FetchResult<T>> {
  try {
    const res = await fetch(`${API}${path}`, {
      cache: "no-store",
      headers: { cookie },
    });
    if (res.status === 401) return { kind: "unauthenticated" };
    if (res.status === 404) return { kind: "not_found" };
    const body = await res.json().catch(() => null);
    if (!res.ok || !body) {
      return {
        kind: "error",
        message: extractApiErrorMessage(body, "Data Brief belum dapat dimuat."),
      };
    }
    return { kind: "ok", data: body as T };
  } catch {
    return { kind: "error", message: "Tidak dapat terhubung ke server API." };
  }
}

export default async function BriefDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const briefId = Number(id);
  if (!Number.isSafeInteger(briefId) || briefId <= 0) {
    notFound();
  }

  const cookie = (await cookies()).toString();
  const [meRes, briefRes] = await Promise.all([
    fetchJson<CurrentUser>("/api/auth/me", cookie),
    fetchJson<BriefDetailApiResponse>(`/api/briefs/${briefId}`, cookie),
  ]);

  if (meRes.kind === "unauthenticated" || briefRes.kind === "unauthenticated") {
    redirect("/login");
  }
  if (meRes.kind === "not_found" || briefRes.kind === "not_found") {
    notFound();
  }
  if (meRes.kind === "error" || briefRes.kind === "error") {
    const msg =
      briefRes.kind === "error"
        ? briefRes.message
        : meRes.kind === "error"
        ? meRes.message
        : "Gagal memuat halaman.";
    return (
      <main className="flex min-h-svh items-center justify-center bg-[#f5f5f7] px-4 py-12 text-[#1d1d1f] [color-scheme:light]">
        <section
          role="alert"
          className="w-full max-w-md space-y-4 rounded-2xl border border-[#b91c1c]/40 bg-white p-8 text-center"
        >
          <div className="flex justify-center">
            <Logo className="text-xl text-[#1d1d1f]" />
          </div>
          <h1 className="text-lg font-semibold text-[#b91c1c]">{msg}</h1>
          <div className="flex justify-center gap-2">
            <a
              href={`/briefs/${briefId}`}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#1d1d1f] px-4 text-xs font-medium text-[#f5f5f7] hover:bg-[#48484d]"
            >
              <RefreshCw size={14} aria-hidden />
              Muat ulang
            </a>
            <Link
              href="/dashboard?tab=briefs"
              className="inline-flex h-11 items-center rounded-lg border border-[#d2d2d7] bg-white px-4 text-xs font-medium text-[#1d1d1f] hover:bg-[#f5f5f7]"
            >
              Kembali ke Papan Brief
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const user = meRes.data;
  if (user.role === null) {
    redirect("/onboarding");
  }

  const backLink = briefBackLink(user.role);

  return (
    <div className="min-h-svh bg-[#f5f5f7] text-[#1d1d1f] [color-scheme:light]">
      <header className="border-b border-[#e5e5ea] bg-white">
        {/* 908px = kolom konten 860px (.brief-ledger-shell) + padding 2×24px, agar tepi kiri header sejajar kartu. */}
        <div className="mx-auto flex max-w-[908px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href={backLink.href}
              className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-[#e5e5ea] bg-white px-3.5 text-sm font-medium text-[#1d1d1f] hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#158477]"
            >
              <ArrowLeft size={16} aria-hidden />
              {backLink.label}
            </Link>
            <Logo className="text-base text-[#1d1d1f]" />
          </div>
          <span className="rounded-[4px] border border-[#d2d2d7] bg-[#f5f5f7] px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.06em] text-[#3a3a3f] uppercase">
            {user.role === "freelancer" ? "Freelancer" : "Klien"}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-[908px] px-4 py-6 sm:px-6 sm:py-8">
        <BriefDetailWorkspace user={user} initialBrief={briefRes.data} />
      </main>
    </div>
  );
}
