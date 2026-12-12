import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AlertCircle, RefreshCw } from "lucide-react";
import { Logo } from "@/components/Logo";
import { buildBriefsBoardUrl, parseBriefPage, type BriefPage } from "@/components/brief/briefModel";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import type { FreelancerProfile } from "@/components/profile/profileModel";
import {
  extractApiErrorMessage,
  normalizeProjectToItem,
} from "@/components/dashboard/dashboardModel";
import type {
  CurrentUser,
  DashboardApiAvailability,
  DashboardProjectItem,
  ProjectApiResponse,
} from "@/components/dashboard/types";

export const dynamic = "force-dynamic";

const API = process.env.API_URL ?? "http://localhost:8080";

type MeFetchResult =
  | { kind: "ok"; user: CurrentUser }
  | { kind: "unauthenticated" }
  | { kind: "error"; message: string; detail?: string };

async function fetchMe(cookie: string): Promise<MeFetchResult> {
  try {
    const res = await fetch(`${API}/api/auth/me`, {
      cache: "no-store",
      headers: { cookie },
    });
    if (res.status === 401) {
      return { kind: "unauthenticated" };
    }
    const contentType = res.headers.get("content-type") ?? "";
    const serverHeader = res.headers.get("server");
    const isJson = contentType.toLowerCase().includes("application/json");
    const body = isJson ? await res.json().catch(() => null) : null;

    if (!isJson || res.status === 404) {
      const serverNote = serverHeader ? ` (${serverHeader})` : "";
      return {
        kind: "error",
        message: "Alamat API tidak mengarah ke backend Sealed.",
        detail: `Respons dari ${API}/api/auth/me adalah HTTP ${res.status}${serverNote} non-API. Kemungkinan port bentrok dengan layanan lain atau backend API Sealed belum menyala.`,
      };
    }

    if (!res.ok || !body) {
      return {
        kind: "error",
        message: extractApiErrorMessage(body, "Sesi dashboard belum dapat dimuat."),
      };
    }
    return { kind: "ok", user: body as CurrentUser };
  } catch {
    return {
      kind: "error",
      message: "Server API Sealed belum terjangkau.",
      detail: `Tidak dapat terhubung ke ${API}. Pastikan container Postgres, Garage, dan API Sealed sudah berjalan.`,
    };
  }
}

async function fetchProjectsIfSupported(
  cookie: string,
  user: CurrentUser,
): Promise<{ available: boolean; projects: DashboardProjectItem[] }> {
  try {
    const res = await fetch(`${API}/api/projects`, {
      cache: "no-store",
      headers: { cookie },
    });
    if (!res.ok) {
      return { available: false, projects: [] };
    }
    const body = (await res.json().catch(() => null)) as
      | ProjectApiResponse[]
      | { items?: ProjectApiResponse[]; projects?: ProjectApiResponse[] }
      | null;
    if (!body) {
      return { available: false, projects: [] };
    }
    const list = Array.isArray(body)
      ? body
      : Array.isArray(body.projects)
      ? body.projects
      : Array.isArray(body.items)
      ? body.items
      : null;
    if (!list) {
      return { available: false, projects: [] };
    }
    const freelancerFallbackName =
      user.role === "freelancer" ? user.full_name?.trim() || user.email : undefined;
    return {
      available: true,
      projects: list.map((raw) =>
        normalizeProjectToItem({
          ...raw,
          freelancer_name: raw.freelancer_name ?? freelancerFallbackName,
        }),
      ),
    };
  } catch {
    return { available: false, projects: [] };
  }
}

async function fetchBriefsIfSupported(
  cookie: string,
  page: number,
): Promise<{ available: boolean; page: BriefPage }> {
  const empty: BriefPage = { briefs: [], total: 0, page: 1, pageCount: 1 };
  try {
    const res = await fetch(`${API}${buildBriefsBoardUrl({ category: "all", city: "", page })}`, {
      cache: "no-store",
      headers: { cookie },
    });
    if (!res.ok) {
      return { available: false, page: empty };
    }
    const parsed = parseBriefPage(await res.json().catch(() => null));
    return parsed ? { available: true, page: parsed } : { available: false, page: empty };
  } catch {
    return { available: false, page: empty };
  }
}

async function fetchOwnProfile(cookie: string): Promise<FreelancerProfile | null> {
  try {
    const res = await fetch(`${API}/api/profile`, { cache: "no-store", headers: { cookie } });
    return res.ok ? ((await res.json()) as FreelancerProfile) : null;
  } catch {
    return null;
  }
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; page?: string }>;
}) {
  const { tab, page } = await searchParams;
  // Nomor halaman tidak valid jatuh ke halaman 1 alih-alih error 400 dari API.
  const briefPage = /^[1-9]\d{0,5}$/.test(page ?? "") ? Number(page) : 1;
  const cookie = (await cookies()).toString();
  const meResult = await fetchMe(cookie);

  if (meResult.kind === "unauthenticated") {
    redirect("/login");
  }

  if (meResult.kind === "error") {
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
          <h1 className="text-lg font-semibold text-[#1d1d1f]">{meResult.message}</h1>
          <p className="text-xs leading-relaxed text-[#6e6e73]">
            {meResult.detail ??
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

  // Akun baru (Daftar email/Google) belum punya Peran: pilih dulu di onboarding.
  const { role } = meResult.user;
  if (role === null) {
    redirect("/onboarding");
  }
  const user = { ...meResult.user, role };
  const [projectsResult, briefsResult, profile] = await Promise.all([
    fetchProjectsIfSupported(cookie, user),
    fetchBriefsIfSupported(cookie, briefPage),
    user.role === "freelancer" ? fetchOwnProfile(cookie) : Promise.resolve(null),
  ]);

  const apiAvailability: DashboardApiAvailability = {
    projectsList: projectsResult.available,
    briefsList: briefsResult.available,
    profileEdit: profile !== null,
  };

  return (
    <DashboardShell
      user={user}
      initialProjects={projectsResult.projects}
      initialBriefPage={briefsResult.page}
      apiAvailability={apiAvailability}
      initialProfile={profile}
      initialTab={tab}
      referenceDateIso={new Date().toISOString()}
    />
  );
}
