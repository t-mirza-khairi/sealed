import { test } from "node:test";
import assert from "node:assert/strict";
import { formatEvidenceEvent } from "./evidenceModel.ts";
import { buildEvidencePdfBytes } from "./evidencePdf.ts";
import type { EvidencePackage } from "./types.ts";

function makeSamplePackage(eventCount: number): EvidencePackage {
  return {
    project_id: 99,
    project_name: "Logo untuk Kedai Kopi Senja",
    category: "graphic_design",
    client_name: "Rina (Kedai Kopi Senja)",
    contract_status: "approved",
    events: Array.from({ length: eventCount }, (_, idx) => ({
      id: idx + 1,
      kind: idx === 0 ? "contract_approved" : "file_uploaded",
      payload:
        idx === 0
          ? { client_name: "Rina", contract: { price: 1_500_000, revision_quota: 3 } }
          : { name: `concept-${idx}.png`, sha256: "a".repeat(64) },
      created_at: "2026-12-13T08:00:00.000000Z",
      prev_hash: idx === 0 ? null : String(idx - 1).repeat(64).slice(0, 64),
      hash: String(idx + 1).repeat(64).slice(0, 64),
    })),
  };
}

test("buildEvidencePdfBytes produces valid multi-page PDF without escrow wording", () => {
  const pkg = makeSamplePackage(14);
  const formatted = pkg.events.map((ev) => formatEvidenceEvent(ev, "client"));
  const bytes = buildEvidencePdfBytes(
    pkg,
    formatted,
    {
      valid: true,
      total_events: 14,
      checked_events: 14,
      broken_event_id: null,
      verified_at: "2026-12-13T08:10:00Z",
    },
    "Desain Grafis",
  );

  const text = new TextDecoder().decode(bytes);
  assert.ok(text.startsWith("%PDF-1.4\n"));
  assert.ok(text.trimEnd().endsWith("%%EOF"));
  assert.ok(text.includes("Logo untuk Kedai Kopi Senja"));
  assert.ok(text.includes("UTUH \\(SERVER\\)"));
  assert.ok(text.includes("Halaman 2 dari"));
  assert.equal(/escrow|saldo|dana ditahan/i.test(text), false);
});
