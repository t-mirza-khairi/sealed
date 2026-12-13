// Slug Kategori dari GET /api/categories; slug nonaktif pada data lama tetap mungkin muncul.
export type EvidenceCategory = string;

export type EvidenceContractStatus = "draft" | "sent" | "approved";

export type EvidenceEvent = {
  id: number;
  kind: string;
  payload: unknown;
  created_at: string;
  prev_hash: string | null;
  hash: string;
};

export type EvidencePackage = {
  project_id: number;
  project_name: string;
  category: EvidenceCategory;
  client_name: string;
  contract_status: EvidenceContractStatus | string;
  events: EvidenceEvent[];
};

export type EvidenceVerification = {
  valid: boolean;
  total_events: number;
  checked_events: number;
  broken_event_id: number | null;
  verified_at: string;
};

export type EvidenceAudience = "client" | "freelancer";

export type EvidenceSource =
  | { role: "freelancer"; projectId: number }
  | { role: "client"; token: string };

export type FormattedEvidenceItem = {
  id: number;
  kind: string;
  categoryTag: string;
  title: string;
  summary: string;
  details: string[];
  timeWib: string;
  createdAtUtc: string;
  shortHash: string;
  shortPrevHash: string;
  hash: string;
  prevHash: string | null;
};

export type VerificationBanner = {
  tone: "idle" | "valid" | "tampered";
  badge: string;
  title: string;
  body: string;
};
