import {
  extractApiErrorMessage,
  validateContractApprovalName,
} from "./billingModel.ts";
import type { ClientProjectView } from "./types.ts";

export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

type ClientFetchResult =
  | { kind: "ok"; project: ClientProjectView }
  | { kind: "not_found" }
  | { kind: "draft"; message: string }
  | { kind: "error"; message: string };

export type ApproveContractResult =
  | { kind: "validation_error"; message: string }
  | { kind: "ok"; project: ClientProjectView }
  | { kind: "not_found"; message: string }
  | {
      kind: "conflict";
      message: string;
      project?: ClientProjectView;
    }
  | { kind: "error"; message: string };

const NETWORK_FALLBACK = "Gagal, coba lagi.";

function resolveApiError(status: number, body: unknown): string {
  if (status >= 500 || !body) return NETWORK_FALLBACK;
  return extractApiErrorMessage(body, NETWORK_FALLBACK);
}

export async function fetchClientProjectView(
  token: string,
  fetchFn: FetchLike,
): Promise<ClientFetchResult> {
  try {
    const res = await fetchFn(`/api/p/${encodeURIComponent(token)}`, {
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
        message: resolveApiError(res.status, body),
      };
    }
    return { kind: "ok", project: body as ClientProjectView };
  } catch {
    return { kind: "error", message: NETWORK_FALLBACK };
  }
}

export async function approveClientContractAndReload(
  token: string,
  rawName: string,
  fetchFn: FetchLike = fetch,
): Promise<ApproveContractResult> {
  const validated = validateContractApprovalName(rawName);
  if (!validated.ok) {
    return { kind: "validation_error", message: validated.message };
  }

  try {
    const res = await fetchFn(
      `/api/p/${encodeURIComponent(token)}/contract/approve`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: validated.name }),
      },
    );
    const body = await res.json().catch(() => null);

    if (res.status === 404) {
      return {
        kind: "not_found",
        message: extractApiErrorMessage(body, "Link proyek tidak ditemukan."),
      };
    }

    if (res.status === 409) {
      const reloaded = await fetchClientProjectView(token, fetchFn);
      return {
        kind: "conflict",
        message: extractApiErrorMessage(
          body,
          "Kontrak belum dikirim Freelancer atau sudah disetujui.",
        ),
        project: reloaded.kind === "ok" ? reloaded.project : undefined,
      };
    }

    if (!res.ok) {
      return {
        kind: "error",
        message: resolveApiError(res.status, body),
      };
    }

    const reloaded = await fetchClientProjectView(token, fetchFn);
    if (reloaded.kind === "ok") {
      return { kind: "ok", project: reloaded.project };
    }
    return { kind: "error", message: NETWORK_FALLBACK };
  } catch {
    return { kind: "error", message: NETWORK_FALLBACK };
  }
}
