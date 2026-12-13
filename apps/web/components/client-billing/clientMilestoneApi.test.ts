import { test } from "node:test";
import assert from "node:assert/strict";
import { postClientAction } from "./clientMilestoneApi.ts";
import type { FetchLike } from "./clientContractApi.ts";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

test("postClientAction posts JSON to the token route and returns the success body", async () => {
  const calls: Array<[string, RequestInit | undefined]> = [];
  const fetchFn: FetchLike = async (url, init) => {
    calls.push([String(url), init]);
    return json(200, { id: 1 });
  };
  const result = await postClientAction("t/k", "/milestones/5/approve", {}, fetchFn);
  assert.deepEqual(result, { kind: "ok", data: { id: 1 } });
  assert.equal(calls[0][0], "/api/p/t%2Fk/milestones/5/approve");
  assert.equal(calls[0][1]?.method, "POST");
  assert.equal(calls[0][1]?.body, "{}");
});

test("postClientAction reloads the project on 409", async () => {
  const fetchFn: FetchLike = async (url) =>
    String(url).endsWith("/approve")
      ? json(409, { message: "Milestone belum dikirim." })
      : json(200, { id: 9 });
  const result = await postClientAction("tok", "/milestones/5/approve", {}, fetchFn);
  assert.equal(result.kind, "error");
  if (result.kind !== "error") return;
  assert.equal(result.message, "Milestone belum dikirim.");
  assert.deepEqual(result.project, { id: 9 });
});

test("postClientAction falls back to generic text on 500 or network failure", async () => {
  const r500 = await postClientAction("tok", "/x", {}, async () => json(500, { message: "panic" }));
  assert.deepEqual(r500, { kind: "error", message: "Gagal, coba lagi." });
  const rNet = await postClientAction("tok", "/x", {}, async () => {
    throw new Error("offline");
  });
  assert.deepEqual(rNet, { kind: "error", message: "Gagal, coba lagi." });
});
