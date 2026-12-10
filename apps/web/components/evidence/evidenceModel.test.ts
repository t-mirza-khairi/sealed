import assert from "node:assert/strict";
import test from "node:test";
import {
  EVIDENCE_COPY,
  buildEvidenceEndpoints,
  formatEvidenceEvent,
  formatWibDateTime,
  shortenHash,
  summarizeVerification,
} from "./evidenceModel.ts";
import type { EvidenceEvent, EvidenceVerification } from "./types.ts";

const HASH_1 = "a".repeat(64);
const HASH_2 = "b".repeat(64);

test("buildEvidenceEndpoints maps freelancer and client roles to canonical API paths", () => {
  assert.deepEqual(buildEvidenceEndpoints({ role: "freelancer", projectId: 42 }), {
    listUrl: "/api/projects/42/evidence",
    verifyUrl: "/api/projects/42/evidence/verify",
  });
  assert.deepEqual(buildEvidenceEndpoints({ role: "client", token: "abc-123/xyz" }), {
    listUrl: "/api/p/abc-123%2Fxyz/evidence",
    verifyUrl: "/api/p/abc-123%2Fxyz/evidence/verify",
  });
});

test("formatEvidenceEvent renders plain Indonesian for client and richer audit details for freelancer", () => {
  const contractEv: EvidenceEvent = {
    id: 1,
    kind: "contract_approved",
    payload: {
      approved_by: "pemegang link proyek",
      client_name: "Rina Kopi Senja",
      contract: { price: 1_500_000, revision_quota: 3 },
    },
    created_at: "2026-12-05T08:00:00.123456Z",
    prev_hash: null,
    hash: HASH_1,
  };

  const clientView = formatEvidenceEvent(contractEv, "client");
  assert.equal(clientView.title, "Kontrak disetujui & terkunci");
  assert.match(clientView.summary, /Rina Kopi Senja/);
  assert.equal(clientView.shortPrevHash, "Awal rantai");
  assert.equal(clientView.shortHash, "aaaaaaaa…aaaaaa");

  const labelEv: EvidenceEvent = {
    id: 2,
    kind: "revision_labels_confirmed",
    payload: {
      round_id: 7,
      extra_round_price: 50_000,
      items: [
        {
          id: 10,
          ai_label: "out_of_scope",
          final_label: "out_of_scope",
          final_price: 150_000,
        },
      ],
    },
    created_at: "2026-12-06T03:15:00.000000Z",
    prev_hash: HASH_1,
    hash: HASH_2,
  };

  const clientLabel = formatEvidenceEvent(labelEv, "client");
  const freelancerLabel = formatEvidenceEvent(labelEv, "freelancer");
  assert.equal(clientLabel.title, "Keputusan scope revisi dikonfirmasi Freelancer");
  assert.ok(!clientLabel.summary.includes("ai_label"));
  assert.ok(freelancerLabel.details.some((d) => d.includes("Saran AI")));

  const paidEv: EvidenceEvent = {
    id: 3,
    kind: "invoice_paid",
    payload: {
      payment_id: 9,
      order_id: "sealed-42-abc",
      amount: 750_000,
      invoice_ids: [11, 12],
    },
    created_at: "2026-12-07T10:30:00.000000Z",
    prev_hash: HASH_2,
    hash: "c".repeat(64),
  };
  const paidView = formatEvidenceEvent(paidEv, "client");
  assert.equal(paidView.title, "Tagihan lunas via QRIS");
  assert.match(paidView.summary, /Rp750\.000/);

  const addendumEv: EvidenceEvent = {
    id: 4,
    kind: "addendum_responded",
    payload: {
      total_amount: 200_000,
      extra_round_decision: "approved",
      items: [
        { id: 1, decision: "approved" },
        { id: 2, decision: "rejected" },
      ],
    },
    created_at: "2026-12-07T09:00:00.000000Z",
    prev_hash: HASH_2,
    hash: "d".repeat(64),
  };
  const addendumView = formatEvidenceEvent(addendumEv, "client");
  assert.match(addendumView.summary, /Rp200\.000/);
  assert.ok(addendumView.details.includes("1 item disetujui"));
  assert.ok(addendumView.details.includes("1 item ditolak"));
  assert.ok(addendumView.details.includes("Putaran tambahan disetujui"));
});

test("formatEvidenceEvent handles tampered non-JSON payload safely without throwing", () => {
  const broken: EvidenceEvent = {
    id: 99,
    kind: "file_uploaded",
    payload: "RUSAK_NON_JSON",
    created_at: "2026-12-07T10:30:00.000000Z",
    prev_hash: HASH_1,
    hash: HASH_2,
  };
  const formatted = formatEvidenceEvent(broken, "client");
  assert.equal(formatted.id, 99);
  assert.equal(formatted.title, "File hasil Milestone diunggah");
});

test("summarizeVerification distinguishes idle, valid, and tampered chain states", () => {
  const idle = summarizeVerification(null, 3, "client");
  assert.equal(idle.tone, "idle");

  const okResult: EvidenceVerification = {
    valid: true,
    total_events: 3,
    checked_events: 3,
    broken_event_id: null,
    verified_at: "2026-12-07T11:00:00Z",
  };
  const valid = summarizeVerification(okResult, 3, "client");
  assert.equal(valid.tone, "valid");
  assert.match(valid.body, /3/);

  const badResult: EvidenceVerification = {
    valid: false,
    total_events: 3,
    checked_events: 2,
    broken_event_id: 14,
    verified_at: "2026-12-07T11:01:00Z",
  };
  const tampered = summarizeVerification(badResult, 3, "freelancer");
  assert.equal(tampered.tone, "tampered");
  assert.match(tampered.body, /#14/);
});

test("shortenHash and formatWibDateTime format hashes and WIB timestamps deterministically", () => {
  assert.equal(shortenHash(null), "Awal rantai");
  assert.equal(shortenHash("12345678abcdef999999"), "12345678…999999");
  const wib = formatWibDateTime("2026-12-05T08:00:00.123456Z");
  assert.match(wib, /WIB$/);
  assert.match(wib, /2026/);
});

test("EVIDENCE_COPY never uses forbidden escrow terminology", () => {
  const joined = Object.values(EVIDENCE_COPY).join(" ").toLowerCase();
  for (const forbidden of ["escrow", "saldo", "dompet", "dana ditahan", "cairkan dana"]) {
    assert.ok(!joined.includes(forbidden), `terlarang: ${forbidden}`);
  }
});
