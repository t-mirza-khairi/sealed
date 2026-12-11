import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { Logo } from "@/components/Logo";
import { extractApiErrorMessage } from "@/components/dashboard/dashboardModel";
import type { ProjectApiResponse } from "@/components/dashboard/types";
import { FreelancerProjectShell } from "@/components/freelancer-project/FreelancerProjectShell";

export const dynamic = "force-dynamic";

const API = process.env.API_URL ?? "http://localhost:8080";

type FetchResult =
  | { kind: "ok"; project: ProjectApiResponse }
  | { kind: "unauthenticated" }
  | { kind: "not_found" }
  | { kind: "error"; message: string };

async function fetchFreelancerProject(
  projectId: number,
  cookie: string,
): Promise<FetchResult> {
  try {
    const res = await fetch(`${API}/api/projects/${projectId}`, {
      cache: "no-store",
      headers: { cookie },
    });
    if (res.status === 401) return { kind: "unauthenticated" };
    if (res.status === 404 || res.status === 403) return { kind: "not_found" };
    const body = await res.json().catch(() => null);
    if (!res.ok || !body) {
      return {
        kind: "error",
        message: extractApiErrorMessage(body, "Proyek belum dapat dimuat."),
      };
    }
    return { kind: "ok", project: body as ProjectApiResponse };
  } catch {
    return { kind: "error", message: "Tidak dapat terhubung ke server API." };
  }
}

export default async function FreelancerProjectPage({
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
  const result = await fetchFreelancerProject(projectId, cookie);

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
          <h1 className="text-lg font-semibold text-[#b91c1c]">
            {result.message}
          </h1>
          <div className="flex justify-center gap-2">
            <a
              href={`/projects/${projectId}`}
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

  return <FreelancerProjectShell initialProject={result.project} />;
}
