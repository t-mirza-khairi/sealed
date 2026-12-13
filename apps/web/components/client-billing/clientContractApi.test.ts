import { test } from "node:test";
import assert from "node:assert/strict";
import {
  approveClientContractAndReload,
  type FetchLike,
} from "./clientContractApi.ts";
import type { ClientProjectView } from "./types.ts";

function makeClientProject(
  overrides: Partial<ClientProjectView> = {},
): ClientProjectView {
  return {
    id: 42,
    name: "Logo Kopi Senja",
    category: "graphic_design",
    client_name: "Rina · Kopi Senja",
    client_whatsapp: "081234567890",
    remaining_revision_quota: 2,
    payment_mode: "sandbox",
    contract: {
      status: "sent",
      price: 1_500_000,
      scope: {
        deliverable: "Logo utama",
        initial_concepts: "3 konsep",
        format: "SVG, PNG, PDF",
        revision_quota: "2 Putaran",
        milestones_payment: "40% / 60%",
        deadline: "7 hari",
        exclusions: "Stiker kemasan",
        usage_rights: "Komersial setelah lunas",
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
        id: 101,
        title: "Konsep",
        percent: 40,
        status: "in_progress",
        files: [],
        selected_file_id: null,
        invoices: [],
        payments: [],
        revision_rounds: [],
        addendums: [],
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

test("approveClientContractAndReload rejects empty name without hitting API", async () => {
  let called = false;
  const stubFetch: FetchLike = async () => {
    called = true;
    return jsonResponse(500, {});
  };

  const res = await approveClientContractAndReload("tok-1", "   ", stubFetch);
  assert.equal(called, false);
  assert.deepEqual(res, {
    kind: "validation_error",
    message: "Ketik nama Anda untuk menyetujui Kontrak.",
  });
});

test("approveClientContractAndReload sends trimmed name then reloads GET /api/p/{token}", async () => {
  const calls: Array<{ url: string; method: string; body?: string }> = [];
  const approvedProject = makeClientProject({
    contract: {
      ...makeClientProject().contract,
      status: "approved",
      approved_name: "Rina Kopi Senja",
      approved_at: "2026-12-11T08:30:00Z",
    },
  });

  const stubFetch: FetchLike = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    calls.push({
      url,
      method,
      body: typeof init?.body === "string" ? init.body : undefined,
    });
    if (method === "POST" && url === "/api/p/tok%2F1/contract/approve") {
      return jsonResponse(200, {
        id: approvedProject.id,
        contract: approvedProject.contract,
      });
    }
    if (method === "GET" && url === "/api/p/tok%2F1") {
      return jsonResponse(200, approvedProject);
    }
    return jsonResponse(500, { message: "Unexpected call" });
  };

  const res = await approveClientContractAndReload(
    "tok/1",
    "  Rina Kopi Senja  ",
    stubFetch,
  );
  assert.equal(res.kind, "ok");
  if (res.kind !== "ok") return;

  assert.equal(calls.length, 2);
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].url, "/api/p/tok%2F1/contract/approve");
  assert.equal(calls[0].body, JSON.stringify({ name: "Rina Kopi Senja" }));
  assert.equal(calls[1].method, "GET");
  assert.equal(calls[1].url, "/api/p/tok%2F1");
  assert.equal(res.project.contract.status, "approved");
  assert.equal(res.project.contract.approved_name, "Rina Kopi Senja");
  assert.equal(res.project.contract.approved_at, "2026-12-11T08:30:00Z");
});

test("approveClientContractAndReload handles 409 when already approved by reloading locked project and keeping message", async () => {
  const lockedProject = makeClientProject({
    contract: {
      ...makeClientProject().contract,
      status: "approved",
      approved_name: "Rina",
      approved_at: "2026-12-11T08:00:00Z",
    },
  });

  const stubFetch: FetchLike = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (method === "POST") {
      return jsonResponse(409, {
        message: "Kontrak belum dikirim Freelancer atau sudah disetujui.",
      });
    }
    if (method === "GET" && url === "/api/p/tok-1") {
      return jsonResponse(200, lockedProject);
    }
    return jsonResponse(500, {});
  };

  const res = await approveClientContractAndReload("tok-1", "Rina", stubFetch);
  assert.equal(res.kind, "conflict");
  if (res.kind !== "conflict") return;

  assert.equal(
    res.message,
    "Kontrak belum dikirim Freelancer atau sudah disetujui.",
  );
  assert.equal(res.project?.contract.status, "approved");
  assert.equal(res.project?.contract.approved_name, "Rina");
});

test("approveClientContractAndReload handles 409 when withdrawn to draft without returning a project", async () => {
  const stubFetch: FetchLike = async (_input, init) => {
    const method = init?.method ?? "GET";
    if (method === "POST") {
      return jsonResponse(409, {
        message: "Kontrak belum dikirim Freelancer atau sudah disetujui.",
      });
    }
    return jsonResponse(409, {
      message: "Kontrak sedang disiapkan Freelancer.",
    });
  };

  const res = await approveClientContractAndReload("tok-1", "Rina", stubFetch);
  assert.equal(res.kind, "conflict");
  if (res.kind !== "conflict") return;

  assert.equal(
    res.message,
    "Kontrak belum dikirim Freelancer atau sudah disetujui.",
  );
  assert.equal(res.project, undefined);
});

test("approveClientContractAndReload returns 'Gagal, coba lagi.' on 500 or non-JSON responses", async () => {
  const html502: FetchLike = async () =>
    new Response("<html>Bad Gateway</html>", { status: 502 });
  const res502 = await approveClientContractAndReload("tok-1", "Rina", html502);
  assert.deepEqual(res502, { kind: "error", message: "Gagal, coba lagi." });

  const json500: FetchLike = async () =>
    jsonResponse(500, { message: "Internal error detail" });
  const res500 = await approveClientContractAndReload("tok-1", "Rina", json500);
  assert.deepEqual(res500, { kind: "error", message: "Gagal, coba lagi." });
});
