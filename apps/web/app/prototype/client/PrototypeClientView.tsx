"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  PrototypeSwitcher,
  type PrototypeVariantOption,
} from "@/components/prototype/PrototypeSwitcher";
import {
  type ClientProjectView,
  type ClientPrototypeActions,
  type ClientScenarioPreset,
  createClientScenario,
  isConceptMilestone,
} from "./mockClientData";
import { VariantA } from "./VariantA";
import { VariantB } from "./VariantB";
import { VariantC } from "./VariantC";

const VARIANTS: PrototypeVariantOption[] = [
  { key: "A", name: "Dokumen & Galeri" },
  { key: "B", name: "Sidebar Selaras" },
  { key: "C", name: "Studio Preview Split" },
];

export function PrototypeClientView() {
  const searchParams = useSearchParams();
  const rawVariant = (searchParams.get("variant") ?? "A").toUpperCase();
  const currentVariant = VARIANTS.some((v) => v.key === rawVariant) ? rawVariant : "A";

  const [preset, setPreset] = useState<ClientScenarioPreset>("review_concept");
  const initial = createClientScenario("review_concept");
  const [project, setProject] = useState<ClientProjectView | null>(initial.project);
  const [draftWaiting, setDraftWaiting] = useState(initial.draftWaiting);
  const [approvalName, setApprovalName] = useState("");
  const [draftSelections, setDraftSelections] = useState<Record<number, number>>({});
  const [lastEvent, setLastEvent] = useState("Klien meninjau Milestone Konsep (in-memory)");

  const actions: ClientPrototypeActions = {
    loadScenario(nextPreset: ClientScenarioPreset) {
      const next = createClientScenario(nextPreset);
      setPreset(nextPreset);
      setProject(next.project);
      setDraftWaiting(next.draftWaiting);
      setDraftSelections({});
      setLastEvent(`Skenario "${nextPreset}" dimuat`);
    },

    setApprovalName(name: string) {
      setApprovalName(name);
    },

    approveContract() {
      const trimmed = approvalName.trim();
      if (!trimmed || !project) return;
      setProject((prev) =>
        prev
          ? {
              ...prev,
              contract: {
                ...prev.contract,
                status: "approved",
                approved_name: trimmed,
                approved_at: new Date().toISOString(),
              },
            }
          : null,
      );
      setLastEvent(`Kontrak disetujui atas nama "${trimmed}"`);
    },

    pickConceptFile(milestoneId: number, fileId: number) {
      setDraftSelections((prev) => ({ ...prev, [milestoneId]: fileId }));
      setLastEvent(`Konsep #${fileId} dipilih untuk Milestone #${milestoneId}`);
    },

    approveMilestone(milestoneId: number) {
      if (!project) return;
      const msIndex = project.milestones.findIndex((m) => m.id === milestoneId);
      if (msIndex < 0) return;
      const target = project.milestones[msIndex];
      if (target.status !== "submitted") return;

      const needsPick = isConceptMilestone(project, msIndex);
      const selectedId = needsPick ? draftSelections[milestoneId] ?? null : null;
      if (needsPick && selectedId === null) {
        setLastEvent("Pilih 1 gambar konsep terlebih dulu sebelum menyetujui.");
        return;
      }

      const amount = Math.floor((project.contract.price * target.percent) / 100);
      setProject((prev) =>
        prev
          ? {
              ...prev,
              milestones: prev.milestones.map((ms) =>
                ms.id === milestoneId
                  ? {
                      ...ms,
                      status: "approved",
                      selected_file_id: selectedId,
                      invoices:
                        ms.invoices.length > 0
                          ? ms.invoices
                          : [{ id: 500 + milestoneId, amount, status: "unpaid" }],
                    }
                  : ms,
              ),
            }
          : null,
      );
      setLastEvent(`Milestone "${target.title}" disetujui & Tagihan diterbitkan`);
    },

    refreshPreviews() {
      setLastEvent("Tautan preview diperbarui (berlaku 10 menit)");
    },
  };

  const stateSummary =
    draftWaiting || !project
      ? "contract:draft (409)"
      : `contract:${project.contract.status} · ${project.milestones
          .map((m, i) => `M${i + 1}:${m.status}`)
          .join(" · ")}`;

  const sharedProps = {
    preset,
    project,
    draftWaiting,
    approvalName,
    draftSelections,
    lastEvent,
    actions,
  };

  return (
    <>
      {currentVariant === "A" && <VariantA {...sharedProps} />}
      {currentVariant === "B" && <VariantB {...sharedProps} />}
      {currentVariant === "C" && <VariantC {...sharedProps} />}

      <PrototypeSwitcher
        variants={VARIANTS}
        current={currentVariant}
        stateSummary={stateSummary}
      />
    </>
  );
}
