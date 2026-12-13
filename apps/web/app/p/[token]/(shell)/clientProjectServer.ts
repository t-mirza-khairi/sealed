import { cache } from "react";
import { cookies } from "next/headers";
import { extractApiErrorMessage } from "@/components/client-billing/billingModel";
import type { ClientProjectView } from "@/components/client-billing/types";
import type { CurrentUser } from "@/components/dashboard/types";

const API = process.env.API_URL ?? "http://localhost:8080";

export type ClientProjectFetchResult =
  | { kind: "ok"; project: ClientProjectView }
  | { kind: "not_found" }
  | { kind: "draft"; message: string }
  | { kind: "error"; message: string };

export const fetchClientProject = cache(
  async (token: string): Promise<ClientProjectFetchResult> => {
    try {
      const res = await fetch(`${API}/api/p/${encodeURIComponent(token)}`, {
        cache: "no-store",
      });
      if (res.status === 404) return { kind: "not_found" };
      const body = await res.json().catch(() => null);
      if (res.status === 409) {
        return {
          kind: "draft",
          message: extractApiErrorMessage(body, "Kontrak sedang disiapkan Freelancer."),
        };
      }
      if (!res.ok || !body) {
        return {
          kind: "error",
          message: extractApiErrorMessage(body, "Data proyek belum dapat dimuat."),
        };
      }
      return { kind: "ok", project: body as ClientProjectView };
    } catch {
      return { kind: "error", message: "Tidak dapat terhubung ke server API." };
    }
  },
);

// Akses tetap lewat token (ADR-0004); sesi hanya mengubah label "Tanpa Login".
export const fetchClientSession = cache(async (): Promise<CurrentUser | null> => {
  const cookie = (await cookies()).toString();
  if (!cookie) return null;
  const res = await fetch(`${API}/api/auth/me`, { cache: "no-store", headers: { cookie } }).catch(
    () => null,
  );
  if (!res?.ok) return null;
  const user = (await res.json().catch(() => null)) as CurrentUser | null;
  return user?.role === "client" ? user : null;
});
