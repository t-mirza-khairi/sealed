import { extractApiErrorMessage } from "./billingModel.ts";
import { fetchClientProjectView, type FetchLike } from "./clientContractApi.ts";
import type { ClientProjectView } from "./types.ts";

export type ClientActionResult<T> =
  | { kind: "ok"; data: T }
  | { kind: "error"; message: string; project?: ClientProjectView };

const NETWORK_FALLBACK = "Gagal, coba lagi.";

/** POST JSON ke `/api/p/{token}{path}`. Saat 409, data proyek dimuat ulang sesuai docs/api.md. */
export async function postClientAction<T = ClientProjectView>(
  token: string,
  path: string,
  body: unknown,
  fetchFn: FetchLike = fetch,
): Promise<ClientActionResult<T>> {
  try {
    const res = await fetchFn(`/api/p/${encodeURIComponent(token)}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data) return { kind: "ok", data: data as T };
    if (res.status >= 500 || !data) return { kind: "error", message: NETWORK_FALLBACK };
    const message = extractApiErrorMessage(data, NETWORK_FALLBACK);
    if (res.status === 409) {
      const reloaded = await fetchClientProjectView(token, fetchFn);
      if (reloaded.kind === "ok") return { kind: "error", message, project: reloaded.project };
    }
    return { kind: "error", message };
  } catch {
    return { kind: "error", message: NETWORK_FALLBACK };
  }
}
