import assert from "node:assert/strict";
import test from "node:test";
import {
  MISSING_ITEM_META,
  appendChecklistPrompt,
  briefAuthorLine,
  briefBackLink,
  briefDeadlineChip,
  buildBriefsBoardUrl,
  buildBriefsRoutePath,
  checkReferenceImageFile,
  parseBriefPage,
  briefPageNumbers,
  formatBudgetPreview,
  formatDeadlineDistance,
  formatMissingChecklistSummary,
  isImagePortfolioUrl,
  loadBriefsBoard,
  normalizeBriefApiToItem,
  validateBriefInput,
  validateOfferInput,
} from "./briefModel.ts";

test("validateBriefInput rejects invalid fields and normalizes valid brief", () => {
  const today = new Date(2026, 11, 11);
  const invalid = validateBriefInput({
    category: "  ",
    title: "   ",
    description: "",
    budget: "0",
    deadline: "20-12-2026",
    city: "",
  }, today);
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
  }, today);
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
  }, today);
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

test("buildBriefsBoardUrl constructs query string from filters and page, omitting page 1", () => {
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
  assert.equal(
    buildBriefsBoardUrl({ category: "all", city: "", page: 1 }),
    "/api/briefs",
  );
  assert.equal(
    buildBriefsBoardUrl({ category: "illustration", city: "Batu", page: 3 }),
    "/api/briefs?category=illustration&city=Batu&page=3",
  );
});

test("parseBriefPage reads the paginated board response and rejects other shapes", () => {
  const page = parseBriefPage({
    items: [
      {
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
      },
    ],
    total: 13,
    page: 2,
    per_page: 12,
  });
  assert.ok(page);
  assert.equal(page.total, 13);
  assert.equal(page.page, 2);
  assert.equal(page.pageCount, 2);
  assert.deepEqual(
    page.briefs.map((b) => [b.id, b.selectedOfferId, b.projectId]),
    [[2, 9, 77]],
  );

  assert.equal(parseBriefPage([]), null);
  assert.equal(parseBriefPage({ message: "Gagal" }), null);
  assert.equal(parseBriefPage(null), null);
});

test("briefPageNumbers shows every page up to 7 and collapses the rest around the current page", () => {
  assert.deepEqual(briefPageNumbers(1, 1), [1]);
  assert.deepEqual(briefPageNumbers(3, 7), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(briefPageNumbers(5, 10), [1, "gap", 4, 5, 6, "gap", 10]);
  assert.deepEqual(briefPageNumbers(1, 10), [1, 2, "gap", 10]);
  assert.deepEqual(briefPageNumbers(10, 10), [1, "gap", 9, 10]);
  assert.deepEqual(briefPageNumbers(3, 10), [1, 2, 3, 4, "gap", 10]);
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

test("formatDeadlineDistance counts whole days from the given today", () => {
  const today = new Date(2026, 11, 11, 21, 30);
  assert.equal(formatDeadlineDistance("2026-12-23", today), "12 hari dari sekarang");
  assert.equal(formatDeadlineDistance("2026-12-12", today), "Besok");
  assert.equal(formatDeadlineDistance("2026-12-11", today), "Hari ini");
  assert.equal(formatDeadlineDistance("2026-12-10", today), "Tanggal sudah lewat");
  assert.equal(formatDeadlineDistance("2027-01-01", today), "21 hari dari sekarang");
  assert.equal(formatDeadlineDistance("", today), null);
  assert.equal(formatDeadlineDistance("2026-02-30", today), null);
});

test("formatBudgetPreview shows the typed budget as Rupiah only when it is a positive whole number", () => {
  assert.equal(formatBudgetPreview("1500000"), "Rp\u00a01.500.000");
  assert.equal(formatBudgetPreview("750"), "Rp\u00a0750");
  assert.equal(formatBudgetPreview(""), null);
  assert.equal(formatBudgetPreview("0"), null);
  assert.equal(formatBudgetPreview("-5000"), null);
  assert.equal(formatBudgetPreview("1500.5"), null);
});

test("validateBriefInput rejects a Tenggat before today but accepts today", () => {
  const today = new Date(2026, 11, 11, 23, 0);
  const base = { category: "graphic_design", title: "Logo", description: "Butuh logo", budget: "1500000", city: "Malang" };
  const past = validateBriefInput({ ...base, deadline: "2026-12-10" }, today);
  assert.equal(past.ok, false);
  if (!past.ok) assert.equal(past.fieldErrors.deadline, "Tenggat tidak boleh sebelum hari ini.");
  assert.equal(validateBriefInput({ ...base, deadline: "2026-12-11" }, today).ok, true);
});

test("normalizeBriefApiToItem carries the reference thumbnail, or null without images", () => {
  const base = {
    id: 7,
    category: "graphic_design" as const,
    title: "Logo",
    description: "x",
    budget: 1,
    deadline: "2026-12-20",
    city: "Malang",
    status: "open" as const,
    missing_items: [],
    client_name: "Rina",
  };
  assert.equal(normalizeBriefApiToItem(base).thumbnailUrl, null);
  assert.equal(
    normalizeBriefApiToItem({ ...base, thumbnail_url: "https://s3/thumb.jpg" }).thumbnailUrl,
    "https://s3/thumb.jpg",
  );
  assert.equal(
    normalizeBriefApiToItem({
      ...base,
      images: [{ id: 1, url: "https://s3/a.png", thumbnail_url: "https://s3/a-thumb.jpg" }],
    }).thumbnailUrl,
    "https://s3/a-thumb.jpg",
  );
});

test("checkReferenceImageFile accepts PNG/JPG up to 20 MB and at most 3 images", () => {
  assert.equal(checkReferenceImageFile({ name: "logo-lama.PNG", size: 10 }, 0), null);
  assert.equal(checkReferenceImageFile({ name: "foto.jpeg", size: 10 }, 2), null);
  assert.match(checkReferenceImageFile({ name: "foto.jpg", size: 10 }, 3) ?? "", /paling banyak 3/);
  assert.match(checkReferenceImageFile({ name: "moodboard.pdf", size: 10 }, 0) ?? "", /PNG atau JPG/);
  assert.match(checkReferenceImageFile({ name: "kosong.png", size: 0 }, 0) ?? "", /kosong/);
  assert.match(
    checkReferenceImageFile({ name: "besar.png", size: 20 * 1024 * 1024 + 1 }, 0) ?? "",
    /20 MB/,
  );
});

test("briefDeadlineChip shows remaining time and flags close or past deadlines", () => {
  const today = new Date(2026, 11, 12);
  assert.deepEqual(briefDeadlineChip("2026-12-26", today), { label: "2 minggu lagi", tone: "normal" });
  assert.deepEqual(briefDeadlineChip("2026-12-20", today), { label: "8 hari lagi", tone: "normal" });
  assert.deepEqual(briefDeadlineChip("2026-12-15", today), { label: "3 hari lagi", tone: "soon" });
  assert.deepEqual(briefDeadlineChip("2026-12-13", today), { label: "Besok", tone: "soon" });
  assert.deepEqual(briefDeadlineChip("2026-12-12", today), { label: "Hari ini", tone: "soon" });
  assert.deepEqual(briefDeadlineChip("2026-12-01", today), { label: "Tenggat lewat", tone: "past" });
  assert.equal(briefDeadlineChip("bukan-tanggal", today), null);
});

test("normalizeBriefApiToItem keeps the raw deadline for the card chip", () => {
  const item = normalizeBriefApiToItem({
    id: 1, title: "Logo", category: "graphic_design", city: "Malang", budget: 1, deadline: "2026-12-26",
    status: "open", client_name: "Rina",
  } as Parameters<typeof normalizeBriefApiToItem>[0]);
  assert.equal(item.deadline, "2026-12-26");
});

const fakeFetch =
  (status: number, body: unknown, calls: string[] = []) =>
  async (input: string | URL | Request) => {
    calls.push(String(input));
    return new Response(JSON.stringify(body), { status });
  };

test("loadBriefsBoard fetches the filtered page and returns the dashboard path", async () => {
  const calls: string[] = [];
  const result = await loadBriefsBoard(
    { category: "illustration", city: " Malang ", page: 2 },
    fakeFetch(200, { items: [], total: 25, page: 2, per_page: 12 }, calls),
  );
  assert.deepEqual(calls, ["/api/briefs?category=illustration&city=Malang&page=2"]);
  assert.deepEqual(result, {
    kind: "ok",
    page: { briefs: [], total: 25, page: 2, pageCount: 3 },
    dashboardPath: "/briefs?category=illustration&city=Malang&page=2",
  });
});

test("loadBriefsBoard drops the page param from the dashboard path on page 1", async () => {
  const result = await loadBriefsBoard(
    { category: "all", city: "" },
    fakeFetch(200, { items: [], total: 0, page: 1, per_page: 12 }),
  );
  assert.equal(result.kind === "ok" && result.dashboardPath, "/briefs");
});

test("buildBriefsRoutePath omits default category, empty city, and page 1", () => {
  assert.equal(buildBriefsRoutePath({ category: "all", city: "  ", page: 1 }), "/briefs");
  assert.equal(buildBriefsRoutePath({ category: "logo", city: "Malang", page: 3 }), "/briefs?category=logo&city=Malang&page=3");
});

test("loadBriefsBoard reports 401 as unauthenticated", async () => {
  const result = await loadBriefsBoard({ category: "all", city: "" }, fakeFetch(401, {}));
  assert.deepEqual(result, { kind: "unauthenticated" });
});

test("loadBriefsBoard surfaces the API error message or a fallback", async () => {
  assert.deepEqual(
    await loadBriefsBoard({ category: "all", city: "" }, fakeFetch(500, { message: "Server sibuk." })),
    { kind: "error", message: "Server sibuk." },
  );
  assert.deepEqual(
    await loadBriefsBoard({ category: "all", city: "" }, fakeFetch(200, { items: "x" })),
    { kind: "error", message: "Gagal memuat Papan Brief." },
  );
});

test("loadBriefsBoard reports a network failure", async () => {
  const result = await loadBriefsBoard({ category: "all", city: "" }, async () => {
    throw new TypeError("fetch failed");
  });
  assert.deepEqual(result, { kind: "error", message: "Gagal terhubung ke server API." });
});

test("briefAuthorLine addresses the owner directly and names the Klien for others", () => {
  assert.equal(briefAuthorLine(true, "Rina", "2026-12-12T03:00:00.123456Z"), "Kamu posting · 12 Des 2026");
  assert.equal(briefAuthorLine(false, "Rina", "2026-12-12T03:00:00Z"), "Diposting oleh Rina · 12 Des 2026");
  assert.equal(briefAuthorLine(false, "Rina", "bukan-tanggal"), "Diposting oleh Rina");
});

test("briefBackLink names the dashboard tab each role actually sees", () => {
  assert.deepEqual(briefBackLink("client"), { label: "Brief Saya", href: "/briefs" });
  assert.deepEqual(briefBackLink("freelancer"), { label: "Papan Brief", href: "/briefs" });
});
