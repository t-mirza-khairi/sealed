import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircle, RefreshCw } from "lucide-react";
import { Logo } from "@/components/Logo";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import {
  fetchDashboardBriefs,
  fetchDashboardProjects,
  getDashboardSession,
} from "./dashboardServer";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const session = await getDashboardSession();

  if (session.kind === "unauthenticated") {
    redirect("/login");
  }
  if (session.kind === "onboarding") {
    redirect("/onboarding");
  }
  if (session.kind === "error") {
    return (
      <main className="flex min-h-svh items-center justify-center bg-[#f5f5f7] px-4 py-12 text-[#1d1d1f] [color-scheme:light]">
        <section
          role="alert"
          className="w-full max-w-md space-y-4 rounded-2xl border border-[#b91c1c]/40 bg-white p-8 text-center"
        >
          <div className="flex justify-center">
            <Logo className="text-xl text-[#1d1d1f]" />
          </div>
          <div className="mx-auto inline-flex size-11 items-center justify-center rounded-full bg-[#fef2f2] text-[#b91c1c]">
            <AlertCircle size={20} aria-hidden />
          </div>
          <h1 className="text-lg font-semibold text-[#1d1d1f]">{session.message}</h1>
          <p className="text-xs leading-relaxed text-[#6e6e73]">
            {session.detail ??
              "Pastikan layanan API berjalan dan sesi masukmu aktif, lalu muat ulang halaman."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <a
              href="/dashboard"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#1d1d1f] px-4 text-xs font-medium text-[#f5f5f7] transition-colors motion-reduce:transition-none hover:bg-[#48484d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
            >
              <RefreshCw size={14} aria-hidden />
              Muat ulang halaman
            </a>
            <Link
              href="/login"
              className="inline-flex h-11 items-center justify-center rounded-lg border border-[#d2d2d7] bg-white px-4 text-xs font-medium text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7]"
            >
              Ke halaman Masuk
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const { cookie, user } = session;
  const [projectsResult, briefsResult] = await Promise.all([
    fetchDashboardProjects(cookie, user),
    fetchDashboardBriefs(cookie, { category: "all", city: "", page: 1 }),
  ]);

  if (projectsResult.unauthenticated) {
    redirect("/login");
  }

  return (
    <Suspense>
      <DashboardShell
        user={user}
        initialProjects={projectsResult.projects}
        projectsFailed={!projectsResult.available}
        initialBriefTotal={briefsResult.page.total}
      >
        {children}
      </DashboardShell>
    </Suspense>
  );
}
