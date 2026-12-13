import { formatWibTimestamp } from "../client-billing/billingModel.ts";
import {
  CONTRACT_STATUS_META,
  MAX_PROJECT_PRICE,
  SCOPE_LABELS,
  extractApiErrorMessage,
  formatRupiah,
} from "../dashboard/dashboardModel.ts";
import type {
  ContractScope,
  ContractStatus,
  ContractView,
  MilestonePlan,
} from "../dashboard/types.ts";

export {
  CONTRACT_STATUS_META,
  SCOPE_LABELS,
  extractApiErrorMessage,
  formatRupiah,
  formatWibTimestamp,
};

export type ContractFormState = {
  price: number;
  scope: ContractScope;
  milestones: MilestonePlan[];
  revision_quota: number;
  extra_revision_price: number;
};

export type ContractPayload = ContractFormState;

export type ContractFieldErrors = {
  price?: string;
  revision_quota?: string;
  extra_revision_price?: string;
  scope?: Partial<Record<keyof ContractScope, string>>;
  milestonesCount?: string;
  milestonesTotal?: string;
  milestoneItems?: Record<number, string>;
};

export type ContractValidationResult =
  | { ok: true; payload: ContractPayload }
  | { ok: false; fieldErrors: ContractFieldErrors; message: string };

export const MAX_SCOPE_CHARS = 2000;
export const MAX_MILESTONE_TITLE_CHARS = 200;
export const MIN_MILESTONES = 1;
export const MAX_MILESTONES = 10;
export const MAX_MILESTONE_FILE_BYTES = 20 * 1024 * 1024;

export function milestoneUploadAccept(isFinal: boolean): string {
  return isFinal
    ? ".png,.jpg,.jpeg,.svg,.pdf,.zip,image/png,image/jpeg,image/svg+xml,application/pdf,application/zip"
    : ".png,.jpg,.jpeg,image/png,image/jpeg";
}

export function validateMilestoneUploadFile(
  file: { name: string; size: number },
  isFinal: boolean,
): string | null {
  if (!file.name.trim()) return "Nama file wajib diisi.";
  if (file.size === 0) return "File kosong.";
  if (file.size > MAX_MILESTONE_FILE_BYTES) return "Ukuran file paling besar 20 MB.";
  const dot = file.name.lastIndexOf(".");
  const ext = dot >= 0 ? file.name.slice(dot + 1).toLowerCase() : "";
  if (ext === "png" || ext === "jpg" || ext === "jpeg") return null;
  if (ext === "svg" || ext === "pdf" || ext === "zip") {
    return isFinal ? null : "Lampiran SVG, PDF, atau ZIP hanya untuk Milestone final.";
  }
  return isFinal
    ? "Tipe file tidak didukung. Pakai PNG, JPG, SVG, PDF, atau ZIP."
    : "Milestone ini hanya menerima gambar PNG atau JPG.";
}

export function buildContractFormState(contract: ContractView): ContractFormState {
  return {
    price: contract.price,
    scope: { ...contract.scope },
    milestones: contract.milestones.map((m) => ({
      title: m.title,
      percent: m.percent,
    })),
    revision_quota: contract.revision_quota,
    extra_revision_price: contract.extra_revision_price,
  };
}

export function buildContractPayload(form: ContractFormState): ContractPayload {
  return {
    price: Math.trunc(Number(form.price)),
    scope: {
      deliverable: form.scope.deliverable,
      initial_concepts: form.scope.initial_concepts,
      format: form.scope.format,
      revision_quota: form.scope.revision_quota,
      milestones_payment: form.scope.milestones_payment,
      deadline: form.scope.deadline,
      exclusions: form.scope.exclusions,
      usage_rights: form.scope.usage_rights,
    },
    milestones: form.milestones.map((m) => ({
      title: m.title.trim(),
      percent: Math.trunc(Number(m.percent)),
    })),
    revision_quota: Math.trunc(Number(form.revision_quota)),
    extra_revision_price: Math.trunc(Number(form.extra_revision_price)),
  };
}

export function validateContractDraft(
  form: ContractFormState,
): ContractValidationResult {
  const fieldErrors: ContractFieldErrors = {};
  const messages: string[] = [];

  const pushMsg = (msg: string) => {
    messages.push(msg);
    return msg;
  };

  if (
    !Number.isFinite(form.price) ||
    !Number.isInteger(form.price) ||
    form.price < 1
  ) {
    fieldErrors.price = pushMsg("Harga harus lebih dari Rp0.");
  } else if (form.price > MAX_PROJECT_PRICE) {
    fieldErrors.price = pushMsg("Harga Kontrak melebihi batas maksimum.");
  }

  if (
    !Number.isFinite(form.revision_quota) ||
    !Number.isInteger(form.revision_quota) ||
    form.revision_quota < 0 ||
    form.revision_quota > 100
  ) {
    fieldErrors.revision_quota = pushMsg("Kuota Putaran harus 0 sampai 100.");
  }

  if (
    !Number.isFinite(form.extra_revision_price) ||
    !Number.isInteger(form.extra_revision_price) ||
    form.extra_revision_price < 1
  ) {
    fieldErrors.extra_revision_price = pushMsg(
      "Harga Putaran tambahan harus lebih dari Rp0.",
    );
  } else if (form.extra_revision_price > MAX_PROJECT_PRICE) {
    fieldErrors.extra_revision_price = pushMsg(
      "Harga Putaran tambahan melebihi batas maksimum.",
    );
  }

  const scopeErrors: Partial<Record<keyof ContractScope, string>> = {};
  for (const item of SCOPE_LABELS) {
    const val = form.scope[item.key] ?? "";
    if ([...val].length > MAX_SCOPE_CHARS) {
      scopeErrors[item.key] = pushMsg(
        `Butir ${item.label} maksimal ${MAX_SCOPE_CHARS} karakter.`,
      );
    }
  }
  if (Object.keys(scopeErrors).length > 0) {
    fieldErrors.scope = scopeErrors;
  }

  if (
    form.milestones.length < MIN_MILESTONES ||
    form.milestones.length > MAX_MILESTONES
  ) {
    fieldErrors.milestonesCount = pushMsg(
      `Kontrak butuh ${MIN_MILESTONES} sampai ${MAX_MILESTONES} Milestone.`,
    );
  } else {
    const itemErrors: Record<number, string> = {};
    let totalPercent = 0;

    form.milestones.forEach((ms, idx) => {
      const title = ms.title.trim();
      if (title.length === 0) {
        itemErrors[idx] = pushMsg(`Nama Milestone ${idx + 1} wajib diisi.`);
      } else if ([...title].length > MAX_MILESTONE_TITLE_CHARS) {
        itemErrors[idx] = pushMsg(
          `Nama Milestone ${idx + 1} maksimal ${MAX_MILESTONE_TITLE_CHARS} karakter.`,
        );
      } else if (
        !Number.isFinite(ms.percent) ||
        !Number.isInteger(ms.percent) ||
        ms.percent < 1 ||
        ms.percent > 100
      ) {
        itemErrors[idx] = pushMsg(
          `Persentase Milestone ${idx + 1} harus 1 sampai 100.`,
        );
      }
      if (Number.isFinite(ms.percent)) {
        totalPercent += ms.percent;
      }
    });

    if (Object.keys(itemErrors).length > 0) {
      fieldErrors.milestoneItems = itemErrors;
    }

    if (totalPercent !== 100) {
      fieldErrors.milestonesTotal = pushMsg(
        `Total persentase Milestone harus 100% (saat ini ${totalPercent}%).`,
      );
    }
  }

  if (messages.length > 0) {
    return {
      ok: false,
      fieldErrors,
      message: messages[0],
    };
  }

  return {
    ok: true,
    payload: buildContractPayload(form),
  };
}

export function buildFullClientUrl(origin: string, clientLink: string): string {
  if (!clientLink) return "";
  if (clientLink.startsWith("http://") || clientLink.startsWith("https://")) {
    return clientLink;
  }
  if (!origin) return clientLink;
  const normalizedOrigin = origin.endsWith("/") ? origin.slice(0, -1) : origin;
  const normalizedPath = clientLink.startsWith("/") ? clientLink : `/${clientLink}`;
  return `${normalizedOrigin}${normalizedPath}`;
}

export function resolveContractViewMode(status: ContractStatus): {
  isEditable: boolean;
  canSend: boolean;
  canWithdraw: boolean;
  isLocked: boolean;
} {
  return {
    isEditable: status === "draft",
    canSend: status === "draft",
    canWithdraw: status === "sent",
    isLocked: status === "approved",
  };
}

export function isContractFormDirty(
  form: ContractFormState,
  contract: ContractView,
): boolean {
  if (
    form.price !== contract.price ||
    form.revision_quota !== contract.revision_quota ||
    form.extra_revision_price !== contract.extra_revision_price
  ) {
    return true;
  }
  for (const item of SCOPE_LABELS) {
    if (form.scope[item.key] !== contract.scope[item.key]) {
      return true;
    }
  }
  if (form.milestones.length !== contract.milestones.length) {
    return true;
  }
  return form.milestones.some(
    (m, idx) =>
      m.title !== contract.milestones[idx]?.title ||
      m.percent !== contract.milestones[idx]?.percent,
  );
}
