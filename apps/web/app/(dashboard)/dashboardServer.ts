import { cache } from "react";
import { cookies } from "next/headers";
import { buildBriefsBoardUrl, parseBriefPage, type BriefPage } from "@/components/brief/briefModel";
import {
  extractApiErrorMessage,
  normalizeProjectToItem,
} from "@/components/dashboard/dashboardModel";
import type {
  Category,
  CurrentUser,
  DashboardProjectItem,
  ProjectApiResponse,
  Role,
} from "@/components/dashboard/types";
import type { FreelancerProfile } from "@/components/profile/profileModel";

const API = process.env.API_URL ?? "http://localhost:8080";

export type DashboardSessionResult =
  | { kind: "ok"; cookie: string; user: CurrentUser & { role: Role } }
  | { kind: "unauthenticated" }
  | { kind: "onboarding" }
  | { kind: "error"; message: string; detail?: string };

export const getDashboardSession = cache(async (): Promise<DashboardSessionResult> => {
  const cookie = (await cookies()).toString();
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
    const me = body as CurrentUser;
    if (me.role === null) {
      return { kind: "onboarding" };
    }
    return { kind: "ok", cookie, user: { ...me, role: me.role } };
  } catch {
    return {
      kind: "error",
      message: "Server API Sealed belum terjangkau.",
      detail: `Tidak dapat terhubung ke ${API}. Pastikan container Postgres, Garage, dan API Sealed sudah berjalan.`,
    };
  }
});

export const fetchDashboardProjects = cache(
  async (
    cookie: string,
    user: CurrentUser & { role: Role },
  ): Promise<{ available: boolean; unauthenticated?: true; projects: DashboardProjectItem[] }> => {
    try {
      const res = await fetch(`${API}/api/projects`, {
        cache: "no-store",
        headers: { cookie },
      });
      if (res.status === 401) {
        return { available: false, unauthenticated: true, projects: [] };
      }
      if (!res.ok) {
        return { available: false, projects: [] };
      }
      const list: unknown = await res.json().catch(() => null);
      if (!Array.isArray(list)) {
        return { available: false, projects: [] };
      }
      const freelancerFallbackName =
        user.role === "freelancer" ? user.full_name?.trim() || user.email : undefined;
      return {
        available: true,
        projects: (list as ProjectApiResponse[]).map((raw) =>
          normalizeProjectToItem({
            ...raw,
            freelancer_name: raw.freelancer_name ?? freelancerFallbackName,
          }),
        ),
      };
    } catch {
      return { available: false, projects: [] };
    }
  },
);

export const fetchDashboardBriefs = cache(
  async (
    cookie: string,
    filters: { category: Category | "all"; city: string; page: number },
  ): Promise<{ available: boolean; page: BriefPage }> => {
    const empty: BriefPage = { briefs: [], total: 0, page: 1, pageCount: 1 };
    try {
      const res = await fetch(`${API}${buildBriefsBoardUrl(filters)}`, {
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
  },
);

export async function fetchOwnProfile(cookie: string): Promise<FreelancerProfile | null> {
  try {
    const res = await fetch(`${API}/api/profile`, { cache: "no-store", headers: { cookie } });
    return res.ok ? ((await res.json()) as FreelancerProfile) : null;
  } catch {
    return null;
  }
}
