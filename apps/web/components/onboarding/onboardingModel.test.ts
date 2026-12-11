import { test } from "node:test";
import assert from "node:assert/strict";
import { destinationAfterRoleChoice } from "./onboardingModel.ts";

test("destinationAfterRoleChoice sends a chosen or already-set Peran to the dashboard", () => {
  assert.equal(destinationAfterRoleChoice(200), "/dashboard");
  assert.equal(destinationAfterRoleChoice(409), "/dashboard");
});

test("destinationAfterRoleChoice sends a missing session to login", () => {
  assert.equal(destinationAfterRoleChoice(401), "/login");
});

test("destinationAfterRoleChoice keeps the user on onboarding for other failures", () => {
  assert.equal(destinationAfterRoleChoice(400), null);
  assert.equal(destinationAfterRoleChoice(500), null);
});
