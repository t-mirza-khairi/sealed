import { notFound } from "next/navigation";
import { ClientMilestoneSection } from "@/components/client-billing/ClientMilestoneSection";
import { fetchClientProject } from "../../clientProjectServer";

export const dynamic = "force-dynamic";

export default async function ClientMilestonePage({
  params,
}: {
  params: Promise<{ token: string; id: string }>;
}) {
  const { token, id } = await params;
  const milestoneId = Number(id);
  if (!Number.isSafeInteger(milestoneId) || milestoneId <= 0) {
    notFound();
  }

  const result = await fetchClientProject(token);
  if (result.kind === "not_found") notFound();
  if (result.kind !== "ok") return null;

  if (!result.project.milestones.some((m) => m.id === milestoneId)) {
    notFound();
  }

  return <ClientMilestoneSection milestoneId={milestoneId} />;
}
