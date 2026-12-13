// Slug Kategori dari GET /api/categories; slug nonaktif pada data lama tetap mungkin muncul.
export type ProjectCategory = string;

export type ContractStatus = "draft" | "sent" | "approved";
export type MilestoneStatus = "in_progress" | "submitted" | "approved";
export type InvoiceStatus = "unpaid" | "paid";
export type PaymentStatus = "pending" | "paid";
export type PaymentMode = "sandbox" | "production";

export type ContractScope = {
  deliverable: string;
  initial_concepts: string;
  format: string;
  revision_quota: string;
  milestones_payment: string;
  deadline: string;
  exclusions: string;
  usage_rights: string;
};

export type ContractMilestonePlan = {
  title: string;
  percent: number;
};

export type ContractView = {
  status: ContractStatus;
  price: number;
  scope: ContractScope;
  milestones: ContractMilestonePlan[];
  revision_quota: number;
  extra_revision_price: number;
  approved_name: string | null;
  approved_at: string | null;
};

export type FileView = {
  id: number;
  name: string;
  kind: "image" | "attachment";
  preview_url?: string;
  locked: boolean;
};

export type InvoiceView = {
  id: number;
  addendum_id?: number;
  amount: number;
  status: InvoiceStatus;
};

export type PaymentView = {
  id: number;
  order_id: string;
  amount: number;
  qr_url: string;
  status: PaymentStatus;
  invoice_ids: number[];
  paid_at: string | null;
};

export type AddendumItemView = {
  kind: "scope_item" | "extra_round";
  item_id?: number;
  description: string;
  amount: number;
};

export type AddendumView = {
  id: number;
  round_id: number;
  invoice_id: number;
  total_amount: number;
  items: AddendumItemView[];
  created_at: string;
};

export type ClientRevisionItemView = {
  id: number;
  kind: string;
  file_id: number | null;
  x: number | null;
  y: number | null;
  comment: string;
  final_label: string | null;
  final_reason: string | null;
  final_price: number | null;
  status: string;
};

export type ClientRevisionRoundView = {
  id: number;
  status: string;
  used_quota: boolean;
  extra_round_price: number | null;
  extra_round_status: string | null;
  items: ClientRevisionItemView[];
};

export type ClientMilestoneView = {
  id: number;
  title: string;
  percent: number;
  status: MilestoneStatus;
  files: FileView[];
  selected_file_id: number | null;
  invoices: InvoiceView[];
  payments: PaymentView[];
  revision_rounds: ClientRevisionRoundView[];
  addendums: AddendumView[];
};

export type ClientProjectView = {
  id: number;
  name: string;
  category: ProjectCategory;
  client_name: string;
  client_whatsapp: string | null;
  remaining_revision_quota: number;
  contract: ContractView;
  payment_mode: PaymentMode | string;
  evidence_count?: number;
  milestones: ClientMilestoneView[];
};
