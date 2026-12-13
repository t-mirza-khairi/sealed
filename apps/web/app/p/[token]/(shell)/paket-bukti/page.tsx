import { EvidenceWorkspace } from "@/components/evidence/EvidenceWorkspace";

export const dynamic = "force-dynamic";

export default async function ClientEvidencePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <EvidenceWorkspace source={{ role: "client", token }} audience="client" />;
}
