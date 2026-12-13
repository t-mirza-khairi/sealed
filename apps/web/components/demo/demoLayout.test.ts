import { test } from "node:test";
import assert from "node:assert/strict";
import { hasMobileBottomTaskbar } from "./demoLayout.ts";

test("hasMobileBottomTaskbar matches dashboard and client shell routes only", () => {
  for (const path of [
    "/dashboard",
    "/projects",
    "/briefs",
    "/profile",
    "/p/abc/kontrak",
    "/p/abc/milestone/12",
    "/p/abc/tagihan",
    "/p/abc/paket-bukti",
  ]) {
    assert.equal(hasMobileBottomTaskbar(path), true, `expected true for ${path}`);
  }

  for (const path of [
    null,
    undefined,
    "/",
    "/login",
    "/register",
    "/onboarding",
    "/briefs/527",
    "/projects/2772",
    "/projects/2772/evidence",
    "/p/abc/evidence",
    "/freelancers/1",
  ]) {
    assert.equal(hasMobileBottomTaskbar(path), false, `expected false for ${String(path)}`);
  }
});
