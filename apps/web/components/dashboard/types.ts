export type Role = "freelancer" | "client";

export type NavTab = "overview" | "projects" | "briefs" | "profile";

// Slug Kategori dari GET /api/categories; slug nonaktif pada data lama tetap mungkin muncul.
export type Category = string;

export type ContractStatus = "draft" | "sent" | "approved";

export type MilestoneStatus = "in_progress" | "submitted" | "approved";

export type CurrentUser = {
  id: number;
  email: string;
  role: Role | null;
  full_name?: string | null;
  phone?: string | null;
};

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

export type MilestonePlan = {
  title: string;
  percent: number;
};

export type InvoiceView = {
  id: number;
  addendum_id?: number;
  amount: number;
  status: "unpaid" | "paid";
};

export type PaymentView = {
  id: number;
  order_id: string;
  amount: number;
  qr_url: string;
  status: "pending" | "paid";
  invoice_ids: number[];
  paid_at: string | null;
};

export type FileView = {
  id: number;
  name: string;
  kind: "image" | "attachment";
  preview_url?: string;
  locked: boolean;
};

export type MilestoneView = {
  id: number;
  title: string;
  percent: number;
  status: MilestoneStatus;
  files: FileView[];
  selected_file_id: number | null;
  invoices: InvoiceView[];
  payments?: PaymentView[];
  revision_rounds?: FreelancerRevisionRoundView[];
};

export type FreelancerRevisionItemView = {
  id: number;
  kind: "pin" | "note";
  comment: string;
  final_label: "in_scope" | "out_of_scope" | null;
  final_price: number | null;
  status: "pending" | "approved" | "rejected";
  ai_label: "in_scope" | "out_of_scope" | null;
  ai_reason: string | null;
  ai_suggested_price: number | null;
};

export type FreelancerRevisionRoundView = {
  id: number;
  status: "awaiting_label" | "awaiting_freelancer" | "awaiting_client" | "done";
  ai_note?: string;
  items: FreelancerRevisionItemView[];
};

export type ContractView = {
  status: ContractStatus;
  price: number;
  scope: ContractScope;
  milestones: MilestonePlan[];
  revision_quota: number;
  extra_revision_price: number;
  approved_name: string | null;
  approved_at: string | null;
};

export type AiSuggestionApi = {
  revision_round_number: number;
  out_of_scope_count: number;
  summary: string;
  suggested_price: number;
};

export type ProjectApiResponse = {
  id: number;
  name: string;
  category: Category;
  client_name: string;
  client_whatsapp: string | null;
  remaining_revision_quota?: number;
  contract: ContractView;
  client_link?: string;
  milestones?: MilestoneView[];
  revisions_used?: number;
  freelancer_name?: string;
  updated_at?: string;
  ai_suggestion?: AiSuggestionApi | null;
};

export type DashboardAiSuggestion = {
  revisionRoundNumber: number;
  outOfScopeCount: number;
  summary: string;
  suggestedPrice: number;
};

export type DashboardPaidPayment = {
  id: number;
  amount: number;
  paidAt: string;
  milestoneTitle: string;
  projectName: string;
};

export type DashboardProjectItem = {
  id: number;
  name: string;
  category: Category;
  clientName: string;
  clientWhatsapp: string | null;
  freelancerName: string;
  price: number;
  contractStatus: ContractStatus;
  activeMilestoneLabel: string;
  activeMilestoneStatus: MilestoneStatus | null;
  completedMilestones: number;
  totalMilestones: number;
  unpaidAmount: number;
  paidAmount: number;
  paidInvoiceCount: number;
  unpaidInvoiceCount: number;
  paidPayments: DashboardPaidPayment[];
  revisionsUsed: number;
  revisionQuota: number;
  clientLink: string;
  isUnlocked: boolean;
  needsFreelancerAction: boolean;
  needsClientAction: boolean;
  actionHintFreelancer: string;
  actionHintClient: string;
  aiSuggestion: DashboardAiSuggestion | null;
  rawDetail?: ProjectApiResponse;
};

export type DashboardBriefItem = {
  id: number;
  title: string;
  category: Category;
  city: string;
  budget: number;
  /** Tenggat ISO (YYYY-MM-DD) untuk chip sisa waktu di kartu. */
  deadline: string;
  deadlineLabel: string;
  offerCount: number;
  clientName: string;
  status: "open" | "closed";
  selectedOfferId?: number | null;
  projectId?: number | null;
  /** Thumbnail Gambar referensi pertama; kosong berarti kartu memakai tampilan kategori. */
  thumbnailUrl?: string | null;
};

export type CreateProjectPayload = {
  name: string;
  category: Category;
  client_name: string;
  client_whatsapp: string | null;
  price: number;
};

export type CreateProjectFormInput = {
  name: string;
  category: string;
  client_name: string;
  client_whatsapp: string;
  price: number;
};

export type CreateProjectField =
  | "name"
  | "category"
  | "client_name"
  | "client_whatsapp"
  | "price";

export type DashboardApiAvailability = {
  projectsList: boolean;
  briefsList: boolean;
  profileEdit: boolean;
};

export type DashboardStatusFilter = "all" | "action" | "waiting" | "done";

export type DashboardMetrics = {
  projectCount: number;
  totalContractValue: number;
  paidTotal: number;
  unpaidTotal: number;
  issuedInvoiceTotal: number;
  paidPercent: number;
  paidInvoicesCount: number;
  unlockedCount: number;
  draftCount: number;
  sentCount: number;
  inProgressCount: number;
  usedRevisions: number;
  totalRevisionQuota: number;
  revisionPercent: number;
};

export type ActionQueueKind =
  | "ai_suggestion"
  | "draft_contract"
  | "submit_milestone"
  | "client_approve_contract"
  | "client_approve_milestone"
  | "client_pay_invoice"
  | "open_briefs";

export type ActionQueueItem = {
  key: string;
  kind: ActionQueueKind;
  projectId?: number;
  clientLink?: string;
  title: string;
  description: string;
};
