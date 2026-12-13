import type { ProjectApiResponse } from "../dashboard/types.ts";
import {
  extractApiErrorMessage,
  type ContractPayload,
} from "./contractModel.ts";

export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export type ProjectFetchResult =
  | { kind: "ok"; project: ProjectApiResponse }
  | { kind: "unauthenticated" }
  | { kind: "not_found" }
  | { kind: "error"; status: number; message: string };

export type ContractMutationResult =
  | { kind: "ok"; project: ProjectApiResponse }
  | { kind: "unauthenticated" }
  | { kind: "not_found" }
  | { kind: "conflict"; message: string; project?: ProjectApiResponse }
  | { kind: "error"; status: number; message: string };

const NETWORK_FALLBACK = "Gagal, coba lagi.";

export async function fetchProject(
  projectId: number,
  fetchFn: FetchLike = fetch,
): Promise<ProjectFetchResult> {
  try {
    const res = await fetchFn(`/api/projects/${projectId}`, {
      cache: "no-store",
    });
    if (res.status === 401) return { kind: "unauthenticated" };
    if (res.status === 404 || res.status === 403) return { kind: "not_found" };
    const body = await res.json().catch(() => null);
    if (!res.ok || !body) {
      return {
        kind: "error",
        status: res.status,
        message: extractApiErrorMessage(body, "Proyek belum dapat dimuat."),
      };
    }
    return { kind: "ok", project: body as ProjectApiResponse };
  } catch {
    return { kind: "error", status: 0, message: NETWORK_FALLBACK };
  }
}

async function mutateContractAndReload(
  projectId: number,
  path: string,
  init: RequestInit,
  fallbackError: string,
  fetchFn: FetchLike,
): Promise<ContractMutationResult> {
  try {
    const res = await fetchFn(path, init);
    if (res.status === 401) return { kind: "unauthenticated" };
    if (res.status === 404 || res.status === 403) return { kind: "not_found" };

    const body = await res.json().catch(() => null);
    if (res.status === 409) {
      const reloaded = await fetchProject(projectId, fetchFn);
      return {
        kind: "conflict",
        message: extractApiErrorMessage(
          body,
          "Status Kontrak sudah berubah. Halaman dimuat ulang.",
        ),
        project: reloaded.kind === "ok" ? reloaded.project : undefined,
      };
    }

    if (!res.ok) {
      return {
        kind: "error",
        status: res.status,
        message: extractApiErrorMessage(body, fallbackError),
      };
    }

    const reloaded = await fetchProject(projectId, fetchFn);
    if (reloaded.kind === "ok") {
      return { kind: "ok", project: reloaded.project };
    }
    if (reloaded.kind === "unauthenticated") {
      return { kind: "unauthenticated" };
    }
    if (reloaded.kind === "not_found") {
      return { kind: "not_found" };
    }
    return { kind: "error", status: reloaded.status, message: reloaded.message };
  } catch {
    return { kind: "error", status: 0, message: NETWORK_FALLBACK };
  }
}

export function saveContractAndReload(
  projectId: number,
  payload: ContractPayload,
  fetchFn: FetchLike = fetch,
): Promise<ContractMutationResult> {
  return mutateContractAndReload(
    projectId,
    `/api/projects/${projectId}/contract`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    "Draft Kontrak belum tersimpan.",
    fetchFn,
  );
}

export function sendContractAndReload(
  projectId: number,
  fetchFn: FetchLike = fetch,
): Promise<ContractMutationResult> {
  return mutateContractAndReload(
    projectId,
    `/api/projects/${projectId}/contract/send`,
    { method: "POST" },
    "Kontrak belum dapat dikirim.",
    fetchFn,
  );
}

export function withdrawContractAndReload(
  projectId: number,
  fetchFn: FetchLike = fetch,
): Promise<ContractMutationResult> {
  return mutateContractAndReload(
    projectId,
    `/api/projects/${projectId}/contract/withdraw`,
    { method: "POST" },
    "Kontrak belum dapat ditarik kembali.",
    fetchFn,
  );
}

export function submitMilestoneAndReload(
  projectId: number,
  milestoneId: number,
  fetchFn: FetchLike = fetch,
): Promise<ContractMutationResult> {
  return mutateContractAndReload(
    projectId,
    `/api/projects/${projectId}/milestones/${milestoneId}/submit`,
    { method: "POST" },
    "Milestone belum dapat dikirim.",
    fetchFn,
  );
}

export function uploadMilestoneFileAndReload(
  projectId: number,
  milestoneId: number,
  file: File,
  fetchFn: FetchLike = fetch,
): Promise<ContractMutationResult> {
  return mutateContractAndReload(
    projectId,
    `/api/projects/${projectId}/milestones/${milestoneId}/files?name=${encodeURIComponent(file.name)}`,
    {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/octet-stream" },
      body: file,
    },
    "File gagal diunggah.",
    fetchFn,
  );
}

export type ConfirmedRevisionItem = {
  id: number;
  final_label: "in_scope" | "out_of_scope";
  final_reason: string | null;
  final_price: number | null;
};

export function confirmRevisionRoundAndReload(
  projectId: number,
  roundId: number,
  items: ConfirmedRevisionItem[],
  fetchFn: FetchLike = fetch,
): Promise<ContractMutationResult> {
  return mutateContractAndReload(
    projectId,
    `/api/projects/${projectId}/revision-rounds/${roundId}/confirm`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    },
    "Label Permintaan belum dapat dikonfirmasi.",
    fetchFn,
  );
}
