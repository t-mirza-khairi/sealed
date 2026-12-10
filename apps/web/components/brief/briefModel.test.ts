import assert from "node:assert/strict";
import test from "node:test";
import {
  MISSING_ITEM_META,
  appendChecklistPrompt,
  formatMissingChecklistSummary,
  normalizeBriefApiToItem,
  validateBriefInput,
} from "./briefModel.ts";

test("validateBriefInput rejects invalid fields and normalizes valid brief", () => {
  const invalid = validateBriefInput({
    category: "video",
    title: "   ",
    description: "",
    budget: "0",
    deadline: "20-12-2026",
    city: "",
  });
  assert.equal(invalid.ok, false);
  if (!invalid.ok) {
    assert.ok(invalid.fieldErrors.category);
    assert.ok(invalid.fieldErrors.title);
    assert.ok(invalid.fieldErrors.description);
    assert.ok(invalid.fieldErrors.budget);
    assert.ok(invalid.fieldErrors.deadline);
    assert.ok(invalid.fieldErrors.city);
  }

  const decimalBudget = validateBriefInput({
    category: "graphic_design",
    title: "Logo",
    description: "Butuh logo",
    budget: "1500000.5",
    deadline: "2026-12-20",
    city: "Malang",
  });
  assert.equal(decimalBudget.ok, false);
  if (!decimalBudget.ok) {
    assert.ok(decimalBudget.fieldErrors.budget);
  }

  const valid = validateBriefInput({
    category: "graphic_design",
    title: "  Logo untuk kedai Kopi Senja  ",
    description: "  Butuh logo baru di Malang.  ",
    budget: "1500000",
    deadline: "2026-12-20",
    city: "  Malang ",
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.deepEqual(valid.payload, {
      category: "graphic_design",
      title: "Logo untuk kedai Kopi Senja",
      description: "Butuh logo baru di Malang.",
      budget: 1_500_000,
      deadline: "2026-12-20",
      city: "Malang",
    });
  }
});

test("formatMissingChecklistSummary formats 4 fixture missing items in Indonesian", () => {
  const summary = formatMissingChecklistSummary([
    "format_and_size",
    "revision_quota",
    "exclusions",
    "usage_rights",
  ]);
  assert.equal(
    summary,
    "Belum disebut: Format file & ukuran, Kuota Putaran, Yang tidak termasuk, Hak pakai",
  );
  assert.equal(Object.keys(MISSING_ITEM_META).length, 8);
});

test("appendChecklistPrompt appends snippet without discarding existing description", () => {
  const first = appendChecklistPrompt(
    "Butuh logo baru untuk kedai kopi.",
    "format_and_size",
  );
  assert.ok(first.startsWith("Butuh logo baru untuk kedai kopi."));
  assert.ok(first.includes(MISSING_ITEM_META.format_and_size.snippetPrefix));

  // Tidak menggandakan prefix jika sudah ditambahkan sebelumnya
  const second = appendChecklistPrompt(first, "format_and_size");
  assert.equal(second, first);
});

test("normalizeBriefApiToItem maps API BriefListItem/BriefView to DashboardBriefItem", () => {
  const item = normalizeBriefApiToItem({
    id: 42,
    category: "graphic_design",
    title: "Logo Kopi Senja",
    description: "Deskripsi singkat",
    budget: 1_500_000,
    deadline: "2026-12-20",
    city: "Malang",
    status: "open",
    missing_items: ["format_and_size"],
    client_name: "Rina Kopi Senja",
  });
  assert.equal(item.id, 42);
  assert.equal(item.title, "Logo Kopi Senja");
  assert.equal(item.clientName, "Rina Kopi Senja");
  assert.equal(item.offerCount, 0);
  assert.equal(item.status, "open");
  assert.ok(item.deadlineLabel.includes("2026") || item.deadlineLabel.includes("Des"));
});
