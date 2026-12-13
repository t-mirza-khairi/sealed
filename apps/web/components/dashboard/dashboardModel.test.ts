import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CONTRACT_STATUS_META,
  DASHBOARD_COPY,
  STATUS_FILTER_OPTIONS,
  classifyRevisionQuota,
  createProject,
  deriveActionQueue,
  deriveOverviewBillingSummary,
  deriveProjectCardView,
  filterDashboardProjects,
  formatPercentId,
  formatRupiah,
  getInitials,
  normalizeProjectToItem,
  pickFeaturedAiSuggestion,
  buildProjectsRouteHref,
  dashboardRouteHref,
  parseProjectFilterParams,
  resolveActionQueueTarget,
  resolveDashboardTabFromPathname,
  resolveLegacyDashboardRedirect,
  summarizeDashboard,
  validateCreateProjectInput,
  type FetchLike,
} from "./dashboardModel.ts";
import type { ProjectApiResponse } from "./types.ts";

function makeApiProject(
  overrides: Partial<ProjectApiResponse> = {},
): ProjectApiResponse {
  return {
    id: 42,
    name: "Logo Kopi Senja",
    category: "graphic_design",
    client_name: "Rina · Kopi Senja",
    client_whatsapp: "081234567890",
    client_link: "/p/demo-kopi-senja-9f2a",
    contract: {
      status: "approved",
      price: 1500000,
      scope: {
        deliverable: "Logo utama",
        initial_concepts: "3 konsep",
        format: "SVG, PNG",
        revision_quota: "2 Putaran",
        milestones_payment: "40% / 60%",
        deadline: "7 hari kerja",
        exclusions: "Stiker",
        usage_rights: "Komersial setelah lunas",
      },
      milestones: [
        { title: "Konsep", percent: 40 },
        { title: "Final", percent: 60 },
      ],
      revision_quota: 2,
      extra_revision_price: 50000,
      approved_name: "Rina",
      approved_at: "2026-12-08T09:15:00Z",
    },
    milestones: [
      {
        id: 101,
        title: "Konsep",
        percent: 40,
        status: "approved",
        files: [],
        selected_file_id: null,
        invoices: [{ id: 1, amount: 600000, status: "paid" }],
      },
      {
        id: 102,
        title: "Final",
        percent: 60,
        status: "in_progress",
        files: [],
        selected_file_id: null,
        invoices: [{ id: 2, amount: 900000, status: "unpaid" }],
      },
    ],
    revisions_used: 1,
    ...overrides,
  };
}

test("summarizeDashboard returns safe zeroes when projects list is empty", () => {
  const m = summarizeDashboard([]);
  assert.equal(m.projectCount, 0);
  assert.equal(m.totalContractValue, 0);
  assert.equal(m.paidTotal, 0);
  assert.equal(m.unpaidTotal, 0);
  assert.equal(m.paidPercent, 0);
  assert.equal(m.unlockedCount, 0);
  assert.equal(m.revisionPercent, 0);
  assert.equal(formatPercentId(m.paidPercent), "0%");
});

test("summarizeDashboard computes billing percentage, status breakdown, and Putaran accurately", () => {
  const active = normalizeProjectToItem(makeApiProject());
  const draft = normalizeProjectToItem(
    makeApiProject({
      id: 44,
      name: "Edit Foto Batik Sekar",
      category: "product_photo_editing",
      contract: {
        ...makeApiProject().contract,
        status: "draft",
        price: 850000,
        revision_quota: 2,
      },
      milestones: undefined,
      revisions_used: 0,
    }),
  );
  const done = normalizeProjectToItem(
    makeApiProject({
      id: 41,
      name: "Kemasan Teh Lembang",
      contract: {
        ...makeApiProject().contract,
        status: "approved",
        price: 1800000,
        revision_quota: 3,
      },
      milestones: [
        {
          id: 201,
          title: "Konsep",
          percent: 50,
          status: "approved",
          files: [],
          selected_file_id: 1,
          invoices: [{ id: 10, amount: 900000, status: "paid" }],
        },
        {
          id: 202,
          title: "Final",
          percent: 50,
          status: "approved",
          files: [],
          selected_file_id: null,
          invoices: [{ id: 11, amount: 900000, status: "paid" }],
        },
      ],
      revisions_used: 2,
    }),
  );

  const summary = summarizeDashboard([active, draft, done]);
  assert.equal(summary.projectCount, 3);
  assert.equal(summary.totalContractValue, 4150000);
  assert.equal(summary.paidTotal, 2400000);
  assert.equal(summary.unpaidTotal, 900000);
  assert.equal(summary.paidPercent, 72.7);
  assert.equal(formatPercentId(summary.paidPercent), "72,7%");
  assert.equal(summary.paidInvoicesCount, 3);
  assert.equal(summary.unlockedCount, 1);
  assert.equal(summary.draftCount, 1);
  assert.equal(summary.sentCount, 0);
  assert.equal(summary.inProgressCount, 1);
  assert.equal(summary.usedRevisions, 3);
  assert.equal(summary.totalRevisionQuota, 7);
});

test("normalizeProjectToItem handles POST /api/projects payload without milestones array", () => {
  const createdResponse: ProjectApiResponse = {
    id: 99,
    name: "Ilustrasi Maskot",
    category: "illustration",
    client_name: "Budi · Bakmi Jaya",
    client_whatsapp: null,
    client_link: "/p/abc123token",
    contract: {
      ...makeApiProject().contract,
      status: "draft",
      price: 2200000,
    },
  };

  const item = normalizeProjectToItem(createdResponse);
  assert.equal(item.totalMilestones, 2);
  assert.equal(item.completedMilestones, 0);
  assert.equal(item.activeMilestoneLabel, "Draft Kontrak");
  assert.equal(item.needsFreelancerAction, true);
  assert.equal(item.needsClientAction, false);
  assert.equal(item.isUnlocked, false);
});

test("validateCreateProjectInput accepts valid MVP inputs and rejects invalid fields", () => {
  const ok = validateCreateProjectInput({
    name: " Logo Kopi Senja ",
    category: "graphic_design",
    client_name: " Rina ",
    client_whatsapp: " 081234567890 ",
    price: 1500000,
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.payload.name, "Logo Kopi Senja");
    assert.equal(ok.payload.client_name, "Rina");
    assert.equal(ok.payload.client_whatsapp, "081234567890");
    assert.equal(ok.payload.price, 1500000);
  }

  const badCategory = validateCreateProjectInput({
    name: "Redesign Web",
    category: "",
    client_name: "Klien",
    client_whatsapp: "",
    price: 500000,
  });
  assert.equal(badCategory.ok, false);
  if (!badCategory.ok) {
    assert.ok(badCategory.fieldErrors.category);
  }

  const badPriceAndWa = validateCreateProjectInput({
    name: "",
    category: "illustration",
    client_name: "Budi",
    client_whatsapp: "0".repeat(31),
    price: 0,
  });
  assert.equal(badPriceAndWa.ok, false);
  if (!badPriceAndWa.ok) {
    assert.ok(badPriceAndWa.fieldErrors.name);
    assert.ok(badPriceAndWa.fieldErrors.client_whatsapp);
    assert.ok(badPriceAndWa.fieldErrors.price);
  }

  const decimalPrice = validateCreateProjectInput({
    name: "Logo",
    category: "graphic_design",
    client_name: "Sari",
    client_whatsapp: "",
    price: 150000.5,
  });
  assert.equal(decimalPrice.ok, false);
  if (!decimalPrice.ok) {
    assert.ok(decimalPrice.fieldErrors.price);
  }
});

test("createProject sends POST /api/projects and handles 201, 401, 403, 422, and network fallback", async () => {
  const payload = {
    name: "Logo Kopi Senja",
    category: "graphic_design" as const,
    client_name: "Kopi Senja",
    client_whatsapp: null,
    price: 1_000_000,
  };

  let capturedMethod = "";
  let capturedUrl = "";
  let capturedBody = "";
  const createdProject = makeApiProject({
    id: 88,
    contract: { ...makeApiProject().contract, status: "draft" },
  });

  const okFetch: FetchLike = async (input, init) => {
    capturedUrl = String(input);
    capturedMethod = init?.method ?? "GET";
    capturedBody = typeof init?.body === "string" ? init.body : "";
    return new Response(JSON.stringify(createdProject), {
      status: 201,
      headers: { "content-type": "application/json" },
    });
  };
  const okRes = await createProject(payload, okFetch);
  assert.equal(capturedMethod, "POST");
  assert.equal(capturedUrl, "/api/projects");
  assert.deepEqual(JSON.parse(capturedBody), payload);
  assert.equal(okRes.kind, "ok");
  if (okRes.kind === "ok") {
    assert.equal(okRes.project.id, 88);
  }

  const forbiddenRes = await createProject(
    payload,
    async () =>
      new Response(JSON.stringify({ message: "Hanya Freelancer yang bisa membuat proyek." }), {
        status: 403,
        headers: { "content-type": "application/json" },
      }),
  );
  assert.deepEqual(forbiddenRes, {
    kind: "error",
    status: 403,
    message: "Hanya Freelancer yang bisa membuat proyek.",
  });

  const validationRes = await createProject(
    payload,
    async () =>
      new Response(JSON.stringify({ message: "Harga minimal Rp1." }), {
        status: 422,
        headers: { "content-type": "application/json" },
      }),
  );
  assert.deepEqual(validationRes, {
    kind: "error",
    status: 422,
    message: "Harga minimal Rp1.",
  });

  const unauthRes = await createProject(
    payload,
    async () => new Response(JSON.stringify({ message: "Belum masuk." }), { status: 401 }),
  );
  assert.deepEqual(unauthRes, { kind: "unauthenticated" });

  const nonJsonRes = await createProject(
    payload,
    async () => new Response("bad gateway", { status: 502 }),
  );
  assert.deepEqual(nonJsonRes, {
    kind: "error",
    status: 502,
    message: "Gagal, coba lagi.",
  });

  const networkErrRes = await createProject(payload, async () => {
    throw new Error("ECONNREFUSED");
  });
  assert.deepEqual(networkErrRes, {
    kind: "error",
    status: 0,
    message: "Gagal, coba lagi.",
  });
});

test("deriveActionQueue scopes actions strictly to role and hides raw AI suggestions from client", () => {
  const projectWithAiAndUnpaid = normalizeProjectToItem(
    makeApiProject({
      ai_suggestion: {
        revision_round_number: 1,
        out_of_scope_count: 1,
        summary: 'Permintaan "sekalian desain stiker"',
        suggested_price: 150000,
      },
    }),
  );
  const sentProject = normalizeProjectToItem(
    makeApiProject({
      id: 43,
      name: "Maskot Bakmi",
      contract: { ...makeApiProject().contract, status: "sent" },
      milestones: undefined,
    }),
  );
  // Total dari server, bukan jumlah Brief di halaman aktif
  const briefTotal = 13;

  const freelancerQueue = deriveActionQueue(
    [projectWithAiAndUnpaid, sentProject],
    briefTotal,
    "freelancer",
  );
  assert.equal(
    freelancerQueue.find((i) => i.kind === "open_briefs")?.description,
    "13 Brief siap menerima Penawaran",
  );
  assert.equal(
    freelancerQueue.some((i) => i.kind === "ai_suggestion"),
    true,
  );
  assert.equal(
    freelancerQueue.some((i) => i.projectId === 43),
    false,
  );

  const clientQueue = deriveActionQueue(
    [projectWithAiAndUnpaid, sentProject],
    briefTotal,
    "client",
  );
  assert.equal(
    clientQueue.find((i) => i.kind === "open_briefs")?.description,
    "13 Brief menunggu pilihan Penawaran",
  );
  assert.equal(
    clientQueue.some((i) => i.kind === "ai_suggestion"),
    false,
  );
  assert.equal(
    clientQueue.some((i) => i.kind === "client_approve_contract"),
    true,
  );
  assert.equal(
    clientQueue.some((i) => i.kind === "client_pay_invoice"),
    true,
  );
});

test("filterDashboardProjects handles status pills and search query across name and category", () => {
  const p1 = normalizeProjectToItem(makeApiProject());
  const p2 = normalizeProjectToItem(
    makeApiProject({
      id: 43,
      name: "Edit Foto Batik",
      category: "product_photo_editing",
      contract: { ...makeApiProject().contract, status: "sent" },
      milestones: undefined,
    }),
  );

  assert.equal(
    filterDashboardProjects([p1, p2], {
      filter: "action",
      query: "",
      role: "freelancer",
    }).length,
    1,
  );
  assert.equal(
    filterDashboardProjects([p1, p2], {
      filter: "all",
      query: "edit foto",
      role: "freelancer",
    })[0]?.id,
    43,
  );
  assert.deepEqual(
    filterDashboardProjects([p1, p2], {
      filter: "all",
      query: "foto produk",
      role: "freelancer",
      categories: [{ slug: "product_photo_editing", label: "Foto produk" }],
    }).map((p) => p.id),
    [43],
  );
});

test("DASHBOARD_COPY and labels strictly uphold non-escrow and GLOSSARY rules", () => {
  const serialized = JSON.stringify({ DASHBOARD_COPY, STATUS_FILTER_OPTIONS }).toLowerCase();
  for (const forbidden of [
    "escrow",
    "saldo",
    "dompet",
    "dana ditahan",
    "cairkan",
    "virtual account",
    "invoice",
  ]) {
    assert.equal(
      serialized.includes(forbidden),
      false,
      `Found forbidden word "${forbidden}" in dashboard copy`,
    );
  }
  assert.equal(getInitials("Raka Pratama"), "RP");
  assert.equal(getInitials("raka@studio.id"), "RA");
});

test("classifyRevisionQuota flags low and exhausted Putaran unless project is unlocked", () => {
  assert.deepEqual(classifyRevisionQuota(0, 0), {
    status: "none",
    remaining: 0,
    label: null,
  });
  assert.deepEqual(classifyRevisionQuota(0, 3), {
    status: "ok",
    remaining: 3,
    label: null,
  });
  assert.deepEqual(classifyRevisionQuota(2, 3), {
    status: "low",
    remaining: 1,
    label: "Putaran hampir habis (sisa 1)",
  });
  assert.deepEqual(classifyRevisionQuota(3, 3), {
    status: "exhausted",
    remaining: 0,
    label: "Putaran habis",
  });
  assert.deepEqual(classifyRevisionQuota(3, 3, true), {
    status: "ok",
    remaining: 0,
    label: null,
  });
});

test("CONTRACT_STATUS_META.sent uses pending-amber tokens with text label", () => {
  assert.equal(CONTRACT_STATUS_META.sent.label, "Menunggu Klien");
  assert.match(CONTRACT_STATUS_META.sent.toneClass, /pending-amber-bg/);
  assert.match(CONTRACT_STATUS_META.sent.toneClass, /pending-amber-text/);
  assert.match(CONTRACT_STATUS_META.sent.toneClass, /pending-amber-border/);
});

test("deriveProjectCardView sends Freelancer to /projects/{id} and allows copying the Klien link", () => {
  const item = normalizeProjectToItem(makeApiProject());
  const view = deriveProjectCardView(item, "freelancer");
  assert.equal(view.primaryHref, "/projects/42");
  assert.equal(view.primaryLabel, "Buka proyek");
  assert.equal(view.canCopyClientLink, true);
  assert.equal(view.counterpart, item.clientName);
  assert.equal(view.hint, item.actionHintFreelancer);
});

test("deriveProjectCardView always sends Klien to client_link and never allows copying", () => {
  const item = normalizeProjectToItem(makeApiProject());
  const view = deriveProjectCardView(item, "client");
  assert.equal(view.primaryHref, "/p/demo-kopi-senja-9f2a");
  assert.equal(view.primaryLabel, "Buka link proyek");
  assert.equal(view.canCopyClientLink, false);
  assert.equal(view.counterpart, `Oleh ${item.freelancerName}`);
  assert.equal(view.hint, item.actionHintClient);
});

test("deriveProjectCardView hides copy for Freelancer without client_link", () => {
  const item = { ...normalizeProjectToItem(makeApiProject()), clientLink: "" };
  assert.equal(deriveProjectCardView(item, "freelancer").canCopyClientLink, false);
});

test("deriveProjectCardView progress is 0 without Milestones and rounded otherwise", () => {
  const base = normalizeProjectToItem(makeApiProject());
  assert.equal(
    deriveProjectCardView({ ...base, totalMilestones: 0, completedMilestones: 0 }, "client").progress,
    0,
  );
  assert.equal(
    deriveProjectCardView({ ...base, totalMilestones: 3, completedMilestones: 1 }, "client").progress,
    33,
  );
});

test("deriveProjectCardView uses the ai hint tone only for Freelancer with an AI suggestion", () => {
  const base = normalizeProjectToItem(makeApiProject());
  const withAi = {
    ...base,
    aiSuggestion: { outOfScopeCount: 1 } as NonNullable<typeof base.aiSuggestion>,
    needsFreelancerAction: true,
    needsClientAction: true,
  };
  assert.equal(deriveProjectCardView(withAi, "freelancer").hintTone, "ai");
  assert.equal(deriveProjectCardView(withAi, "client").hintTone, "attention");
  assert.equal(
    deriveProjectCardView(
      { ...base, aiSuggestion: null, needsFreelancerAction: false },
      "freelancer",
    ).hintTone,
    "muted",
  );
});

test("deriveProjectCardView Putaran badge follows classifyRevisionQuota", () => {
  const base = normalizeProjectToItem(makeApiProject());
  const view = deriveProjectCardView(
    { ...base, revisionsUsed: 2, revisionQuota: 2, isUnlocked: false },
    "freelancer",
  );
  assert.equal(view.revisionLabel, "Putaran habis");
});

test("deriveProjectCardView shows the unpaid Tagihan badge only when something is unpaid", () => {
  const base = normalizeProjectToItem(makeApiProject());
  assert.equal(deriveProjectCardView({ ...base, unpaidAmount: 0 }, "client").unpaidLabel, null);
  assert.equal(
    deriveProjectCardView({ ...base, unpaidAmount: 900000 }, "client").unpaidLabel,
    `Tagihan belum lunas · ${formatRupiah(900000)}`,
  );
});

test("resolveActionQueueTarget resolves role-safe navigation and avoids dead client buttons", () => {
  assert.deepEqual(
    resolveActionQueueTarget(
      { key: "b", kind: "open_briefs", title: "Brief", description: "1 Brief" },
      "client",
    ),
    { kind: "link", href: "/briefs" },
  );
  assert.deepEqual(
    resolveActionQueueTarget(
      { key: "p", kind: "draft_contract", projectId: 42, title: "Logo", description: "Draft" },
      "freelancer",
    ),
    { kind: "link", href: "/projects/42" },
  );
  assert.deepEqual(
    resolveActionQueueTarget(
      {
        key: "c1",
        kind: "client_pay_invoice",
        projectId: 42,
        clientLink: "/p/token-1",
        title: "Logo",
        description: "Bayar",
      },
      "client",
    ),
    { kind: "link", href: "/p/token-1" },
  );
  assert.deepEqual(
    resolveActionQueueTarget(
      {
        key: "c2",
        kind: "client_pay_invoice",
        projectId: 42,
        clientLink: "",
        title: "Logo",
        description: "Bayar",
      },
      "client",
    ),
    { kind: "none" },
  );
});

test("pickFeaturedAiSuggestion selects first out-of-scope project only for Freelancer", () => {
  const pNoAi = normalizeProjectToItem(makeApiProject({ id: 1 }));
  const pAi = normalizeProjectToItem(
    makeApiProject({
      id: 2,
      ai_suggestion: {
        revision_round_number: 1,
        out_of_scope_count: 2,
        summary: "Tambah banner",
        suggested_price: 200000,
      },
    }),
  );

  assert.equal(pickFeaturedAiSuggestion([pNoAi, pAi], "freelancer")?.id, 2);
  assert.equal(pickFeaturedAiSuggestion([pNoAi, pAi], "client"), null);
  assert.equal(pickFeaturedAiSuggestion([pNoAi], "freelancer"), null);
});

test("deriveOverviewBillingSummary maps metrics to stageAccent billing tone and clamped percent", () => {
  const none = deriveOverviewBillingSummary(summarizeDashboard([]));
  assert.equal(none.state, "none");
  assert.equal(none.tone.statusLabel, "Belum terbit");
  assert.equal(none.clampedPercent, 0);

  const unpaid = deriveOverviewBillingSummary(
    summarizeDashboard([normalizeProjectToItem(makeApiProject())]),
  );
  assert.equal(unpaid.state, "unpaid");
  assert.equal(unpaid.tone.statusLabel, "Belum lunas");
  assert.equal(unpaid.clampedPercent, 40);

  const paid = deriveOverviewBillingSummary({
    ...summarizeDashboard([]),
    issuedInvoiceTotal: 600000,
    unpaidTotal: 0,
    paidPercent: 120,
  });
  assert.equal(paid.state, "paid");
  assert.equal(paid.tone.statusLabel, "Lunas");
  assert.equal(paid.clampedPercent, 100);
});

test("normalizeProjectToItem action hints stay aligned with deriveActionQueue descriptions", () => {
  const draft = normalizeProjectToItem(
    makeApiProject({
      id: 10,
      contract: { ...makeApiProject().contract, status: "draft" },
      milestones: undefined,
    }),
  );
  const sent = normalizeProjectToItem(
    makeApiProject({
      id: 11,
      contract: { ...makeApiProject().contract, status: "sent" },
      milestones: undefined,
    }),
  );
  const submitted = normalizeProjectToItem(
    makeApiProject({
      id: 12,
      milestones: [
        {
          id: 1,
          title: "Konsep",
          percent: 100,
          status: "submitted",
          files: [],
          selected_file_id: null,
          invoices: [{ id: 1, amount: 1000000, status: "paid" }],
        },
      ],
    }),
  );

  const freelancerItems = deriveActionQueue([draft, sent, submitted], 0, "freelancer");
  const clientItems = deriveActionQueue([draft, sent, submitted], 0, "client");

  assert.equal(
    freelancerItems.find((i) => i.projectId === 10)?.description,
    draft.actionHintFreelancer,
  );
  assert.equal(
    clientItems.find((i) => i.projectId === 11)?.description,
    sent.actionHintClient,
  );
  assert.equal(
    clientItems.find((i) => i.projectId === 12)?.description,
    submitted.actionHintClient,
  );
});

test("dashboard route helpers map between pathnames and NavTab", () => {
  assert.equal(resolveDashboardTabFromPathname("/dashboard"), "overview");
  assert.equal(resolveDashboardTabFromPathname("/projects"), "projects");
  assert.equal(resolveDashboardTabFromPathname("/projects/"), "projects");
  assert.equal(resolveDashboardTabFromPathname("/briefs"), "briefs");
  assert.equal(resolveDashboardTabFromPathname("/profile"), "profile");
  assert.equal(resolveDashboardTabFromPathname("/unknown"), "overview");

  assert.equal(dashboardRouteHref("overview"), "/dashboard");
  assert.equal(dashboardRouteHref("projects"), "/projects");
  assert.equal(dashboardRouteHref("briefs"), "/briefs");
  assert.equal(dashboardRouteHref("profile"), "/profile");
});

test("resolveLegacyDashboardRedirect maps ?tab= URLs to nested routes and preserves valid brief page", () => {
  assert.equal(resolveLegacyDashboardRedirect({}), null);
  assert.equal(resolveLegacyDashboardRedirect({ tab: "overview" }), "/dashboard");
  assert.equal(resolveLegacyDashboardRedirect({ tab: "projects" }), "/projects");
  assert.equal(resolveLegacyDashboardRedirect({ tab: "briefs" }), "/briefs");
  assert.equal(resolveLegacyDashboardRedirect({ tab: "briefs", page: "1" }), "/briefs");
  assert.equal(resolveLegacyDashboardRedirect({ tab: "briefs", page: "3" }), "/briefs?page=3");
  assert.equal(resolveLegacyDashboardRedirect({ tab: "briefs", page: "abc" }), "/briefs");
  assert.equal(resolveLegacyDashboardRedirect({ tab: "profile" }), "/profile");
  assert.equal(resolveLegacyDashboardRedirect({ tab: "bogus" }), "/dashboard");
});

test("buildProjectsRouteHref and parseProjectFilterParams preserve status and query params", () => {
  assert.equal(buildProjectsRouteHref("/projects", { filter: "all", query: "" }), "/projects");
  assert.equal(
    buildProjectsRouteHref("/projects", { filter: "action", query: "  Kopi  " }),
    "/projects?status=action&q=Kopi",
  );
  assert.equal(
    buildProjectsRouteHref("/dashboard", { filter: "waiting", query: "" }),
    "/dashboard?status=waiting",
  );
  assert.deepEqual(parseProjectFilterParams({ status: "done", q: "Senja" }), {
    filter: "done",
    query: "Senja",
  });
  assert.deepEqual(parseProjectFilterParams({ status: "invalid", q: undefined }), {
    filter: "all",
    query: "",
  });
});

test("DASHBOARD_COPY.tabs provides concise mobileLabel for every role and tab", () => {
  for (const tab of Object.values(DASHBOARD_COPY.tabs)) {
    for (const role of ["freelancer", "client"] as const) {
      assert.ok(tab[role].mobileLabel.length > 0 && tab[role].mobileLabel.length <= 12);
    }
  }
});
