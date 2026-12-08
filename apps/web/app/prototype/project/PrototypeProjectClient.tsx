"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  PrototypeSwitcher,
  type PrototypeVariantOption,
} from "@/components/prototype/PrototypeSwitcher";
import {
  type ProjectDetail,
  type PrototypeActions,
  SAMPLE_PREVIEWS,
  type ScenarioPreset,
  type Scope,
  createScenarioProject,
} from "./mockProjectData";
import { VariantA } from "./VariantA";
import { VariantB } from "./VariantB";
import { VariantC } from "./VariantC";

const VARIANTS: PrototypeVariantOption[] = [
  { key: "A", name: "Meja Kerja Split" },
  { key: "B", name: "Sidebar Tahap & Fokus" },
  { key: "C", name: "Linimasa Vertikal" },
];

export function PrototypeProjectClient() {
  const searchParams = useSearchParams();
  const rawVariant = (searchParams.get("variant") ?? "A").toUpperCase();
  const currentVariant = VARIANTS.some((v) => v.key === rawVariant) ? rawVariant : "A";

  const [project, setProject] = useState<ProjectDetail>(() => createScenarioProject("approved"));
  const [copied, setCopied] = useState(false);
  const [lastEvent, setLastEvent] = useState("Skenario Berjalan dimuat (in-memory)");
  const [nextFileId, setNextFileId] = useState(300);

  const actions: PrototypeActions = {
    loadScenario(preset: ScenarioPreset) {
      setProject(createScenarioProject(preset));
      setLastEvent(`Skenario "${preset}" dimuat`);
    },

    updateContractPrice(price: number) {
      setProject((prev) => ({
        ...prev,
        contract: { ...prev.contract, price: Math.max(1, price) },
      }));
    },

    updateRevisionQuota(quota: number) {
      setProject((prev) => ({
        ...prev,
        contract: { ...prev.contract, revision_quota: Math.min(100, Math.max(0, quota)) },
      }));
    },

    updateExtraRevisionPrice(price: number) {
      setProject((prev) => ({
        ...prev,
        contract: { ...prev.contract, extra_revision_price: Math.max(0, price) },
      }));
    },

    updateScopeField(field: keyof Scope, value: string) {
      setProject((prev) => ({
        ...prev,
        contract: {
          ...prev.contract,
          scope: { ...prev.contract.scope, [field]: value },
        },
      }));
    },

    saveDraft() {
      setLastEvent("Draft Kontrak disimpan (stub in-memory)");
    },

    sendContract() {
      setProject((prev) => ({
        ...prev,
        contract: { ...prev.contract, status: "sent" },
      }));
      setLastEvent("Kontrak dikirim (draft -> sent)");
    },

    withdrawContract() {
      setProject((prev) => ({
        ...prev,
        contract: { ...prev.contract, status: "draft" },
      }));
      setLastEvent("Kontrak ditarik kembali (sent -> draft)");
    },

    simulateClientApproveContract() {
      setProject((prev) => ({
        ...prev,
        contract: {
          ...prev.contract,
          status: "approved",
          approved_name: "Rina (Kopi Senja)",
          approved_at: new Date().toISOString(),
        },
      }));
      setLastEvent("Klien menyetujui Kontrak (sent -> approved)");
    },

    copyClientLink() {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        const fullUrl =
          typeof window !== "undefined"
            ? `${window.location.origin}${project.client_link}`
            : project.client_link;
        navigator.clipboard.writeText(fullUrl).catch(() => {});
      }
      setCopied(true);
      setLastEvent("Link Proyek Klien disalin");
      window.setTimeout(() => setCopied(false), 1800);
    },

    addSampleFile(milestoneId: number, kind: "image" | "attachment") {
      const fileId = nextFileId;
      setNextFileId((n) => n + 1);

      setProject((prev) => ({
        ...prev,
        milestones: prev.milestones.map((ms) => {
          if (ms.id !== milestoneId) return ms;
          const seq = ms.files.length + 1;
          const newFile =
            kind === "image"
              ? {
                  id: fileId,
                  name: `preview-${ms.title.toLowerCase()}-${seq}.png`,
                  kind: "image" as const,
                  preview_url:
                    seq % 3 === 1
                      ? SAMPLE_PREVIEWS.conceptA
                      : seq % 3 === 2
                      ? SAMPLE_PREVIEWS.conceptB
                      : SAMPLE_PREVIEWS.conceptC,
                  locked: true,
                }
              : {
                  id: fileId,
                  name: `hasil-asli-${ms.title.toLowerCase()}-${seq}.svg`,
                  kind: "attachment" as const,
                  locked: true,
                };
          return { ...ms, files: [...ms.files, newFile] };
        }),
      }));
      setLastEvent(`File contoh (${kind}) ditambahkan ke Milestone #${milestoneId}`);
    },

    submitMilestone(milestoneId: number) {
      setProject((prev) => ({
        ...prev,
        milestones: prev.milestones.map((ms) =>
          ms.id === milestoneId && ms.files.length > 0
            ? { ...ms, status: "submitted" }
            : ms,
        ),
      }));
      setLastEvent(`Milestone #${milestoneId} dikirim (in_progress -> submitted)`);
    },

    simulateClientApproveMilestone(milestoneId: number) {
      setProject((prev) => ({
        ...prev,
        milestones: prev.milestones.map((ms, idx) => {
          if (ms.id !== milestoneId) return ms;
          const firstImage = ms.files.find((f) => f.kind === "image");
          const amount = Math.floor((prev.contract.price * ms.percent) / 100);
          return {
            ...ms,
            status: "approved",
            selected_file_id: idx === 0 ? firstImage?.id ?? null : null,
            invoices:
              ms.invoices.length > 0
                ? ms.invoices
                : [{ id: 500 + milestoneId, amount, status: "unpaid" }],
          };
        }),
      }));
      setLastEvent(`Milestone #${milestoneId} disetujui Klien & Tagihan terbit`);
    },
  };

  const stateSummary = `contract:${project.contract.status} · ${project.milestones
    .map((m, i) => `M${i + 1}:${m.status}`)
    .join(" · ")}`;

  return (
    <>
      {currentVariant === "A" && (
        <VariantA project={project} actions={actions} copied={copied} lastEvent={lastEvent} />
      )}
      {currentVariant === "B" && (
        <VariantB project={project} actions={actions} copied={copied} lastEvent={lastEvent} />
      )}
      {currentVariant === "C" && (
        <VariantC project={project} actions={actions} copied={copied} lastEvent={lastEvent} />
      )}

      <PrototypeSwitcher
        variants={VARIANTS}
        current={currentVariant}
        stateSummary={stateSummary}
      />
    </>
  );
}
