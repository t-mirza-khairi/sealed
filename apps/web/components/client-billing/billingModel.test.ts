import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BILLING_COPY,
  CONTRACT_APPROVAL_COPY,
  MILESTONE_STATUS_LABELS,
  SANDBOX_NOTICE,
  classifyRevisionQuota,
  clientProjectSectionHref,
  deriveEvidenceTimeline,
  deriveProjectMonogram,
  extractApiErrorMessage,
  extractFileExtension,
  formatRevisionRoundStatusLabel,
  formatRupiah,
  formatShortOrderCode,
  isRevisionRoundPending,
  isSandboxMode,
  resolveClientBillingNavState,
  resolveClientTabFromPathname,
  resolveClientTabRedirect,
  resolveClientTabStage,
  summarizeMilestoneBilling,
  summarizeProjectBilling,
  validateContractApprovalName,
} from "./billingModel.ts";
import type { ClientMilestoneView, ClientProjectView } from "./types.ts";

function makeBaseProject(overrides: Partial<ClientProjectView> = {}): ClientProjectView {
  return {
    id: 42,
    name: "Logo Kopi Senja",
    category: "graphic_design",
    client_name: "Rina · Kopi Senja",
    client_whatsapp: "081234567890",
    remaining_revision_quota: 2,
    payment_mode: "sandbox",
    contract: {
      status: "approved",
      price: 1500000,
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
      extra_revision_price: 150000,
      approved_name: "Rina",
      approved_at: "2026-12-08T09:15:00Z",
    },
    milestones: [
      {
        id: 101,
        title: "Konsep",
        percent: 40,
        status: "approved",
        selected_file_id: 12,
        files: [
          { id: 11, name: "kopi-senja-logo-utama.svg", kind: "attachment", locked: true },
          { id: 12, name: "kopi-senja-monokrom.png", kind: "image", preview_url: "https://example.com/p.png", locked: true },
        ],
        invoices: [
          { id: 501, amount: 600000, status: "unpaid" },
          { id: 502, addendum_id: 71, amount: 300000, status: "unpaid" },
        ],
        addendums: [
          {
            id: 71,
            round_id: 12,
            invoice_id: 502,
            total_amount: 300000,
            created_at: "2026-12-09T03:40:00Z",
            items: [
              { kind: "scope_item", description: "Stiker kemasan", amount: 150000 },
              { kind: "extra_round", description: "Biaya Putaran tambahan", amount: 150000 },
            ],
          },
        ],
        payments: [],
        revision_rounds: [],
      },
      {
        id: 102,
        title: "Final",
        percent: 60,
        status: "in_progress",
        selected_file_id: null,
        files: [],
        invoices: [],
        addendums: [],
        payments: [],
        revision_rounds: [],
      },
    ],
    ...overrides,
  };
}

test("summarizeMilestoneBilling groups Milestone and Addendum invoices and isolates locked QR vs new unbound invoices", () => {
  const milestoneWithPendingQr: ClientMilestoneView = {
    id: 101,
    title: "Konsep",
    percent: 40,
    status: "approved",
    selected_file_id: 12,
    files: [],
    invoices: [
      { id: 501, amount: 600000, status: "unpaid" },
      { id: 502, addendum_id: 71, amount: 300000, status: "unpaid" },
    ],
    addendums: [
      {
        id: 71,
        round_id: 12,
        invoice_id: 502,
        total_amount: 300000,
        created_at: "2026-12-09T03:40:00Z",
        items: [{ kind: "scope_item", description: "Stiker kemasan", amount: 300000 }],
      },
    ],
    payments: [
      {
        id: 901,
        order_id: "sealed-42-101-a1b2c3",
        amount: 600000,
        qr_url: "https://api.sandbox.midtrans.com/v2/qris/a1b2c3/qr-code",
        status: "pending",
        invoice_ids: [501],
        paid_at: null,
      },
    ],
    revision_rounds: [],
  };

  const summary = summarizeMilestoneBilling(milestoneWithPendingQr);
  assert.equal(summary.totalAmount, 900000);
  assert.equal(summary.paidAmount, 0);
  assert.equal(summary.pendingQrAmount, 600000);
  assert.equal(summary.unboundAmount, 300000);
  assert.deepEqual(summary.unboundInvoices.map((i) => i.id), [502]);
  assert.equal(summary.pendingPayments.length, 1);
  assert.equal(summary.pendingPayments[0].amount, 600000);
  assert.equal(summary.invoiceQrTagById.get(501), "QR #a1b2c3");
  assert.equal(summary.invoiceQrTagById.get(502), undefined);
  assert.equal(summary.allPaid, false);
});

test("formatShortOrderCode extracts trailing token cleanly", () => {
  assert.equal(formatShortOrderCode("sealed-42-101-a1b2c3"), "QR #a1b2c3");
  assert.equal(formatShortOrderCode("ORDER99"), "QR #ORDER99");
});

test("summarizeProjectBilling computes totals, progress, and allFinalApprovedAndPaid strictly", () => {
  const unpaidProject = makeBaseProject();
  const s1 = summarizeProjectBilling(unpaidProject);
  assert.equal(s1.totalBilled, 900000);
  assert.equal(s1.totalPaid, 0);
  assert.equal(s1.totalRemaining, 900000);
  assert.equal(s1.completedSteps, 2); // contract approved + milestone 1 approved
  assert.equal(s1.totalSteps, 3);
  assert.equal(s1.allFinalApprovedAndPaid, false);

  const paidProject = makeBaseProject({
    milestones: [
      {
        ...unpaidProject.milestones[0],
        invoices: [
          { id: 501, amount: 600000, status: "paid" },
          { id: 502, addendum_id: 71, amount: 300000, status: "paid" },
        ],
        payments: [
          {
            id: 901,
            order_id: "sealed-42-101-paid01",
            amount: 900000,
            qr_url: "https://example.com/qr1",
            status: "paid",
            invoice_ids: [501, 502],
            paid_at: "2026-12-08T11:04:00Z",
          },
        ],
      },
      {
        id: 102,
        title: "Final",
        percent: 60,
        status: "approved",
        selected_file_id: null,
        files: [{ id: 21, name: "panduan-warna.pdf", kind: "attachment", locked: false }],
        invoices: [{ id: 503, amount: 900000, status: "paid" }],
        addendums: [],
        payments: [
          {
            id: 902,
            order_id: "sealed-42-102-paid02",
            amount: 900000,
            qr_url: "https://example.com/qr2",
            status: "paid",
            invoice_ids: [503],
            paid_at: "2026-12-09T08:22:00Z",
          },
        ],
        revision_rounds: [],
      },
    ],
  });

  const s2 = summarizeProjectBilling(paidProject);
  assert.equal(s2.totalBilled, 1800000);
  assert.equal(s2.totalPaid, 1800000);
  assert.equal(s2.totalRemaining, 0);
  assert.equal(s2.completedSteps, 3);
  assert.equal(s2.allFinalApprovedAndPaid, true);
});

test("resolveClientBillingNavState marks Tagihan as Lunas as soon as issued invoices are paid", () => {
  const partialProject = makeBaseProject({
    milestones: [
      {
        ...makeBaseProject().milestones[0],
        invoices: [{ id: 501, amount: 600000, status: "paid" }],
        addendums: [],
        payments: [],
      },
      {
        id: 102,
        title: "Final",
        percent: 60,
        status: "in_progress",
        selected_file_id: null,
        files: [],
        invoices: [],
        addendums: [],
        payments: [],
        revision_rounds: [],
      },
    ],
  });
  const partialSummary = summarizeProjectBilling(partialProject);
  assert.equal(partialSummary.allFinalApprovedAndPaid, false);
  assert.deepEqual(resolveClientBillingNavState(partialSummary, 1), {
    badge: "Lunas",
    done: true,
    pending: false,
    tone: "paid",
  });
  assert.deepEqual(resolveClientBillingNavState(summarizeProjectBilling(makeBaseProject()), 2), {
    badge: "Belum lunas",
    done: false,
    pending: true,
    tone: "unpaid",
  });
  assert.deepEqual(
    resolveClientBillingNavState(
      { ...partialSummary, totalRemaining: 0 },
      0,
    ),
    { badge: "0", done: false, pending: false, tone: "none" },
  );
});

test("isSandboxMode is true only for sandbox and SANDBOX_NOTICE matches spec", () => {
  assert.equal(isSandboxMode("sandbox"), true);
  assert.equal(isSandboxMode("production"), false);
  assert.equal(isSandboxMode(""), false);
  assert.equal(SANDBOX_NOTICE, "Mode uji (sandbox), tidak ada uang sungguhan");
});

test("deriveProjectMonogram, extractFileExtension, and formatRupiah format domain values cleanly", () => {
  assert.equal(deriveProjectMonogram("Logo Kopi Senja"), "LK");
  assert.equal(deriveProjectMonogram("Ilustrasi"), "IL");
  assert.equal(extractFileExtension("kopi-senja-logo-utama.svg"), "SVG");
  assert.equal(extractFileExtension("arsip.tar.zip"), "ZIP");
  assert.equal(extractFileExtension("berkas-tanpa-ekstensi"), "FILE");
  assert.match(formatRupiah(900000), /900\.000/);
});

test("deriveEvidenceTimeline sorts real project events newest-first with WIB timestamps", () => {
  const project = makeBaseProject();
  project.milestones[0].payments.push({
    id: 901,
    order_id: "sealed-42-101-paid01",
    amount: 900000,
    qr_url: "https://example.com/qr1",
    status: "paid",
    invoice_ids: [501, 502],
    paid_at: "2026-12-09T08:22:00Z",
  });

  const events = deriveEvidenceTimeline(project);
  assert.equal(events.length, 3);
  assert.equal(events[0].kind, "invoice_paid");
  assert.match(events[0].title, /Tagihan lunas/);
  assert.match(events[0].timeLabel, /WIB/);
  assert.equal(events[1].kind, "addendum_approved");
  assert.equal(events[2].kind, "contract_approved");
});

test("BILLING_COPY never contains forbidden escrow terminology", () => {
  const serialized = JSON.stringify(BILLING_COPY);
  assert.equal(/saldo|dompet|dana ditahan|cairkan/i.test(serialized), false);
});

test("extractApiErrorMessage reads Axum message payload and falls back cleanly", () => {
  assert.equal(
    extractApiErrorMessage({ message: "Kontrak sedang disiapkan Freelancer." }, "Fallback"),
    "Kontrak sedang disiapkan Freelancer.",
  );
  assert.equal(extractApiErrorMessage(null, "Fallback"), "Fallback");
  assert.equal(MILESTONE_STATUS_LABELS.submitted, "Menunggu tinjauan");
});

test("classifyRevisionQuota flags low and exhausted Putaran with explicit text labels", () => {
  assert.deepEqual(classifyRevisionQuota(0, 0), { status: "none", label: null });
  assert.deepEqual(classifyRevisionQuota(2, 3), { status: "ok", label: null });
  assert.deepEqual(classifyRevisionQuota(1, 3), {
    status: "low",
    label: "Putaran hampir habis (sisa 1)",
  });
  assert.deepEqual(classifyRevisionQuota(0, 3), {
    status: "exhausted",
    label: "Putaran habis",
  });
});

test("isRevisionRoundPending and formatRevisionRoundStatusLabel identify pending Permintaan accurately", () => {
  assert.equal(
    isRevisionRoundPending({
      id: 1,
      status: "awaiting_client",
      used_quota: false,
      extra_round_price: 50000,
      extra_round_status: "awaiting_client",
      items: [],
    }),
    true,
  );
  assert.equal(
    formatRevisionRoundStatusLabel({
      id: 1,
      status: "awaiting_client",
      used_quota: false,
      extra_round_price: null,
      extra_round_status: null,
      items: [],
    }),
    "Permintaan menunggu jawaban",
  );
  assert.equal(
    formatRevisionRoundStatusLabel({
      id: 2,
      status: "awaiting_freelancer",
      used_quota: true,
      extra_round_price: null,
      extra_round_status: null,
      items: [],
    }),
    "Permintaan menunggu konfirmasi Freelancer",
  );
  assert.equal(
    isRevisionRoundPending({
      id: 3,
      status: "done",
      used_quota: true,
      extra_round_price: null,
      extra_round_status: null,
      items: [
        {
          id: 9,
          kind: "pin",
          file_id: 1,
          x: 0.4,
          y: 0.5,
          comment: "Geser ikon ke kanan",
          final_label: "in_scope",
          final_reason: null,
          final_price: null,
          status: "approved",
        },
      ],
    }),
    false,
  );
});

test("resolveClientTabStage maps /p/[token] tabs to stage accents and billing state", () => {
  const kontrak = resolveClientTabStage("kontrak", "none");
  assert.equal(kontrak.stageKey, "contract");
  assert.equal(kontrak.label, "Kontrak & Addendum");
  assert.match(kontrak.accentBorderClass, /stage-contract-accent/);

  const milestone = resolveClientTabStage("milestone-12", "unpaid");
  assert.equal(milestone.stageKey, "preview");
  assert.equal(milestone.label, "Preview & Putaran");
  assert.match(milestone.accentBorderClass, /stage-preview-accent/);

  const noBilling = resolveClientTabStage("tagihan", "none");
  assert.equal(noBilling.stageKey, "billing");
  assert.doesNotMatch(noBilling.badgeClass, /pending-amber|verified-green/);

  const unpaidBilling = resolveClientTabStage("tagihan", "unpaid");
  assert.equal(unpaidBilling.stageKey, "billing");
  assert.match(unpaidBilling.accentBorderClass, /pending-amber-border/);

  const paidBilling = resolveClientTabStage("tagihan", "paid");
  assert.equal(paidBilling.stageKey, "billing");
  assert.match(paidBilling.accentBorderClass, /verified-green-border/);

  const evidence = resolveClientTabStage("paket-bukti", "paid");
  assert.equal(evidence.stageKey, "evidence");
  assert.equal(evidence.label, "Paket Bukti");
  assert.match(evidence.accentBorderClass, /stage-evidence-accent/);
});

test("validateContractApprovalName rejects empty or oversized names and trims valid input", () => {
  assert.deepEqual(validateContractApprovalName(""), {
    ok: false,
    message: "Ketik nama Anda untuk menyetujui Kontrak.",
  });
  assert.deepEqual(validateContractApprovalName("   \n\t  "), {
    ok: false,
    message: "Ketik nama Anda untuk menyetujui Kontrak.",
  });
  assert.deepEqual(validateContractApprovalName("a".repeat(101)), {
    ok: false,
    message: "Nama persetujuan maksimal 100 karakter.",
  });
  assert.deepEqual(validateContractApprovalName("  Rina Kopi Senja  "), {
    ok: true,
    name: "Rina Kopi Senja",
  });
});

test("CONTRACT_APPROVAL_COPY explains lock behavior without forbidden escrow or non-glossary terms", () => {
  const serialized = JSON.stringify(CONTRACT_APPROVAL_COPY);
  assert.match(CONTRACT_APPROVAL_COPY.lockNotice, /terkunci/i);
  assert.equal(
    /saldo|dompet|dana ditahan|cairkan|escrow|tahap|fase|invoice|bill/i.test(serialized),
    false,
  );
});

test("clientProjectSectionHref builds nested /p/[token] section URLs", () => {
  assert.equal(clientProjectSectionHref("tok 1", "kontrak"), "/p/tok%201/kontrak");
  assert.equal(clientProjectSectionHref("tok", "tagihan"), "/p/tok/tagihan");
  assert.equal(clientProjectSectionHref("tok", "paket-bukti"), "/p/tok/paket-bukti");
  assert.equal(clientProjectSectionHref("tok", "milestone-7"), "/p/tok/milestone/7");
});

test("resolveClientTabFromPathname parses nested /p/[token] paths", () => {
  assert.equal(resolveClientTabFromPathname("/p/tok/kontrak", "tok"), "kontrak");
  assert.equal(resolveClientTabFromPathname("/p/tok/tagihan/", "tok"), "tagihan");
  assert.equal(resolveClientTabFromPathname("/p/tok/paket-bukti", "tok"), "paket-bukti");
  assert.equal(resolveClientTabFromPathname("/p/tok/milestone/7", "tok"), "milestone-7");
  assert.equal(resolveClientTabFromPathname("/p/tok%201/kontrak", "tok 1"), "kontrak");
  assert.equal(resolveClientTabFromPathname("/p/tok/unknown", "tok"), null);
});

test("resolveClientTabRedirect maps legacy ?tab= permanently and resolves smart default", () => {
  const sentProject = makeBaseProject({
    contract: { ...makeBaseProject().contract, status: "sent" },
    milestones: [
      { id: 10, title: "Konsep", percent: 100, status: "in_progress", files: [], selected_file_id: null, invoices: [], payments: [], addendums: [], revision_rounds: [] },
    ],
  });
  const submittedProject = makeBaseProject({
    contract: { ...makeBaseProject().contract, status: "approved" },
    milestones: [
      { id: 10, title: "Konsep", percent: 100, status: "submitted", files: [], selected_file_id: null, invoices: [], payments: [], addendums: [], revision_rounds: [] },
    ],
  });
  const invoicedProject = makeBaseProject({
    contract: { ...makeBaseProject().contract, status: "approved" },
    milestones: [
      { id: 10, title: "Konsep", percent: 100, status: "submitted", files: [], selected_file_id: null, invoices: [{ id: 1, amount: 500000, status: "unpaid" }], payments: [], addendums: [], revision_rounds: [] },
    ],
  });

  assert.deepEqual(resolveClientTabRedirect("tok", sentProject, "kontrak"), {
    kind: "permanent",
    href: "/p/tok/kontrak",
  });
  assert.deepEqual(resolveClientTabRedirect("tok", sentProject, "milestone-10"), {
    kind: "permanent",
    href: "/p/tok/milestone/10",
  });
  assert.deepEqual(resolveClientTabRedirect("tok", sentProject, "milestone-999"), {
    kind: "default",
    href: "/p/tok/kontrak",
  });
  assert.deepEqual(resolveClientTabRedirect("tok", sentProject), {
    kind: "default",
    href: "/p/tok/kontrak",
  });
  assert.deepEqual(resolveClientTabRedirect("tok", submittedProject), {
    kind: "default",
    href: "/p/tok/milestone/10",
  });
  assert.deepEqual(resolveClientTabRedirect("tok", invoicedProject), {
    kind: "default",
    href: "/p/tok/tagihan",
  });
});

