import { test } from "node:test";
import assert from "node:assert/strict";
import {
  fetchProject,
  saveContractAndReload,
  sendContractAndReload,
  uploadMilestoneFileAndReload,
  withdrawContractAndReload,
  type FetchLike,
} from "./contractApi.ts";
import type { ContractPayload } from "./contractModel.ts";
import type { ProjectApiResponse } from "../dashboard/types.ts";

function makeProject(overrides: Partial<ProjectApiResponse> = {}): ProjectApiResponse {
  return {
    id: 7,
    name: "Logo Kopi Senja",
    category: "graphic_design",
    client_name: "Rina",
    client_whatsapp: "081234567890",
    client_link: "/p/token-kopi",
    contract: {
      status: "draft",
      price: 1_500_000,
      scope: {
        deliverable: "Logo utama",
        initial_concepts: "3 konsep",
        format: "SVG, PNG",
        revision_quota: "2 Putaran",
        milestones_payment: "40% / 60%",
        deadline: "7 hari",
        exclusions: "Cetak",
        usage_rights: "Penuh",
      },
      milestones: [
        { title: "Konsep", percent: 40 },
        { title: "Final", percent: 60 },
      ],
      revision_quota: 2,
      extra_revision_price: 50_000,
      approved_name: null,
      approved_at: null,
    },
    milestones: [
      {
        id: 201,
        title: "Konsep",
        percent: 40,
        status: "in_progress",
        files: [],
        selected_file_id: null,
        invoices: [],
      },
      {
        id: 202,
        title: "Final",
        percent: 60,
        status: "in_progress",
        files: [],
        selected_file_id: null,
        invoices: [],
      },
    ],
    ...overrides,
  };
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("saveContractAndReload sends PUT /contract then re-fetches GET /projects/{id} for fresh milestone IDs", async () => {
  const calls: Array<{ url: string; method: string; body?: string }> = [];
  const updatedWithNewIds = makeProject({
    milestones: [
      {
        id: 301,
        title: "Konsep",
        percent: 40,
        status: "in_progress",
        files: [],
        selected_file_id: null,
        invoices: [],
      },
      {
        id: 302,
        title: "Final",
        percent: 60,
        status: "in_progress",
        files: [],
        selected_file_id: null,
        invoices: [],
      },
    ],
  });

  const stubFetch: FetchLike = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    calls.push({
      url,
      method,
      body: typeof init?.body === "string" ? init.body : undefined,
    });
    if (method === "PUT" && url === "/api/projects/7/contract") {
      return jsonResponse(200, makeProject());
    }
    if (method === "GET" && url === "/api/projects/7") {
      return jsonResponse(200, updatedWithNewIds);
    }
    return jsonResponse(500, { message: "Unexpected call" });
  };

  const payload: ContractPayload = {
    price: 1_500_000,
    scope: updatedWithNewIds.contract.scope,
    milestones: updatedWithNewIds.contract.milestones,
    revision_quota: 2,
    extra_revision_price: 50_000,
  };

  const res = await saveContractAndReload(7, payload, stubFetch);
  assert.equal(res.kind, "ok");
  if (res.kind !== "ok") return;

  assert.equal(calls.length, 2);
  assert.equal(calls[0].method, "PUT");
  assert.equal(calls[0].url, "/api/projects/7/contract");
  assert.equal(calls[1].method, "GET");
  assert.equal(calls[1].url, "/api/projects/7");
  assert.equal(res.project.milestones?.[0].id, 301);
});

test("saveContractAndReload surfaces 422 validation error message from API without reloading", async () => {
  const calls: string[] = [];
  const stubFetch: FetchLike = async (input, init) => {
    calls.push(`${init?.method ?? "GET"} ${String(input)}`);
    return jsonResponse(422, { message: "Total persentase Milestone harus 100%." });
  };

  const project = makeProject();
  const res = await saveContractAndReload(
    7,
    {
      price: project.contract.price,
      scope: project.contract.scope,
      milestones: project.contract.milestones,
      revision_quota: project.contract.revision_quota,
      extra_revision_price: project.contract.extra_revision_price,
    },
    stubFetch,
  );

  assert.equal(res.kind, "error");
  if (res.kind !== "error") return;
  assert.equal(res.status, 422);
  assert.equal(res.message, "Total persentase Milestone harus 100%.");
  assert.deepEqual(calls, ["PUT /api/projects/7/contract"]);
});

test("sendContractAndReload and withdrawContractAndReload handle success, 409 reload, and 401", async () => {
  const sentProject = makeProject({
    contract: { ...makeProject().contract, status: "sent" },
  });
  const sendFetch: FetchLike = async (input, init) => {
    const method = init?.method ?? "GET";
    if (method === "POST" && String(input) === "/api/projects/7/contract/send") {
      return jsonResponse(200, sentProject);
    }
    return jsonResponse(200, sentProject);
  };
  const sendRes = await sendContractAndReload(7, sendFetch);
  assert.equal(sendRes.kind, "ok");
  if (sendRes.kind === "ok") {
    assert.equal(sendRes.project.contract.status, "sent");
  }

  const approvedProject = makeProject({
    contract: {
      ...makeProject().contract,
      status: "approved",
      approved_name: "Rina",
      approved_at: "2026-12-11T08:00:00Z",
    },
  });
  const withdrawCalls: string[] = [];
  const conflictFetch: FetchLike = async (input, init) => {
    const method = init?.method ?? "GET";
    withdrawCalls.push(`${method} ${String(input)}`);
    if (method === "POST" && String(input) === "/api/projects/7/contract/withdraw") {
      return jsonResponse(409, {
        message: "Kontrak belum dikirim atau sudah disetujui Klien.",
      });
    }
    return jsonResponse(200, approvedProject);
  };
  const withdrawRes = await withdrawContractAndReload(7, conflictFetch);
  assert.equal(withdrawRes.kind, "conflict");
  if (withdrawRes.kind !== "conflict") return;
  assert.equal(
    withdrawRes.message,
    "Kontrak belum dikirim atau sudah disetujui Klien.",
  );
  assert.equal(withdrawRes.project?.contract.status, "approved");
  assert.deepEqual(withdrawCalls, [
    "POST /api/projects/7/contract/withdraw",
    "GET /api/projects/7",
  ]);

  const unauthRes = await fetchProject(
    7,
    async () => jsonResponse(401, { message: "Belum masuk." }),
  );
  assert.equal(unauthRes.kind, "unauthenticated");
});

test("uploadMilestoneFileAndReload posts raw bytes with ?name= then reloads; 409 surfaces message", async () => {
  const calls: Array<{ url: string; method: string; body: unknown }> = [];
  let status = 201;
  const stubFetch: FetchLike = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    calls.push({ url, method, body: init?.body });
    if (method === "POST") return jsonResponse(status, { message: "Milestone sudah dikirim." });
    return jsonResponse(200, makeProject());
  };
  const file = new File(["x"], "konsep 1.png");

  const ok = await uploadMilestoneFileAndReload(7, 201, file, stubFetch);
  assert.equal(ok.kind, "ok");
  assert.equal(calls[0].url, "/api/projects/7/milestones/201/files?name=konsep%201.png");
  assert.equal(calls[0].body, file);
  assert.equal(calls[1].url, "/api/projects/7");

  status = 409;
  const conflict = await uploadMilestoneFileAndReload(7, 201, file, stubFetch);
  assert.equal(conflict.kind, "conflict");
  if (conflict.kind === "conflict") assert.equal(conflict.message, "Milestone sudah dikirim.");
});
