import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_MILESTONE_FILE_BYTES,
  buildContractFormState,
  buildContractPayload,
  buildFullClientUrl,
  isContractFormDirty,
  milestoneUploadAccept,
  resolveContractViewMode,
  validateContractDraft,
  validateMilestoneUploadFile,
  type ContractFormState,
} from "./contractModel.ts";
import type { ContractView } from "../dashboard/types.ts";

function makeValidContract(overrides: Partial<ContractView> = {}): ContractView {
  return {
    status: "draft",
    price: 1_500_000,
    scope: {
      deliverable: "Logo utama",
      initial_concepts: "3 konsep awal",
      format: "SVG, PNG",
      revision_quota: "2 Putaran",
      milestones_payment: "Konsep 50%, Final 50%",
      deadline: "7 hari kerja",
      exclusions: "Cetak fisik",
      usage_rights: "Komersial penuh setelah lunas",
    },
    milestones: [
      { title: "Konsep", percent: 40 },
      { title: "Final", percent: 60 },
    ],
    revision_quota: 2,
    extra_revision_price: 50_000,
    approved_name: null,
    approved_at: null,
    ...overrides,
  };
}

test("validateContractDraft accepts valid draft and returns clean 5-field payload", () => {
  const form = buildContractFormState(makeValidContract());
  form.milestones[0].title = "  Konsep Awal  ";

  const result = validateContractDraft(form);
  assert.equal(result.ok, true);
  if (!result.ok) return;

  assert.deepEqual(Object.keys(result.payload).sort(), [
    "extra_revision_price",
    "milestones",
    "price",
    "revision_quota",
    "scope",
  ]);
  assert.equal(result.payload.milestones[0].title, "Konsep Awal");
  assert.deepEqual(result.payload, buildContractPayload(form));
});

test("validateContractDraft enforces price, scope length, milestone rules, revision quota, and extra price", () => {
  const base = buildContractFormState(makeValidContract());

  const badPrice: ContractFormState = { ...base, price: 0 };
  const priceRes = validateContractDraft(badPrice);
  assert.equal(priceRes.ok, false);
  if (!priceRes.ok) assert.ok(priceRes.fieldErrors.price);

  const longScope: ContractFormState = {
    ...base,
    scope: { ...base.scope, deliverable: "a".repeat(2001) },
  };
  const scopeRes = validateContractDraft(longScope);
  assert.equal(scopeRes.ok, false);
  if (!scopeRes.ok) assert.ok(scopeRes.fieldErrors.scope?.deliverable);

  const emptyMs: ContractFormState = { ...base, milestones: [] };
  assert.equal(validateContractDraft(emptyMs).ok, false);

  const elevenMs: ContractFormState = {
    ...base,
    milestones: Array.from({ length: 11 }, (_, idx) => ({
      title: `Tahap ${idx + 1}`,
      percent: idx < 10 ? 9 : 10,
    })),
  };
  assert.equal(validateContractDraft(elevenMs).ok, false);

  const badSum: ContractFormState = {
    ...base,
    milestones: [
      { title: "Konsep", percent: 40 },
      { title: "Final", percent: 50 },
    ],
  };
  const sumRes = validateContractDraft(badSum);
  assert.equal(sumRes.ok, false);
  if (!sumRes.ok) assert.ok(sumRes.fieldErrors.milestonesTotal);

  const zeroPercent: ContractFormState = {
    ...base,
    milestones: [
      { title: "Konsep", percent: 0 },
      { title: "Final", percent: 100 },
    ],
  };
  const pctRes = validateContractDraft(zeroPercent);
  assert.equal(pctRes.ok, false);
  if (!pctRes.ok) assert.ok(pctRes.fieldErrors.milestoneItems?.[0]);

  const badQuota: ContractFormState = { ...base, revision_quota: 101 };
  const quotaRes = validateContractDraft(badQuota);
  assert.equal(quotaRes.ok, false);
  if (!quotaRes.ok) assert.ok(quotaRes.fieldErrors.revision_quota);

  const badExtra: ContractFormState = { ...base, extra_revision_price: 0 };
  const extraRes = validateContractDraft(badExtra);
  assert.equal(extraRes.ok, false);
  if (!extraRes.ok) assert.ok(extraRes.fieldErrors.extra_revision_price);
});

test("validateContractDraft accepts boundary values and rejects empty or >200 char milestone titles", () => {
  const base = buildContractFormState(makeValidContract());
  const boundary: ContractFormState = {
    price: 1,
    revision_quota: 0,
    extra_revision_price: 1,
    scope: {
      deliverable: "a".repeat(2000),
      initial_concepts: "",
      format: "",
      revision_quota: "",
      milestones_payment: "",
      deadline: "",
      exclusions: "",
      usage_rights: "",
    },
    milestones: [{ title: "Penuh", percent: 100 }],
  };
  assert.equal(validateContractDraft(boundary).ok, true);

  const maxQuota: ContractFormState = {
    ...boundary,
    revision_quota: 100,
    milestones: Array.from({ length: 10 }, (_, idx) => ({
      title: `M${idx + 1}`,
      percent: 10,
    })),
  };
  assert.equal(validateContractDraft(maxQuota).ok, true);

  const emptyTitle: ContractFormState = {
    ...base,
    milestones: [{ title: "   ", percent: 100 }],
  };
  assert.equal(validateContractDraft(emptyTitle).ok, false);

  const longTitle: ContractFormState = {
    ...base,
    milestones: [{ title: "x".repeat(201), percent: 100 }],
  };
  assert.equal(validateContractDraft(longTitle).ok, false);
});

test("buildFullClientUrl, resolveContractViewMode, and isContractFormDirty match contract flow", () => {
  assert.equal(
    buildFullClientUrl("https://sealed.my.id", "/p/abc-123"),
    "https://sealed.my.id/p/abc-123",
  );
  assert.equal(
    buildFullClientUrl("https://sealed.my.id/", "p/abc-123"),
    "https://sealed.my.id/p/abc-123",
  );
  assert.equal(buildFullClientUrl("", "/p/abc-123"), "/p/abc-123");

  assert.deepEqual(resolveContractViewMode("draft"), {
    isEditable: true,
    canSend: true,
    canWithdraw: false,
    isLocked: false,
  });
  assert.deepEqual(resolveContractViewMode("sent"), {
    isEditable: false,
    canSend: false,
    canWithdraw: true,
    isLocked: false,
  });
  assert.deepEqual(resolveContractViewMode("approved"), {
    isEditable: false,
    canSend: false,
    canWithdraw: false,
    isLocked: true,
  });

  const contract = makeValidContract();
  const form = buildContractFormState(contract);
  assert.equal(isContractFormDirty(form, contract), false);
  form.price = 2_000_000;
  assert.equal(isContractFormDirty(form, contract), true);
});

test("validateMilestoneUploadFile and milestoneUploadAccept enforce milestone type and 20 MB rules", () => {
  assert.equal(milestoneUploadAccept(false).includes(".png"), true);
  assert.equal(milestoneUploadAccept(false).includes(".svg"), false);
  assert.equal(milestoneUploadAccept(true).includes(".svg"), true);
  assert.equal(milestoneUploadAccept(true).includes(".pdf"), true);
  assert.equal(milestoneUploadAccept(true).includes(".zip"), true);

  assert.equal(validateMilestoneUploadFile({ name: "konsep.PNG", size: 1024 }, false), null);
  assert.equal(validateMilestoneUploadFile({ name: "foto.jpeg", size: 1024 }, false), null);
  assert.equal(
    validateMilestoneUploadFile({ name: "logo.svg", size: 1024 }, false),
    "Lampiran SVG, PDF, atau ZIP hanya untuk Milestone final.",
  );
  assert.equal(validateMilestoneUploadFile({ name: "logo.svg", size: 1024 }, true), null);
  assert.equal(validateMilestoneUploadFile({ name: "panduan.pdf", size: 1024 }, true), null);
  assert.equal(validateMilestoneUploadFile({ name: "aset.zip", size: 1024 }, true), null);
  assert.equal(validateMilestoneUploadFile({ name: "kosong.png", size: 0 }, true), "File kosong.");
  assert.equal(
    validateMilestoneUploadFile({ name: "besar.png", size: MAX_MILESTONE_FILE_BYTES + 1 }, true),
    "Ukuran file paling besar 20 MB.",
  );
  assert.ok(validateMilestoneUploadFile({ name: "skrip.exe", size: 100 }, false));
  assert.ok(validateMilestoneUploadFile({ name: "skrip.exe", size: 100 }, true));
});
