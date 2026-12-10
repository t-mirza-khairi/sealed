import assert from "node:assert/strict";
import test from "node:test";
import {
  MISSING_ITEM_META,
  appendChecklistPrompt,
  buildBriefsBoardUrl,
  filterBriefsClientSide,
  formatMissingChecklistSummary,
  isImagePortfolioUrl,
  normalizeBriefApiToItem,
  validateBriefInput,
  validateOfferInput,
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

test("buildBriefsBoardUrl constructs query string from category and city filters", () => {
  assert.equal(buildBriefsBoardUrl({ category: "all", city: "   " }), "/api/briefs");
  assert.equal(
    buildBriefsBoardUrl({ category: "graphic_design", city: "" }),
    "/api/briefs?category=graphic_design",
  );
  assert.equal(
    buildBriefsBoardUrl({ category: "all", city: "  Malang " }),
    "/api/briefs?city=Malang",
  );
  assert.equal(
    buildBriefsBoardUrl({ category: "illustration", city: "Kota Batu" }),
    "/api/briefs?category=illustration&city=Kota+Batu",
  );
});

test("filterBriefsClientSide enforces open status when requested and filters category/city", () => {
  const sample = [
    normalizeBriefApiToItem({
      id: 1,
      category: "graphic_design",
      title: "Logo A",
      description: "Desc",
      budget: 1_000_000,
      deadline: "2026-12-20",
      city: "Malang",
      status: "open",
      missing_items: [],
      client_name: "Rina",
      offer_count: 2,
    }),
    normalizeBriefApiToItem({
      id: 2,
      category: "graphic_design",
      title: "Logo B",
      description: "Desc",
      budget: 1_000_000,
      deadline: "2026-12-20",
      city: "Malang",
      status: "closed",
      missing_items: [],
      client_name: "Rina",
      offer_count: 3,
      selected_offer_id: 9,
      project_id: 77,
    }),
    normalizeBriefApiToItem({
      id: 3,
      category: "illustration",
      title: "Ilustrasi C",
      description: "Desc",
      budget: 2_000_000,
      deadline: "2026-12-22",
      city: "Surabaya",
      status: "open",
      missing_items: [],
      client_name: "Budi",
      offer_count: 1,
    }),
  ];

  const openMalang = filterBriefsClientSide(sample, {
    category: "graphic_design",
    city: "mal",
    onlyOpen: true,
  });
  assert.deepEqual(
    openMalang.map((b) => b.id),
    [1],
  );
  assert.equal(sample[1].selectedOfferId, 9);
  assert.equal(sample[1].projectId, 77);
});

test("validateOfferInput validates offer fields and rejects unsafe portfolio URLs", () => {
  const bad = validateOfferInput({
    price: "0",
    duration_days: "0",
    revision_quota: "101",
    extra_revision_price: "-5",
    note: "   ",
    portfolio_url: "javascript:alert(1)",
  });
  assert.equal(bad.ok, false);
  if (!bad.ok) {
    assert.ok(bad.fieldErrors.price);
    assert.ok(bad.fieldErrors.duration_days);
    assert.ok(bad.fieldErrors.revision_quota);
    assert.ok(bad.fieldErrors.extra_revision_price);
    assert.ok(bad.fieldErrors.note);
    assert.ok(bad.fieldErrors.portfolio_url);
  }

  const good = validateOfferInput({
    price: "1350000",
    duration_days: "6",
    revision_quota: "3",
    extra_revision_price: "75000",
    note: "  Siap membuat 3 konsep logo awal.  ",
    portfolio_url: "  https://portofolio.contoh.id/karya.png ",
  });
  assert.equal(good.ok, true);
  if (good.ok) {
    assert.deepEqual(good.payload, {
      price: 1_350_000,
      duration_days: 6,
      revision_quota: 3,
      extra_revision_price: 75_000,
      note: "Siap membuat 3 konsep logo awal.",
      portfolio_url: "https://portofolio.contoh.id/karya.png",
    });
  }

  assert.equal(isImagePortfolioUrl("https://contoh.id/a.png?v=1"), true);
  assert.equal(isImagePortfolioUrl("/fixtures/logo.jpg"), true);
  assert.equal(isImagePortfolioUrl("https://behance.net/karya"), false);
});
